import type { AnyToolDefinition } from './types.js';
import { ToolRegistry } from './registry.js';
import { urlFetcherTool } from './definitions/url-fetcher.js';
import { claimExtractorTool } from './definitions/claim-extractor.js';
import { credibilityLookupTool } from './definitions/credibility-lookup.js';
import { patternScanTool } from './definitions/pattern-scan.js';
import { readabilityTool } from './definitions/readability.js';
import { sentimentLexiconTool } from './definitions/sentiment-lexicon.js';
import { textStatTool } from './definitions/text-stat.js';
import { researchFeaturesTool } from './definitions/research-features.js';
import { semanticAlignmentTool } from './definitions/semantic-alignment.js';
import { detectLanguageTool } from './definitions/detect-language.js';

export * from './types.js';
export * from './registry.js';
export { urlFetcherTool } from './definitions/url-fetcher.js';
export { claimExtractorTool } from './definitions/claim-extractor.js';
export { credibilityLookupTool } from './definitions/credibility-lookup.js';
export { patternScanTool } from './definitions/pattern-scan.js';
export { readabilityTool } from './definitions/readability.js';
export { sentimentLexiconTool } from './definitions/sentiment-lexicon.js';
export { textStatTool } from './definitions/text-stat.js';
export { researchFeaturesTool } from './definitions/research-features.js';
export { semanticAlignmentTool } from './definitions/semantic-alignment.js';
export { detectLanguageTool } from './definitions/detect-language.js';

/** The complete set of built-in tools, in registration order. */
export const DEFAULT_TOOLS: AnyToolDefinition[] = [
  urlFetcherTool,
  claimExtractorTool,
  credibilityLookupTool,
  patternScanTool,
  readabilityTool,
  sentimentLexiconTool,
  textStatTool,
  researchFeaturesTool,
  semanticAlignmentTool,
  detectLanguageTool,
];

/**
 * Build a fresh ToolRegistry pre-loaded with all built-in tools.
 * Callers may register additional custom tools onto the returned registry.
 */
export function createToolRegistry(): ToolRegistry {
  const registry = new ToolRegistry();
  registry.registerAll(DEFAULT_TOOLS);
  return registry;
}
