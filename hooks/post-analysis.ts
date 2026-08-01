import { getLogger } from '../scripts/utils/logger.js';
import type { AnalysisResult, PipelineContext } from '../scripts/types.js';

const logger = getLogger();

export function runPostAnalysis(
  result: AnalysisResult,
  context: PipelineContext,
): AnalysisResult {
  logger.info('Post-analysis hook executing', {
    overallScore: result.overallScore,
    riskLevel: result.riskLevel,
  });

  const updated = { ...result };

  if (updated.recommendations.length === 0) {
    updated.recommendations = generateDefaultRecommendations(updated);
  }

  if (context.wordCount > 0 && context.wordCount < 50) {
    updated.recommendations.unshift(
      'Warning: Article body is extremely short, which may indicate low-quality content or a headline-only page.',
    );
  }

  if (result.overallScore >= 0.6) {
    const factCheckSites = [
      'https://www.snopes.com',
      'https://www.politifact.com',
      'https://www.factcheck.org',
      'https://www.reuters.com/fact-check',
    ];
    updated.recommendations.push(
      `Consider verifying this article on fact-checking sites: ${factCheckSites.join(', ')}`,
    );
  }

  const clickbaitAgent = result.agents.find((a) => a.name === 'clickbait_detector');
  const fakeNewsAgent = result.agents.find((a) => a.name === 'fake_news_detector');

  if (clickbaitAgent && clickbaitAgent.score > 0.5 && fakeNewsAgent && fakeNewsAgent.score < 0.3) {
    updated.recommendations.push(
      'The headline uses clickbait techniques, but the content appears legitimate. The actual story may be worth reading despite the misleading headline.',
    );
  }

  const sourceAgent = result.agents.find((a) => a.name === 'source_credibility_analyzer');
  if (sourceAgent?.metadata?.isSatire === true) {
    updated.recommendations.unshift(
      'Note: This source is known for satirical content. The article may be satire rather than fake news.',
    );
  }

  if (!updated.evidence || updated.evidence.length === 0) {
    updated.evidence = [];
    for (const agent of result.agents) {
      for (const finding of agent.findings.slice(0, 3)) {
        updated.evidence.push({
          agent: agent.name,
          finding: finding.description,
          detail: finding.evidence,
        });
      }
    }
  }

  logger.info('Post-analysis hook complete', {
    recommendationCount: updated.recommendations.length,
    evidenceCount: updated.evidence.length,
  });

  return updated;
}

function generateDefaultRecommendations(result: AnalysisResult): string[] {
  const recs: string[] = [];

  switch (result.riskLevel) {
    case 'safe':
      recs.push('This article appears to be legitimate with no significant risk indicators.');
      break;
    case 'suspicious':
      recs.push('Some suspicious indicators were detected. Exercise normal caution and verify if the content seems surprising.');
      break;
    case 'likely_clickbait':
      recs.push('This article likely uses clickbait techniques. The headline may overpromise or misrepresent the content.');
      break;
    case 'likely_fake_news':
      recs.push('This article shows significant fake news indicators. Verify with credible sources before sharing.');
      break;
    case 'dangerous':
      recs.push('This article shows multiple high-risk indicators. Do not share without thorough verification.');
      break;
  }

  return recs;
}
