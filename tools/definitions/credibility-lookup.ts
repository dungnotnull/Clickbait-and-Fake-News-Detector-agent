import type { ToolDefinition } from '../types.js';
import { ok } from '../registry.js';
import { detailedLookup, type DetailedSourceLookup } from '../../scripts/utils/source-registry.js';

export interface CredibilityLookupParams {
  domain?: string;
}

export type CredibilityLookupOutput = DetailedSourceLookup;

export const credibilityLookupTool: ToolDefinition<CredibilityLookupParams, CredibilityLookupOutput> = {
  name: 'credibility.lookup',
  description:
    'Looks up a source domain against the known credibility tier lists (Tier 1-3, disinformation, satire) and applies TLD reputation adjustments. Returns a base risk score, confidence, tier, and findings.',
  parameters: {
    type: 'object',
    properties: {
      domain: { type: 'string', description: 'The source domain (e.g. example.com). May be omitted for an unknown/neutral result.' },
    },
    additionalProperties: false,
  },
  handler: (params) => {
    const result = detailedLookup(params.domain);
    return ok<CredibilityLookupOutput>(result);
  },
};
