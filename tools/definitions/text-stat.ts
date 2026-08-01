import type { ToolDefinition } from '../types.js';
import { ok } from '../registry.js';

export interface TextStatParams {
  text: string;
}

export interface TextStatOutput {
  wordCount: number;
  charCount: number;
  allCaps: boolean;
  excessivePunctuation: boolean;
}

export const textStatTool: ToolDefinition<TextStatParams, TextStatOutput> = {
  name: 'analyze.text_stats',
  description:
    'Computes basic text statistics for a string: word count, character count, all-caps detection, and excessive-punctuation detection.',
  parameters: {
    type: 'object',
    required: ['text'],
    properties: {
      text: { type: 'string', description: 'The text to inspect.', minLength: 1 },
    },
    additionalProperties: false,
  },
  handler: (params, ctx) => {
    const tokens = ctx.textProcessor.tokenize(params.text);
    return ok<TextStatOutput>({
      wordCount: tokens.length,
      charCount: params.text.length,
      allCaps: ctx.patternMatcher.detectAllCaps(params.text),
      excessivePunctuation: ctx.patternMatcher.detectExcessivePunctuation(params.text),
    });
  },
};
