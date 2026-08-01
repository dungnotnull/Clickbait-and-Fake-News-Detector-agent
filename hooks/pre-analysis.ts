import { getLogger } from '../scripts/utils/logger.js';
import type { ArticleInput } from '../scripts/types.js';

const logger = getLogger();

export interface PreAnalysisResult {
  valid: boolean;
  warnings: string[];
  metadata: Record<string, unknown>;
}

export function runPreAnalysis(input: ArticleInput): PreAnalysisResult {
  const warnings: string[] = [];
  const metadata: Record<string, unknown> = {};

  logger.info('Pre-analysis hook executing', { hasHeadline: !!input.headline });

  if (!input.headline || input.headline.trim().length === 0) {
    throw new Error('Pre-analysis validation failed: headline is required');
  }

  if (input.headline.length > 500) {
    warnings.push('Headline is unusually long (>500 characters)');
  }

  if (input.body && input.body.length > 100000) {
    warnings.push('Article body is very large (>100k characters), will be truncated');
  }

  if (input.url) {
    try {
      const parsed = new URL(input.url);
      metadata.parsedUrl = {
        protocol: parsed.protocol,
        hostname: parsed.hostname,
        pathname: parsed.pathname,
      };

      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        throw new Error(`Unsupported URL protocol: ${parsed.protocol}`);
      }
    } catch (error) {
      if ((error as Error).message.startsWith('Pre-analysis')) throw error;
      throw new Error(`Invalid URL: ${(error as Error).message}`);
    }
  }

  if (input.publishedDate) {
    const date = new Date(input.publishedDate);
    if (Number.isNaN(date.getTime())) {
      warnings.push('Published date is not a valid date');
    } else {
      const now = new Date();
      const oneYearAgo = new Date(now.getFullYear() - 1, now.getMonth(), now.getDate());
      const oneYearAhead = new Date(now.getFullYear() + 1, now.getMonth(), now.getDate());

      if (date > oneYearAhead) {
        warnings.push('Published date is more than 1 year in the future');
      }
      if (date < oneYearAgo) {
        metadata.isOldArticle = true;
      }
    }
  }

  if (input.sourceDomain && input.sourceDomain.includes(' ')) {
    warnings.push('Source domain contains spaces, will be cleaned');
  }

  metadata.inputSize = JSON.stringify(input).length;
  metadata.hasBody = !!input.body;
  metadata.hasAuthor = !!input.author;
  metadata.hasUrl = !!input.url;

  logger.info('Pre-analysis hook complete', { warnings: warnings.length });

  return { valid: true, warnings, metadata };
}
