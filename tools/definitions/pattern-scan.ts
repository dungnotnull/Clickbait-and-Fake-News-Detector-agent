import type { ToolDefinition } from '../types.js';
import { ok } from '../registry.js';
import type { PatternMatchResult } from '../../scripts/utils/pattern-matcher.js';

export interface PatternScanParams {
  text: string;
  kind: 'clickbait' | 'fake_news';
}

export type PatternScanOutput = PatternMatchResult;

export const patternScanTool: ToolDefinition<PatternScanParams, PatternScanOutput> = {
  name: 'scan.patterns',
  description:
    'Runs the rule-based pattern matcher over text for the given kind (clickbait or fake_news) and returns matched patterns, total score, confidence, and categories.',
  parameters: {
    type: 'object',
    required: ['text', 'kind'],
    properties: {
      text: { type: 'string', description: 'The text to scan.', minLength: 1 },
      kind: { type: 'string', enum: ['clickbait', 'fake_news'], description: 'Which pattern set to apply.' },
    },
    additionalProperties: false,
  },
  handler: (params, ctx) => {
    const result = params.kind === 'clickbait'
      ? ctx.patternMatcher.matchClickbait(params.text)
      : ctx.patternMatcher.matchFakeNews(params.text);
    return ok<PatternScanOutput>(result);
  },
};
