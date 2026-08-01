import type { ScoringConfig } from '../../config/index.js';
import { getLogger } from './logger.js';

const logger = getLogger();

export type RiskLevel = 'safe' | 'suspicious' | 'likely_clickbait' | 'likely_fake_news' | 'dangerous';
export type Classification = 'legitimate' | 'clickbait' | 'fake_news' | 'clickbait_and_fake_news' | 'uncertain';

export interface AgentScore {
  name: string;
  score: number;
  confidence: number;
  weight: number;
}

export interface ScoringResult {
  overallScore: number;
  confidence: number;
  riskLevel: RiskLevel;
  classification: Classification;
  agentScores: AgentScore[];
  confidenceInterval: { lower: number; upper: number };
}

export class ScoringEngine {
  private readonly config: ScoringConfig;

  constructor(config: ScoringConfig) {
    this.config = config;
  }

  combine(agentScores: AgentScore[]): ScoringResult {
    if (agentScores.length === 0) {
      return {
        overallScore: 0,
        confidence: 0,
        riskLevel: 'safe',
        classification: 'uncertain',
        agentScores: [],
        confidenceInterval: { lower: 0, upper: 0 },
      };
    }

    let weightedScoreSum = 0;
    let weightSum = 0;
    let weightedConfidenceSum = 0;

    for (const agent of agentScores) {
      const effectiveWeight = agent.weight * agent.confidence;
      weightedScoreSum += agent.score * effectiveWeight;
      weightedConfidenceSum += agent.confidence * agent.weight;
      weightSum += agent.weight;
    }

    const overallScore = weightSum > 0 ? weightedScoreSum / weightSum : 0;
    const confidence = weightSum > 0 ? weightedConfidenceSum / weightSum : 0;

    const clampedScore = Math.max(0, Math.min(1, overallScore));
    const clampedConfidence = Math.max(0, Math.min(1, confidence));

    const ci = this.config.confidenceInterval;
    const lower = Math.max(0, clampedScore - ci);
    const upper = Math.min(1, clampedScore + ci);

    const riskLevel = this.classifyRisk(clampedScore);
    const classification = this.classifyContent(agentScores, clampedScore, clampedConfidence);

    logger.debug('Scoring complete', {
      overallScore: clampedScore,
      confidence: clampedConfidence,
      riskLevel,
      classification,
      agentCount: agentScores.length,
    });

    return {
      overallScore: clampedScore,
      confidence: clampedConfidence,
      riskLevel,
      classification,
      agentScores,
      confidenceInterval: { lower, upper },
    };
  }

  private classifyRisk(score: number): RiskLevel {
    const thresholds = this.config.thresholds;

    if (score < thresholds.safe) return 'safe';
    if (score < thresholds.suspicious) return 'suspicious';
    if (score < thresholds.likelyClickbait) return 'likely_clickbait';
    if (score < thresholds.likelyFakeNews) return 'likely_fake_news';
    return 'dangerous';
  }

  private classifyContent(
    agents: AgentScore[],
    overallScore: number,
    confidence: number,
  ): Classification {
    if (confidence < 0.4) {
      return 'uncertain';
    }

    const clickbaitAgent = agents.find((a) => a.name === 'clickbait_detector');
    const fakeNewsAgent = agents.find((a) => a.name === 'fake_news_detector');

    const clickbaitScore = clickbaitAgent?.score ?? 0;
    const fakeNewsScore = fakeNewsAgent?.score ?? 0;

    const clickbaitThreshold = this.config.thresholds.suspicious;
    const fakeNewsThreshold = this.config.thresholds.likelyClickbait;

    const isClickbait = clickbaitScore >= clickbaitThreshold;
    const isFakeNews = fakeNewsScore >= fakeNewsThreshold;

    if (isClickbait && isFakeNews) return 'clickbait_and_fake_news';
    if (isFakeNews) return 'fake_news';
    if (isClickbait) return 'clickbait';
    if (overallScore < this.config.thresholds.safe) return 'legitimate';
    return 'uncertain';
  }

  generateRecommendations(
    _classification: Classification,
    _riskLevel: RiskLevel,
    agentScores: AgentScore[],
    overallScore: number,
  ): string[] {
    const recommendations: string[] = [];

    switch (_classification) {
      case 'legitimate':
        recommendations.push('This article appears to be legitimate. No significant clickbait or fake news indicators detected.');
        break;
      case 'clickbait':
        recommendations.push('This headline exhibits clickbait techniques. The content may overpromise or misrepresent the actual story.');
        recommendations.push('Consider seeking the same information from a more directly stated source.');
        break;
      case 'fake_news':
        recommendations.push('This article shows significant fake news indicators. Verify claims with independent, credible sources before sharing.');
        recommendations.push('Check if credible news outlets have reported the same story.');
        recommendations.push('Look for official statements or primary sources referenced in the article.');
        break;
      case 'clickbait_and_fake_news':
        recommendations.push('This article exhibits both clickbait and fake news indicators. Exercise high caution.');
        recommendations.push('Do not share without independent verification from multiple credible sources.');
        recommendations.push('Check fact-checking sites (Snopes, PolitiFact, FactCheck.org) for this story.');
        break;
      case 'uncertain':
        recommendations.push('Analysis results are inconclusive. Manual verification is recommended.');
        recommendations.push('Cross-reference with established news sources before forming conclusions.');
        break;
    }

    const sourceAgent = agentScores.find((a) => a.name === 'source_credibility_analyzer');
    if (sourceAgent && sourceAgent.score > 0.5) {
      recommendations.push('The source has low credibility. Prioritize finding the same information from a more reputable source.');
    }

    const sentimentAgent = agentScores.find((a) => a.name === 'sentiment_analyzer');
    if (sentimentAgent && sentimentAgent.score > 0.6) {
      recommendations.push('The article uses significant emotional manipulation. Be aware that emotional language may cloud objective assessment.');
    }

    const factCheckAgent = agentScores.find((a) => a.name === 'fact_checker');
    if (factCheckAgent && factCheckAgent.score > 0.5) {
      recommendations.push('Key claims in this article lack sufficient evidence. Verify specific claims independently.');
    }

    if (overallScore > 0.6) {
      recommendations.push('Overall risk is high. This content should be treated with skepticism and verified before acting on or sharing.');
    }

    return recommendations;
  }

  calculateAgentWeight(agentName: string): number {
    const weights = this.config.weights;
    switch (agentName) {
      case 'clickbait_detector':
        return weights.clickbait;
      case 'fake_news_detector':
        return weights.fakeNews;
      case 'source_credibility_analyzer':
        return weights.sourceCredibility;
      case 'sentiment_analyzer':
        return weights.sentiment;
      case 'fact_checker':
        return weights.factCheck;
      default:
        return 0.1;
    }
  }
}
