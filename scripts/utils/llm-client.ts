import type { LlmConfig, LlmProvider } from '../../config/index.js';
import { getLogger } from './logger.js';
import { RateLimiter, CircuitBreaker } from './rate-limiter.js';
import { getMetrics } from './metrics.js';

const logger = getLogger();

export interface LlmResponse {
  content: string;
  tokensUsed: number;
  model: string;
}

export interface LlmMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export class LlmClient {
  private readonly config: LlmConfig;
  private readonly available: boolean;
  private readonly rateLimiter: RateLimiter;
  private readonly circuitBreaker: CircuitBreaker;

  constructor(config: LlmConfig) {
    this.config = config;
    this.available = this.checkAvailability();
    this.rateLimiter = new RateLimiter(config.rateLimitPerMinute);
    this.circuitBreaker = new CircuitBreaker(config.circuitBreakerThreshold, config.circuitBreakerResetMs);
  }

  private checkAvailability(): boolean {
    if (this.config.provider === 'none') {
      logger.info('LLM provider set to "none", running in pattern-only mode');
      return false;
    }

    if (!this.config.apiKey) {
      logger.warn('LLM API key not provided, falling back to pattern-only mode', {
        provider: this.config.provider,
      });
      return false;
    }

    return true;
  }

  isAvailable(): boolean {
    return this.available;
  }

  getProvider(): LlmProvider {
    return this.config.provider;
  }

  getCircuitState(): 'closed' | 'open' | 'half-open' {
    return this.circuitBreaker.getState();
  }

  getRateLimiterEnabled(): boolean {
    return this.rateLimiter.isEnabled;
  }

  async chat(messages: LlmMessage[]): Promise<LlmResponse> {
    if (!this.available) {
      throw new Error('LLM client is not available (provider is "none" or API key missing)');
    }
    if (!this.circuitBreaker.canExecute()) {
      throw new Error('LLM circuit breaker is open; calls are temporarily blocked');
    }

    const provider = this.config.provider;
    getMetrics().inc('cfnd_llm_calls_total');

    await this.rateLimiter.acquire();

    try {
      let response: LlmResponse;
      switch (provider) {
        case 'openai':
          response = await this.chatOpenAI(messages);
          break;
        case 'anthropic':
          response = await this.chatAnthropic(messages);
          break;
        default:
          throw new Error(`Unsupported LLM provider: ${provider}`);
      }
      this.circuitBreaker.recordSuccess();
      return response;
    } catch (error) {
      getMetrics().inc('cfnd_llm_failures_total');
      this.circuitBreaker.recordFailure();
      logger.error('LLM call failed, all retries exhausted', {
        provider,
        error: (error as Error).message,
        circuitState: this.circuitBreaker.getState(),
      });
      throw error;
    }
  }

  private async chatWithRetry(
    fn: () => Promise<LlmResponse>,
  ): Promise<LlmResponse> {
    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= this.config.maxRetries; attempt++) {
      try {
        return await fn();
      } catch (error) {
        lastError = error as Error;
        const isRetryable = this.isRetryableError(error as Error);

        if (!isRetryable || attempt === this.config.maxRetries) {
          throw error;
        }

        const delay = this.config.retryDelayMs * Math.pow(2, attempt);
        logger.warn('LLM call failed, retrying', {
          attempt: attempt + 1,
          maxRetries: this.config.maxRetries,
          delayMs: delay,
          error: (error as Error).message,
        });

        await this.sleep(delay);
      }
    }

