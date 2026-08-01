export interface EmbeddingsConfig {
  apiKey: string;
  model: string;
  dimensions: number;
  timeoutMs: number;
}

export interface EmbeddingResponse {
  vectors: number[][];
  tokensUsed: number;
  model: string;
}

/**
 * OpenAI-compatible text-embeddings client. Used by the semantic-alignment
 * tool to compute headline/body alignment beyond lexical overlap. Disabled
 * (isAvailable() === false) when no API key or model is configured.
 */
export class EmbeddingsClient {
  private readonly config: EmbeddingsConfig;
  private readonly available: boolean;

  constructor(config: EmbeddingsConfig) {
    this.config = config;
    this.available = !!config.apiKey && !!config.model;
  }

  isAvailable(): boolean {
    return this.available;
  }

  getProvider(): string {
    return this.config.model;
  }

  async embed(texts: string[]): Promise<EmbeddingResponse> {
    if (!this.available) {
      throw new Error('Embeddings client is not available (missing API key or model)');
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.config.timeoutMs);
    try {
      const response = await fetch('https://api.openai.com/v1/embeddings', {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.config.apiKey}`,
        },
        body: JSON.stringify({
          model: this.config.model,
          input: texts,
          ...(this.config.dimensions > 0 ? { dimensions: this.config.dimensions } : {}),
        }),
      });
      if (!response.ok) {
        const errorBody = await response.text();
        throw new Error(`Embeddings API error ${response.status}: ${errorBody}`);
      }
      const data = await response.json() as {
        data: Array<{ embedding: number[] }>;
        usage: { total_tokens: number };
      };
      const vectors = data.data.map((d) => d.embedding);
      return {
        vectors,
        tokensUsed: data.usage?.total_tokens ?? 0,
        model: this.config.model,
      };
    } finally {
      clearTimeout(timeout);
    }
  }
}

/** Cosine similarity for two equal-length numeric vectors. */
export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    const av = a[i] ?? 0;
    const bv = b[i] ?? 0;
    dot += av * bv;
    normA += av * av;
    normB += bv * bv;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}
