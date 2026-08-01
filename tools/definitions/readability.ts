import type { ToolDefinition } from '../types.js';
import { ok } from '../registry.js';

export interface ReadabilityParams {
  text: string;
}

export interface ReadabilityOutput {
  fleschScore: number;
  avgWordsPerSentence: number;
}

export const readabilityTool: ToolDefinition<ReadabilityParams, ReadabilityOutput> = {
  name: 'analyze.readability',
  description: 'Computes Flesch reading-ease score and average words per sentence for a text.',
  parameters: {
    type: 'object',
    required: ['text'],
    properties: {
      text: { type: 'string', description: 'The text to analyze.', minLength: 1 },
    },
    additionalProperties: false,
  },
  handler: (params, ctx) => {
    const result = ctx.textProcessor.calculateReadability(params.text);
    return ok<ReadabilityOutput>(result);
  },
};
