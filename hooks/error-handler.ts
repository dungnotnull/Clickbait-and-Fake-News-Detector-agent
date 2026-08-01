import { getLogger } from '../scripts/utils/logger.js';
import type { AnalysisResult, ArticleInput } from '../scripts/types.js';

const logger = getLogger();

export function handleError(
  error: Error,
  input: ArticleInput,
  startTime: number,
): AnalysisResult {
  const processingTimeMs = Date.now() - startTime;

  logger.error('Error handler hook executing', {
    error: error.message,
    stack: error.stack,
    processingTimeMs,
    inputHeadline: input.headline,
  });

  const isValidationError = error.message.includes('validation') || error.message.includes('required');
  const isUrlError = error.message.includes('URL') || error.message.includes('fetch');

  const partialResult: AnalysisResult = {
    article: {
      headline: input.headline || '(error: no headline)',
      url: input.url,
      sourceDomain: input.sourceDomain,
      author: input.author,
    },
    overallScore: 0.5,
    confidence: 0.1,
    riskLevel: 'suspicious',
    classification: 'uncertain',
    timestamp: new Date().toISOString(),
    agents: [],
    evidence: [],
    recommendations: [
      'Analysis failed due to an error. Manual verification is strongly recommended.',
      `Error: ${error.message}`,
    ],
    analysisMode: 'degraded',
    processingTimeMs,
  };

  if (isValidationError) {
    partialResult.recommendations.unshift(
      'Input validation failed. Please ensure the article has a valid headline and optional body, URL, and metadata.',
    );
    logger.error('Validation error in analysis pipeline', { error: error.message });
  } else if (isUrlError) {
    partialResult.recommendations.unshift(
      'URL fetching failed. If analyzing a URL, ensure it is accessible and returns HTML content. You can also provide the headline and body text directly.',
    );
    logger.error('URL fetch error in analysis pipeline', { error: error.message, url: input.url });
  } else {
    partialResult.recommendations.unshift(
      'An unexpected error occurred during analysis. Please try again or provide the article content directly.',
    );
    logger.error('Unexpected error in analysis pipeline', {
      error: error.message,
      stack: error.stack,
    });
  }

  logger.info('Error handler hook complete, returning partial result', {
    processingTimeMs,
    hasPartialResult: true,
  });

  return partialResult;
}
