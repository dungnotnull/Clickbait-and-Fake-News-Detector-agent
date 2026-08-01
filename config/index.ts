import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

export type LlmProvider = 'openai' | 'anthropic' | 'none';
export type LogLevel = 'debug' | 'info' | 'warn' | 'error';
export type LogFormat = 'json' | 'text';
export type OutputFormat = 'json' | 'text' | 'both';
export type Severity = 'low' | 'medium' | 'high';

export interface LlmConfig {
  provider: LlmProvider;
  apiKey: string;
  model: string;
  temperature: number;
  maxTokens: number;
  timeoutMs: number;
  maxRetries: number;
  retryDelayMs: number;
  /** Maximum total LLM tokens consumed during a single analysis run. 0 = unlimited. */
  maxTokensPerRun: number;
  /** Max LLM requests per minute (token-bucket). 0 = unlimited. */
  rateLimitPerMinute: number;
  /** Consecutive failures before the circuit breaker opens. 0 = disabled. */
  circuitBreakerThreshold: number;
  /** Milliseconds before an open circuit breaker half-opens for a probe. */
  circuitBreakerResetMs: number;
  /** OpenAI-compatible embeddings model; empty string disables embeddings. */
  embeddingModel: string;
  /** Embedding vector dimension (informational). 0 = unset. */
  embeddingDimensions: number;
}

export interface AnalysisConfig {
  enableClickbaitDetection: boolean;
  enableFakeNewsDetection: boolean;
  enableSourceCredibility: boolean;
  enableSentimentAnalysis: boolean;
  enableFactChecking: boolean;
  parallelAgents: boolean;
  minHeadlineLength: number;
  maxHeadlineLength: number;
  minBodyLength: number;
  maxBodyLength: number;
}

export interface ScoringWeights {
  clickbait: number;
  fakeNews: number;
  sourceCredibility: number;
  sentiment: number;
  factCheck: number;
}

export interface ScoringThresholds {
  safe: number;
  suspicious: number;
  likelyClickbait: number;
  likelyFakeNews: number;
}

export interface ScoringConfig {
  weights: ScoringWeights;
  thresholds: ScoringThresholds;
  confidenceInterval: number;
}

export interface CustomPattern {
  pattern: string;
  category: string;
  severity: Severity;
}

export interface PatternsConfig {
  clickbaitPatternsFile: string;
  fakeNewsIndicatorsFile: string;
  credibilitySourcesFile: string;
  customPatterns: CustomPattern[];
}

export interface OutputConfig {
  format: OutputFormat;
  includeEvidence: boolean;
  includeRecommendations: boolean;
  includeAgentDetails: boolean;
  prettyPrint: boolean;
}

export interface LoggingConfig {
  level: LogLevel;
  format: LogFormat;
  output: 'console' | 'file';
}

export interface HooksConfig {
  enablePreAnalysis: boolean;
  enablePostAnalysis: boolean;
  enableErrorHandler: boolean;
}

export type CacheBackend = 'memory' | 'file';

export interface FeaturesConfig {
  urlFetching: boolean;
  parallelProcessing: boolean;
  caching: boolean;
  cacheTtlMs: number;
  cacheBackend: CacheBackend;
  cacheDir: string;
}

export interface AppConfig {
  llm: LlmConfig;
  analysis: AnalysisConfig;
  scoring: ScoringConfig;
  patterns: PatternsConfig;
  output: OutputConfig;
  logging: LoggingConfig;
  hooks: HooksConfig;
  features: FeaturesConfig;
}

/** Recursively optional type used for layered configuration overrides. */
export type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> : T[K];
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value)
  );
}

function deepMerge<T>(base: T, override: DeepPartial<T>): T {
  const result: T = { ...base };
  for (const key of Object.keys(override) as Array<keyof T>) {
    const overrideVal = override[key];
    if (overrideVal === undefined) continue;
    const baseVal = base[key];
    if (isPlainObject(baseVal) && isPlainObject(overrideVal)) {
      (result as Record<keyof T, unknown>)[key] = deepMerge(
        baseVal as Record<string, unknown>,
        overrideVal as Record<string, unknown>,
      ) as unknown;
    } else {
      (result as Record<keyof T, unknown>)[key] = overrideVal as unknown;
    }
  }
  return result;
}

function parseEnvBool(value: string | undefined): boolean | undefined {
  if (value === undefined) return undefined;
  return value === 'true' || value === '1' || value === 'yes';
}

function parseEnvNumber(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;
  const num = Number(value);
  return Number.isNaN(num) ? undefined : num;
}

