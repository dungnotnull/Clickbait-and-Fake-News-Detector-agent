import type { ToolDefinition } from '../types.js';
import { ok } from '../registry.js';
import {
  extractResearchFeatures,
  researchFindings,
  type ResearchFeatures,
} from '../../scripts/utils/research-features.js';

export interface ResearchFeatureParams {
  headline: string;
  body?: string;
}

export interface ResearchFeatureOutput {
  features: ResearchFeatures;
  findings: Array<{
    category: string;
    description: string;
    severity: 'low' | 'medium' | 'high';
    evidence?: string;
    delta: number;
    axis: 'clickbait' | 'fake_news';
  }>;
}

export const researchFeaturesTool: ToolDefinition<ResearchFeatureParams, ResearchFeatureOutput> = {
  name: 'analyze.research_features',
  description:
    'Extracts research-grounded linguistic features (curiosity-gap forward reference, reader address, question teaser, headline-body overlap/stance proxy, vague quantifiers, named-source ratio, specificity, lexical diversity) per RESEARCH-PAPER-KNOWLEDGE-BRAIN.md and converts them to scored findings on the clickbait/fake-news axes.',
  parameters: {
    type: 'object',
    required: ['headline'],
    properties: {
      headline: { type: 'string', description: 'The article headline.', minLength: 1 },
      body: { type: 'string', description: 'The article body (optional; some features require it).' },
    },
    additionalProperties: false,
  },
  handler: (params) => {
    const features = extractResearchFeatures(params.headline, params.body ?? '');
    const findings = researchFindings(features, !!params.body && params.body.trim().length > 0);
    return ok<ResearchFeatureOutput>({ features, findings });
  },
};