    throw lastError ?? new Error('LLM call failed after retries');
  }

  private isRetryableError(error: Error): boolean {
    const message = error.message.toLowerCase();
    return (
      message.includes('timeout') ||
      message.includes('rate limit') ||
      message.includes('429') ||
      message.includes('503') ||
      message.includes('502') ||
      message.includes('connection') ||
      message.includes('network') ||
      message.includes('econnreset') ||
      message.includes('etimedout')
    );
  }

  private async chatOpenAI(messages: LlmMessage[]): Promise<LlmResponse> {
    return this.chatWithRetry(async () => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), this.config.timeoutMs);

      try {
        const response = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${this.config.apiKey}`,
          },
          body: JSON.stringify({
            model: this.config.model,
            messages: messages.map((m) => ({ role: m.role, content: m.content })),
            temperature: this.config.temperature,
            max_tokens: this.config.maxTokens,
          }),
        });

        if (!response.ok) {
          const errorBody = await response.text();
          throw new Error(`OpenAI API error ${response.status}: ${errorBody}`);
        }

        const data = await response.json() as {
          choices: Array<{ message: { content: string } }>;
          usage: { total_tokens: number };
        };

        const content = data.choices[0]?.message?.content;
        if (!content) {
          throw new Error('OpenAI returned empty response');
        }

        return {
          content,
          tokensUsed: data.usage?.total_tokens ?? 0,
          model: this.config.model,
        };
      } finally {
        clearTimeout(timeout);
      }
    });
  }

  private async chatAnthropic(messages: LlmMessage[]): Promise<LlmResponse> {
    return this.chatWithRetry(async () => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), this.config.timeoutMs);

      try {
        const systemMessage = messages.find((m) => m.role === 'system');
        const userMessages = messages.filter((m) => m.role !== 'system');

        const response = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': this.config.apiKey,
            'anthropic-version': '2023-06-01',
          },
          body: JSON.stringify({
            model: this.config.model,
            max_tokens: this.config.maxTokens,
            temperature: this.config.temperature,
            system: systemMessage?.content ?? '',
            messages: userMessages.map((m) => ({
              role: m.role === 'assistant' ? 'assistant' : 'user',
              content: m.content,
            })),
          }),
        });

        if (!response.ok) {
          const errorBody = await response.text();
          throw new Error(`Anthropic API error ${response.status}: ${errorBody}`);
        }

        const data = await response.json() as {
          content: Array<{ type: string; text: string }>;
          usage: { input_tokens: number; output_tokens: number };
        };

        const content = data.content
          .filter((block) => block.type === 'text')
          .map((block) => block.text)
          .join('');

        if (!content) {
          throw new Error('Anthropic returned empty response');
        }

        return {
          content,
          tokensUsed: (data.usage?.input_tokens ?? 0) + (data.usage?.output_tokens ?? 0),
          model: this.config.model,
        };
      } finally {
        clearTimeout(timeout);
      }
    });
  }

  async chatJson<T>(messages: LlmMessage[]): Promise<{ data: T; tokensUsed: number }> {
    const response = await this.chat(messages);

    let jsonStr = response.content.trim();

    if (jsonStr.startsWith('```')) {
      jsonStr = jsonStr.replace(/^```(?:json)?\s*\n?/, '').replace(/\n?```\s*$/, '');
    }

    const jsonStart = jsonStr.indexOf('{');
    const jsonEnd = jsonStr.lastIndexOf('}');
    if (jsonStart !== -1 && jsonEnd !== -1 && jsonEnd > jsonStart) {
      jsonStr = jsonStr.slice(jsonStart, jsonEnd + 1);
    }

    try {
      const data = JSON.parse(jsonStr) as T;
      return { data, tokensUsed: response.tokensUsed };
    } catch (error) {
      logger.error('Failed to parse LLM JSON response', {
        error: (error as Error).message,
        rawContent: response.content.slice(0, 500),
      });
      throw new Error(`LLM returned invalid JSON: ${(error as Error).message}`);
    }
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

export interface AgentLlmResult {
  score: number;
  confidence: number;
  findings: Array<{
    category: string;
    description: string;
    severity: 'low' | 'medium' | 'high';
    evidence?: string;
  }>;
  metadata?: Record<string, unknown>;
}

export function parseAgentLlmResponse(raw: unknown): AgentLlmResult {
  const obj = raw as Record<string, unknown>;

  const score = typeof obj.score === 'number'
    ? Math.max(0, Math.min(1, obj.score))
    : 0.5;

  const confidence = typeof obj.confidence === 'number'
    ? Math.max(0, Math.min(1, obj.confidence))
    : 0.5;

  const findings = Array.isArray(obj.findings)
    ? (obj.findings as Array<Record<string, unknown>>).map((f) => ({
        category: typeof f.category === 'string' ? f.category : 'unknown',
        description: typeof f.description === 'string' ? f.description : '',
        severity: (['low', 'medium', 'high'].includes(f.severity as string)
          ? f.severity
          : 'medium') as 'low' | 'medium' | 'high',
        evidence: typeof f.evidence === 'string' ? f.evidence : undefined,
      }))
    : [];

  const metadata = typeof obj.metadata === 'object' && obj.metadata !== null
    ? obj.metadata as Record<string, unknown>
    : {};

  return { score, confidence, findings, metadata };
}
