import type { ToolDefinition } from '../types.js';
import { ok } from '../registry.js';

export interface ClaimExtractorParams {
  text: string;
  /** Maximum number of claims to return. */
  limit?: number;
}

export type ClaimExtractorOutput = string[];

export const claimExtractorTool: ToolDefinition<ClaimExtractorParams, ClaimExtractorOutput> = {
  name: 'extract.claims',
  description:
    'Extracts sentences containing factual claims (attributions, statistics, quantitative changes) from article body text.',
  parameters: {
    type: 'object',
    required: ['text'],
    properties: {
      text: { type: 'string', description: 'The article body text to extract claims from.', minLength: 1 },
      limit: { type: 'integer', minimum: 0, maximum: 1000, default: 0 },
    },
    additionalProperties: false,
  },
  handler: (params, ctx) => {
    let claims = ctx.textProcessor.extractClaims(params.text);
    if (params.limit && params.limit > 0) {
      claims = claims.slice(0, params.limit);
    }
    return ok<ClaimExtractorOutput>(claims);
  },
};