function getEnvOverrides(): DeepPartial<AppConfig> {
  const overrides: DeepPartial<AppConfig> = {};
  const env = process.env;

  const llm: DeepPartial<LlmConfig> = {};
  if (env.CFND_LLM_PROVIDER) llm.provider = env.CFND_LLM_PROVIDER as LlmProvider;
  if (env.CFND_LLM_API_KEY) llm.apiKey = env.CFND_LLM_API_KEY;
  if (env.CFND_LLM_MODEL) llm.model = env.CFND_LLM_MODEL;
  const temp = parseEnvNumber(env.CFND_LLM_TEMPERATURE);
  if (temp !== undefined) llm.temperature = temp;
  const maxTokens = parseEnvNumber(env.CFND_LLM_MAX_TOKENS);
  if (maxTokens !== undefined) llm.maxTokens = maxTokens;
  const timeout = parseEnvNumber(env.CFND_LLM_TIMEOUT_MS);
  if (timeout !== undefined) llm.timeoutMs = timeout;
  const budget = parseEnvNumber(env.CFND_LLM_MAX_TOKENS_PER_RUN);
  if (budget !== undefined) llm.maxTokensPerRun = budget;
  const rateLimit = parseEnvNumber(env.CFND_LLM_RATE_LIMIT_PER_MIN);
  if (rateLimit !== undefined) llm.rateLimitPerMinute = rateLimit;
  const cbThreshold = parseEnvNumber(env.CFND_LLM_CIRCUIT_BREAKER_THRESHOLD);
  if (cbThreshold !== undefined) llm.circuitBreakerThreshold = cbThreshold;
  const cbReset = parseEnvNumber(env.CFND_LLM_CIRCUIT_BREAKER_RESET_MS);
  if (cbReset !== undefined) llm.circuitBreakerResetMs = cbReset;
  if (env.CFND_LLM_EMBEDDING_MODEL) llm.embeddingModel = env.CFND_LLM_EMBEDDING_MODEL;
  const embDims = parseEnvNumber(env.CFND_LLM_EMBEDDING_DIMENSIONS);
  if (embDims !== undefined) llm.embeddingDimensions = embDims;
  if (Object.keys(llm).length > 0) overrides.llm = llm;

  const logging: DeepPartial<LoggingConfig> = {};
  if (env.CFND_LOG_LEVEL) logging.level = env.CFND_LOG_LEVEL as LogLevel;
  if (env.CFND_LOG_FORMAT) logging.format = env.CFND_LOG_FORMAT as LogFormat;
  if (Object.keys(logging).length > 0) overrides.logging = logging;

  const output: DeepPartial<OutputConfig> = {};
  if (env.CFND_OUTPUT_FORMAT) output.format = env.CFND_OUTPUT_FORMAT as OutputFormat;
  if (Object.keys(output).length > 0) overrides.output = output;

  const analysis: DeepPartial<AnalysisConfig> = {};
  const parallel = parseEnvBool(env.CFND_PARALLEL_AGENTS);
  if (parallel !== undefined) analysis.parallelAgents = parallel;
  if (Object.keys(analysis).length > 0) overrides.analysis = analysis;

  const features: DeepPartial<FeaturesConfig> = {};
  const urlFetch = parseEnvBool(env.CFND_URL_FETCHING);
  if (urlFetch !== undefined) features.urlFetching = urlFetch;
  if (env.CFND_CACHE_BACKEND === 'memory' || env.CFND_CACHE_BACKEND === 'file') features.cacheBackend = env.CFND_CACHE_BACKEND;
  if (env.CFND_CACHE_DIR) features.cacheDir = env.CFND_CACHE_DIR;
  if (Object.keys(features).length > 0) overrides.features = features;

  return overrides;
}

function validateConfig(config: unknown): asserts config is AppConfig {
  const c = config as Record<string, unknown>;
  const requiredKeys = ['llm', 'analysis', 'scoring', 'patterns', 'output', 'logging', 'hooks', 'features'];
  for (const key of requiredKeys) {
    if (!(key in c)) {
      throw new Error(`Configuration validation failed: missing required key "${key}"`);
    }
  }

  const llm = c.llm as Record<string, unknown>;
  if (!['openai', 'anthropic', 'none'].includes(llm.provider as string)) {
    throw new Error(`Invalid LLM provider: ${llm.provider}`);
  }
  if (typeof llm.temperature !== 'number' || llm.temperature < 0 || llm.temperature > 2) {
    throw new Error(`Invalid temperature: ${llm.temperature}`);
  }
  if (typeof llm.maxTokensPerRun !== 'number' || llm.maxTokensPerRun < 0) {
    throw new Error(`Invalid maxTokensPerRun: ${llm.maxTokensPerRun}`);
  }

  const weights = (c.scoring as Record<string, unknown>).weights as Record<string, number>;
  const weightSum = Object.values(weights).reduce((sum, w) => sum + w, 0);
  if (Math.abs(weightSum - 1.0) > 0.01) {
    throw new Error(`Scoring weights must sum to 1.0, got ${weightSum}`);
  }

  const thresholds = (c.scoring as Record<string, unknown>).thresholds as Record<string, number>;
  const thresholdValues = [thresholds.safe, thresholds.suspicious, thresholds.likelyClickbait, thresholds.likelyFakeNews];
  for (let i = 1; i < thresholdValues.length; i++) {
    if (thresholdValues[i]! <= thresholdValues[i - 1]!) {
      throw new Error('Scoring thresholds must be in ascending order');
    }
  }
}

let cachedConfig: AppConfig | null = null;

export function loadConfig(configPath?: string): AppConfig {
  if (cachedConfig && !configPath) {
    return cachedConfig;
  }

  const defaultPath = resolve(__dirname, 'default.json');
  const path = configPath ?? defaultPath;

  if (!existsSync(path)) {
    throw new Error(`Configuration file not found: ${path}`);
  }

  const rawConfig = readFileSync(path, 'utf-8');
  let config: AppConfig;
  try {
    config = JSON.parse(rawConfig) as AppConfig;
  } catch (e) {
    throw new Error(`Failed to parse configuration JSON: ${(e as Error).message}`);
  }

  const envOverrides = getEnvOverrides();
  config = deepMerge(config, envOverrides);

  validateConfig(config);

  cachedConfig = config;
  return config;
}

export function getConfig(configPath?: string): AppConfig {
  return loadConfig(configPath);
}

export function resetConfigCache(): void {
  cachedConfig = null;
}
