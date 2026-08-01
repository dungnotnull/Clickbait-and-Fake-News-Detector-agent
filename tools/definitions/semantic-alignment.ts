import type { ToolDefinition } from '../types.js';
import { ok, err } from '../registry.js';
import { EmbeddingsClient, cosineSimilarity } from '../../scripts/utils/embeddings.js';

export interface SemanticAlignmentParams {
  headline: string;
  body: string;
  /** Override the alignment threshold (0..1); default 0.5. */
  threshold?: number;
}

export interface SemanticAlignmentOutput {
  available: boolean;
  similarity: number | null;
  aligned: boolean;
  alignmentScore: number;
  fallback: 'embeddings' | 'lexical_overlap' | 'none';
  tokensUsed?: number;
}

export const semanticAlignmentTool: ToolDefinition<SemanticAlignmentParams, SemanticAlignmentOutput> = {
  name: 'analyze.semantic_alignment',
  description:
    'Computes headline/body semantic alignment. Uses OpenAI-compatible embeddings when configured (llm.embeddingModel + API key) for cosine similarity; otherwise falls back to lexical content-word overlap (Jaccard). Returns alignmentScore in 0..1 and an aligned flag.',
  parameters: {
    type: 'object',
    required: ['headline', 'body'],
    properties: {
      headline: { type: 'string', minLength: 1, description: 'The article headline.' },
      body: { type: 'string', description: 'The article body.' },
      threshold: { type: 'number', minimum: 0, maximum: 1 },
    },
    additionalProperties: false,
  },
  handler: async (params, ctx) => {
    const threshold = params.threshold ?? 0.5;
    const client = new EmbeddingsClient({
      apiKey: ctx.config.llm.apiKey,
      model: ctx.config.llm.embeddingModel,
      dimensions: ctx.config.llm.embeddingDimensions,
      timeoutMs: ctx.config.llm.timeoutMs,
    });

    if (client.isAvailable()) {
      try {
        const { vectors, tokensUsed } = await client.embed([params.headline, params.body]);
        if (vectors.length < 2) {
          return err('Embeddings API returned fewer than 2 vectors');
        }
        const similarity = cosineSimilarity(vectors[0]!, vectors[1]!);
        const clamped = Math.max(0, Math.min(1, similarity));
        ctx.tokenBudget.consume(tokensUsed);
        return ok<SemanticAlignmentOutput>({
          available: true,
          similarity: Number(clamped.toFixed(4)),
          aligned: clamped >= threshold,
          alignmentScore: clamped,
          fallback: 'embeddings',
          tokensUsed,
        });
      } catch (error) {
        ctx.logger.warn('Semantic alignment embeddings failed, falling back to lexical overlap', { error: (error as Error).message });
      }
    }

    // Lexical fallback (Jaccard over content words, shared with research-features).
    const hWords = new Set(params.headline.toLowerCase().replace(/[^\w\s']/g, ' ').split(/\s+/).filter((t) => t.length > 2));
    const bWords = new Set(params.body.toLowerCase().replace(/[^\w\s']/g, ' ').split(/\s+/).filter((t) => t.length > 2));
    const inter = [...hWords].filter((w) => bWords.has(w)).length;
    const union = new Set([...hWords, ...bWords]).size;
    const overlap = union > 0 ? inter / union : 0;
    return ok<SemanticAlignmentOutput>({
      available: false,
      similarity: Number(overlap.toFixed(4)),
      aligned: overlap >= threshold,
      alignmentScore: overlap,
      fallback: 'lexical_overlap',
    });
  },
};
