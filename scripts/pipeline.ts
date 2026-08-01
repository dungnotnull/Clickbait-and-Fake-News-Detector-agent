import type { AppConfig } from '../config/index.js';
import { getLogger } from './utils/logger.js';
import { LlmClient, parseAgentLlmResponse, type LlmMessage } from './utils/llm-client.js';
import { TextProcessor, type ProcessedArticle } from './utils/text-processor.js';
import { PatternMatcher, CLICKBAIT_PATTERNS, FAKE_NEWS_PATTERNS, type PatternMatchResult } from './utils/pattern-matcher.js';
import { ScoringEngine } from './utils/scoring-engine.js';
import { TokenBudget } from './utils/token-budget.js';
import { LanguageDetector } from './utils/language-detector.js';
import { ResultCache } from './utils/result-cache.js';
import { getMetrics } from './utils/metrics.js';
import type { DetailedSourceLookup } from './utils/source-registry.js';
import { createToolRegistry, type ToolContext, type ToolRegistry as ToolRegistryType } from '../tools/index.js';
import type { SentimentLexiconOutput } from '../tools/definitions/sentiment-lexicon.js';
import type { TextStatOutput } from '../tools/definitions/text-stat.js';
import type { UrlFetcherOutput } from '../tools/definitions/url-fetcher.js';
import type { ResearchFeatureOutput } from '../tools/definitions/research-features.js';
import type { SemanticAlignmentOutput } from '../tools/definitions/semantic-alignment.js';
import type { ArticleInput, AgentResult, AnalysisResult, PipelineContext, Finding, AnalysisMode } from './types.js';
import { runPreAnalysis, runPostAnalysis, handleError } from '../hooks/index.js';

const logger = getLogger();

const CONSPIRACY_KEYWORDS = [
  'new world order', 'deep state', 'wake up', 'sheeple', 'mind control',
  'false flag', 'depopulation', 'agenda 21', 'globalist', 'cover up',
  'they are hiding', 'mainstream media won\'t',
];

type AgentType = 'clickbait' | 'fake_news' | 'source_credibility' | 'sentiment' | 'fact_check';

export class AnalysisPipeline {
  private readonly config: AppConfig;
  private readonly llmClient: LlmClient;
  private readonly textProcessor: TextProcessor;
  private readonly patternMatcher: PatternMatcher;
  private readonly scoringEngine: ScoringEngine;
  private readonly tools: ToolRegistryType;
  private readonly cache: ResultCache<AnalysisResult>;
  private readonly languageDetector = new LanguageDetector();

  constructor(config: AppConfig) {
    this.config = config;
    this.llmClient = new LlmClient(config.llm);
    this.textProcessor = new TextProcessor({
      maxBodyLength: config.analysis.maxBodyLength,
      minHeadlineLength: config.analysis.minHeadlineLength,
      maxHeadlineLength: config.analysis.maxHeadlineLength,
    });
    this.patternMatcher = new PatternMatcher();
    this.scoringEngine = new ScoringEngine(config.scoring);
    this.tools = createToolRegistry();
    this.cache = ResultCache.fromConfig<AnalysisResult>(config.features);
  }

  async analyze(input: ArticleInput): Promise<AnalysisResult> {
    const startTime = Date.now();
    if (this.cache.isEnabled) {
      const key = ResultCache.contentKey(input);
      const cached = this.cache.get(key);
      if (cached) {
        logger.info('Analysis served from cache', { cacheKey: key.slice(0, 12) });
        return { ...cached, fromCache: true, processingTimeMs: Date.now() - startTime };
      }
    }
    const metrics = getMetrics();
    metrics.inc('cfnd_analyses_total');
    metrics.set('cfnd_in_progress', metrics.getGaugeValue('cfnd_in_progress') + 1);
    logger.info('Starting analysis pipeline', {
      hasHeadline: !!input.headline,
      hasBody: !!input.body,
      hasUrl: !!input.url,
    });

    const tokenBudget = new TokenBudget(this.config.llm.maxTokensPerRun);

    let context: PipelineContext;
    try {
      context = await this.runPreAnalysis(input, startTime, tokenBudget);
    } catch (error) {
      if (this.config.hooks.enableErrorHandler) {
        return handleError(error as Error, input, startTime);
      }
      throw error;
    }

    const toolCtx = this.buildToolContext(tokenBudget);
    const research = this.computeResearchFeatures(context, toolCtx);
    const agentResults: AgentResult[] = [];
    const analysisMode = this.determineAnalysisMode(tokenBudget);

    const agentPromises: Promise<AgentResult | null>[] = [];

    if (this.config.analysis.enableClickbaitDetection) {
      agentPromises.push(this.timedAgent('clickbait_detector', () => this.runClickbaitDetector(context, toolCtx, research)).catch((e) => this.handleAgentError(e, 'clickbait_detector', context)));
    }
    if (this.config.analysis.enableFakeNewsDetection && context.hasBody) {
      agentPromises.push(this.timedAgent('fake_news_detector', () => this.runFakeNewsDetector(context, toolCtx, research)).catch((e) => this.handleAgentError(e, 'fake_news_detector', context)));
    }
    if (this.config.analysis.enableSourceCredibility && (context.hasUrl || context.sourceDomain)) {
      agentPromises.push(this.timedAgent('source_credibility_analyzer', () => this.runSourceCredibilityAnalyzer(context, toolCtx)).catch((e) => this.handleAgentError(e, 'source_credibility_analyzer', context)));
    }
    if (this.config.analysis.enableSentimentAnalysis) {
      agentPromises.push(this.timedAgent('sentiment_analyzer', () => this.runSentimentAnalyzer(context, toolCtx)).catch((e) => this.handleAgentError(e, 'sentiment_analyzer', context)));
    }
    if (this.config.analysis.enableFactChecking && context.hasBody) {
      agentPromises.push(this.timedAgent('fact_checker', () => this.runFactChecker(context, toolCtx)).catch((e) => this.handleAgentError(e, 'fact_checker', context)));
    }

    if (this.config.analysis.parallelAgents && this.config.features.parallelProcessing) {
      const results = await Promise.all(agentPromises);
      for (const result of results) {
        if (result) agentResults.push(result);
      }
    } else {
      for (const promise of agentPromises) {
        const result = await promise;
        if (result) agentResults.push(result);
      }
    }

    const agentScores = agentResults.map((a) => ({
      name: a.name,
      score: a.score,
      confidence: a.confidence,
      weight: a.weight,
    }));

    const scoringResult = this.scoringEngine.combine(agentScores);
    const recommendations = this.config.output.includeRecommendations
      ? this.scoringEngine.generateRecommendations(
          scoringResult.classification,
          scoringResult.riskLevel,
          agentScores,
          scoringResult.overallScore,
        )
      : [];

    const evidence = this.config.output.includeEvidence
      ? this.collectEvidence(agentResults)
      : [];

    const processingTimeMs = Date.now() - startTime;

    let result: AnalysisResult = {
      article: {
        headline: context.processedHeadline,
        url: input.url,
        sourceDomain: context.sourceDomain,
        author: input.author,
      },
      overallScore: scoringResult.overallScore,
      confidence: scoringResult.confidence,
      confidenceInterval: scoringResult.confidenceInterval,
      riskLevel: scoringResult.riskLevel,
      classification: scoringResult.classification,
      timestamp: new Date().toISOString(),
      agents: this.config.output.includeAgentDetails ? agentResults : agentResults.map((a) => ({
        ...a,
        findings: [],
        metadata: undefined,
      })),
      evidence,
      recommendations,
      analysisMode,
      processingTimeMs,
      tokenUsage: tokenBudget.toJSON(),
      toolsAvailable: this.tools.list().map((t) => t.name),
    };

    if (this.config.hooks.enablePostAnalysis) {
      result = runPostAnalysis(result, context);
    }

    logger.info('Analysis pipeline complete', {
      overallScore: result.overallScore,
      riskLevel: result.riskLevel,
      classification: result.classification,
      processingTimeMs,
      tokensUsed: tokenBudget.tokensUsed,
    });

    metrics.observe('cfnd_analysis_duration_ms', processingTimeMs);
    metrics.observe('cfnd_tokens_per_run', tokenBudget.tokensUsed);
    metrics.inc('cfnd_classification_total', 1, { classification: result.classification });
    metrics.inc('cfnd_risk_level_total', 1, { risk_level: result.riskLevel });
    metrics.set('cfnd_in_progress', Math.max(0, metrics.getGaugeValue('cfnd_in_progress') - 1));
    if (this.cache.isEnabled) {
      this.cache.set(ResultCache.contentKey(input), result);
    }
    return { ...result, fromCache: false };
  }

  private buildToolContext(tokenBudget: TokenBudget): ToolContext {
    return {
      config: this.config,
      textProcessor: this.textProcessor,
      patternMatcher: this.patternMatcher,
      llmClient: this.llmClient,
      tokenBudget,
      logger,
    };
  }

  private determineAnalysisMode(tokenBudget: TokenBudget): AnalysisMode {
    const llmAvailable = this.llmClient.isAvailable() && !tokenBudget.isExhausted;
    const hasPatterns = CLICKBAIT_PATTERNS.length > 0 && FAKE_NEWS_PATTERNS.length > 0;

    if (llmAvailable && hasPatterns) return 'full';
    if (hasPatterns) return 'pattern_only';
    if (llmAvailable) return 'llm_only';
    return 'degraded';
  }

  private async runPreAnalysis(input: ArticleInput, startTime: number, tokenBudget: TokenBudget): Promise<PipelineContext> {
    if (this.config.hooks.enablePreAnalysis) {
      runPreAnalysis(input);
    }

    let processed: ProcessedArticle;

    if (input.url && !input.headline && this.config.features.urlFetching) {
      try {
        const fetchCtx = this.buildToolContext(tokenBudget);
        const fetchResult = await this.tools.execute<UrlFetcherOutput>(
          'fetch.url',
          { url: input.url },
          fetchCtx,
        );
        if (fetchResult.ok) {
          processed = this.textProcessor.process({ ...input, html: undefined, headline: fetchResult.data.headline, body: fetchResult.data.body });
        } else {
          logger.warn('fetch.url tool failed, continuing with available data', { url: input.url, error: fetchResult.error });
          processed = this.textProcessor.process(input);
        }
      } catch (error) {
        logger.warn('URL fetching failed, continuing with available data', {
          url: input.url,
          error: (error as Error).message,
        });
        processed = this.textProcessor.process(input);
      }
    } else {
      processed = this.textProcessor.process(input);
    }

    if (!processed.headline || processed.headline.length < this.config.analysis.minHeadlineLength) {
      throw new Error(`Headline is too short (min ${this.config.analysis.minHeadlineLength} characters): "${processed.headline}"`);
    }

    return {
      article: input,
      processedHeadline: processed.headline,
      processedBody: processed.body,
      sourceDomain: processed.sourceDomain,
      hasBody: processed.hasBody,
      hasUrl: !!input.url,
      hasAuthor: !!input.author,
      wordCount: processed.wordCount,
      startTime,
      language: this.languageDetector.resolve(input.language, `${processed.headline} ${processed.body}`),
    };
  }

  private async runClickbaitDetector(context: PipelineContext, ctx: ToolContext, research: ResearchFeatureOutput | null): Promise<AgentResult> {
    const agentName = 'clickbait_detector';
    const weight = this.scoringEngine.calculateAgentWeight(agentName);

    const scanResult = this.tools.executeSync<PatternMatchResult>('scan.patterns', { text: context.processedHeadline, kind: 'clickbait' }, ctx);
    const patternResult = scanResult.ok ? scanResult.data : { matches: [], totalScore: 0, confidence: 0.5, categories: [] };
    const patternFindings: Finding[] = patternResult.matches.map((m) => ({
      category: m.pattern.category,
      description: m.pattern.description,
      severity: m.pattern.severity,
      evidence: m.matchedText,
      location: { start: m.index, end: m.index + m.matchedText.length },
    }));

    let score = patternResult.totalScore;
    let confidence = patternResult.confidence;
    let findings = patternFindings;
    let analysisMode: AnalysisMode = 'pattern_only';
    const metadata: Record<string, unknown> = {};

    const statResult = this.tools.executeSync<TextStatOutput>('analyze.text_stats', { text: context.processedHeadline }, ctx);
    if (statResult.ok) {
      if (statResult.data.allCaps) {
        findings.push({
          category: 'all_caps',
          description: 'Headline is predominantly in all caps',
          severity: 'medium',
          evidence: context.processedHeadline,
        });
        score = Math.min(1.0, score + 0.15);
      }
      if (statResult.data.excessivePunctuation) {
        findings.push({
          category: 'excessive_punctuation',
          description: 'Headline uses excessive punctuation',
          severity: 'medium',
          evidence: context.processedHeadline,
        });
        score = Math.min(1.0, score + 0.1);
      }
    }

    const rfClickbait = this.applyResearchFindings(research, 'clickbait');
    score = Math.min(1.0, Math.max(0, score + rfClickbait.delta));
    findings = [...findings, ...rfClickbait.findings];
    metadata.researchFindings = rfClickbait.findings.length;

    if (this.llmClient.isAvailable() && !ctx.tokenBudget.isExhausted && context.hasBody) {
      try {
        const llmResult = await this.runLlmAnalysis('clickbait', context, ctx);
        score = this.blendScores(score, llmResult.score, 0.4);
        confidence = Math.max(confidence, llmResult.confidence);
        findings = [...findings, ...llmResult.findings];
        analysisMode = 'full';
        metadata.llmTokensUsed = llmResult.tokensUsed;
      } catch (error) {
        logger.warn('Clickbait LLM analysis failed, using pattern-only results', {
          error: (error as Error).message,
        }, agentName);
      }
    }

    return {
      name: agentName,
      score: Math.max(0, Math.min(1, score)),
      confidence,
      weight,
      findings,
      metadata,
      analysisMode,
    };
  }

  private async runFakeNewsDetector(context: PipelineContext, ctx: ToolContext, research: ResearchFeatureOutput | null): Promise<AgentResult> {
    const agentName = 'fake_news_detector';
    const weight = this.scoringEngine.calculateAgentWeight(agentName);

    const fullText = `${context.processedHeadline} ${context.processedBody}`;
    const scanResult = this.tools.executeSync<PatternMatchResult>('scan.patterns', { text: fullText, kind: 'fake_news' }, ctx);
    const patternResult = scanResult.ok ? scanResult.data : { matches: [], totalScore: 0, confidence: 0.5, categories: [] };
    const patternFindings: Finding[] = patternResult.matches.map((m) => ({
      category: m.pattern.category,
      description: m.pattern.description,
      severity: m.pattern.severity,
      evidence: m.matchedText,
      location: { start: m.index, end: m.index + m.matchedText.length },
    }));

    let score = patternResult.totalScore;
    let confidence = patternResult.confidence;
    let findings = patternFindings;
    let analysisMode: AnalysisMode = 'pattern_only';
    const metadata: Record<string, unknown> = {};

    const wordCount = context.wordCount;
    if (wordCount > 0 && wordCount < 100) {
      findings.push({
        category: 'short_content',
        description: `Article body is very short (${wordCount} words)`,
        severity: 'medium',
        evidence: `${wordCount} words`,
      });
      score = Math.min(1.0, score + 0.15);
    }

    const conspiracyCount = CONSPIRACY_KEYWORDS.filter((kw) =>
      fullText.toLowerCase().includes(kw),
    ).length;
    if (conspiracyCount >= 2) {
      findings.push({
        category: 'conspiracy_cluster',
        description: `Multiple conspiracy keywords detected (${conspiracyCount})`,
        severity: 'high',
        evidence: `${conspiracyCount} conspiracy indicators`,
      });
      score = Math.min(1.0, score + 0.2);
    }

    const rfFakeNews = this.applyResearchFindings(research, 'fake_news');
    score = Math.min(1.0, Math.max(0, score + rfFakeNews.delta));
    findings = [...findings, ...rfFakeNews.findings];
    metadata.researchFindings = rfFakeNews.findings.length;

    if (this.config.llm.embeddingModel && context.hasBody) {
      const alignRes = await this.tools.execute<SemanticAlignmentOutput>(
        'analyze.semantic_alignment',
        { headline: context.processedHeadline, body: context.processedBody },
        ctx,
      );
      if (alignRes.ok && alignRes.data.available && !alignRes.data.aligned && alignRes.data.alignmentScore < 0.5) {
        score = Math.min(1.0, score + (1 - alignRes.data.alignmentScore) * 0.15);
        findings.push({
          category: 'semantic_mismatch',
          description: `Headline and body are semantically misaligned (similarity ${(alignRes.data.alignmentScore * 100).toFixed(0)}%)`,
          severity: 'high',
          evidence: `similarity ${alignRes.data.alignmentScore}`,
        });
        metadata.semanticAlignment = alignRes.data.alignmentScore;
      }
    }

    if (this.llmClient.isAvailable() && !ctx.tokenBudget.isExhausted) {
      try {
        const llmResult = await this.runLlmAnalysis('fake_news', context, ctx);
        score = this.blendScores(score, llmResult.score, 0.4);
        confidence = Math.max(confidence, llmResult.confidence);
        findings = [...findings, ...llmResult.findings];
        analysisMode = 'full';
        metadata.llmTokensUsed = llmResult.tokensUsed;
      } catch (error) {
        logger.warn('Fake news LLM analysis failed, using pattern-only results', {
          error: (error as Error).message,
        }, agentName);
      }
    }

    return {
      name: agentName,
      score: Math.max(0, Math.min(1, score)),
      confidence,
      weight,
      findings,
      metadata,
      analysisMode,
    };
  }

  private async runSourceCredibilityAnalyzer(context: PipelineContext, ctx: ToolContext): Promise<AgentResult> {
    const agentName = 'source_credibility_analyzer';
    const weight = this.scoringEngine.calculateAgentWeight(agentName);
    const findings: Finding[] = [];
    const metadata: Record<string, unknown> = {};
    let score = 0;
    let confidence = 0.7;

    const domain = context.sourceDomain;
    if (!domain) {
      return {
        name: agentName,
        score: 0.5,
        confidence: 0.3,
        weight,
        findings: [{ category: 'no_domain', description: 'No source domain available for credibility analysis', severity: 'low' }],
        metadata,
        analysisMode: 'pattern_only',
      };
    }

    metadata.domain = domain;

    const lookupResult = this.tools.executeSync<DetailedSourceLookup>('credibility.lookup', { domain }, ctx);
    if (lookupResult.ok) {
      const lookup = lookupResult.data;
      score = lookup.baseScore;
      confidence = lookup.confidence;
      metadata.tier = lookup.tier;
      if (lookup.isSatire) metadata.isSatire = true;
      for (const f of lookup.findings) {
        findings.push({
          category: f.category,
          description: f.description,
          severity: f.severity,
          evidence: f.evidence,
        });
      }
    } else {
      score = 0.5;
      confidence = 0.4;
      findings.push({ category: 'unknown_source', description: `Domain "${domain}" is not in known credibility lists`, severity: 'medium' });
      metadata.tier = 'unknown';
    }

    if (!context.hasAuthor) {
      score = Math.min(1, score + 0.1);
      findings.push({ category: 'no_author', description: 'No author attribution found', severity: 'medium' });
    }

    if (this.llmClient.isAvailable() && !ctx.tokenBudget.isExhausted) {
      try {
        const llmResult = await this.runLlmAnalysis('source_credibility', context, ctx);
        score = this.blendScores(score, llmResult.score, 0.3);
        confidence = Math.max(confidence, llmResult.confidence);
        findings.push(...llmResult.findings);
        metadata.llmTokensUsed = llmResult.tokensUsed;
      } catch (error) {
        logger.warn('Source credibility LLM analysis failed', { error: (error as Error).message }, agentName);
      }
    }

    return {
      name: agentName,
      score: Math.max(0, Math.min(1, score)),
      confidence,
      weight,
      findings,
      metadata,
      analysisMode: this.llmClient.isAvailable() && !ctx.tokenBudget.isExhausted ? 'full' : 'pattern_only',
    };
  }

  private async runSentimentAnalyzer(context: PipelineContext, ctx: ToolContext): Promise<AgentResult> {
    const agentName = 'sentiment_analyzer';
    const weight = this.scoringEngine.calculateAgentWeight(agentName);
    const findings: Finding[] = [];
    const metadata: Record<string, unknown> = {};
    let score = 0;
    let confidence = 0.6;

    const text = context.hasBody
      ? `${context.processedHeadline} ${context.processedBody}`
      : context.processedHeadline;

    const lexResult = this.tools.executeSync<SentimentLexiconOutput>('analyze.sentiment_lexicon', { text, language: context.language }, ctx);
    if (lexResult.ok) {
      const lex = lexResult.data;
      if (lex.emotionCount >= 5) {
        score = Math.min(1.0, score + 0.5);
        findings.push({
          category: 'extreme_emotion',
          description: `High emotional language density (${lex.emotionCount} emotional words, dominant: ${lex.dominantEmotion})`,
          severity: 'high',
          evidence: `${lex.emotionCount} emotional terms`,
        });
        metadata.dominantEmotion = lex.dominantEmotion;
      } else if (lex.emotionCount >= 3) {
        score = Math.min(1.0, score + 0.3);
        findings.push({
          category: 'moderate_emotion',
          description: `Moderate emotional language (${lex.emotionCount} words, dominant: ${lex.dominantEmotion})`,
          severity: 'medium',
          evidence: `${lex.emotionCount} emotional terms`,
        });
        metadata.dominantEmotion = lex.dominantEmotion;
      } else if (lex.emotionCount >= 1) {
        score = Math.min(1.0, score + 0.1);
      }

      for (const bias of ['left', 'right'] as const) {
        if (lex.biasCounts[bias] >= 2) {
          score = Math.min(1.0, score + 0.2);
          findings.push({
            category: 'political_bias',
            description: `Detected ${bias}-leaning political bias (${lex.biasCounts[bias]} indicators)`,
            severity: 'medium',
            evidence: `${lex.biasCounts[bias]} bias indicators`,
          });
          if (!metadata.politicalBias) metadata.politicalBias = bias;
        }
      }

      if (lex.usVsThemCount >= 2) {
        score = Math.min(1.0, score + 0.15);
        findings.push({
          category: 'us_vs_them',
          description: 'Us-vs-them framing detected',
          severity: 'medium',
          evidence: `${lex.usVsThemCount} instances`,
        });
      }
    }

    if (this.llmClient.isAvailable() && !ctx.tokenBudget.isExhausted && context.hasBody) {
      try {
        const llmResult = await this.runLlmAnalysis('sentiment', context, ctx);
        score = this.blendScores(score, llmResult.score, 0.4);
        confidence = Math.max(confidence, llmResult.confidence);
        findings.push(...llmResult.findings);
        metadata.llmTokensUsed = llmResult.tokensUsed;
      } catch (error) {
        logger.warn('Sentiment LLM analysis failed', { error: (error as Error).message }, agentName);
      }
    }

    return {
      name: agentName,
      score: Math.max(0, Math.min(1, score)),
      confidence,
      weight,
      findings,
      metadata,
      analysisMode: this.llmClient.isAvailable() && !ctx.tokenBudget.isExhausted ? 'full' : 'pattern_only',
    };
  }

  private async runFactChecker(context: PipelineContext, ctx: ToolContext): Promise<AgentResult> {
    const agentName = 'fact_checker';
    const weight = this.scoringEngine.calculateAgentWeight(agentName);
    const findings: Finding[] = [];
    const metadata: Record<string, unknown> = {};
    let score = 0;
    let confidence = 0.6;

    const claimResult = this.tools.executeSync<string[]>('extract.claims', { text: context.processedBody }, ctx);
    const claims = claimResult.ok ? claimResult.data : [];
    metadata.claimCount = claims.length;

    if (claims.length === 0) {
      findings.push({
        category: 'no_claims',
        description: 'No verifiable factual claims detected in the article body',
        severity: 'medium',
      });
      score = 0.3;
    } else {
      metadata.claims = claims.slice(0, 10);

      const vagueSourcePattern = /(?:sources?\s*said|according\s*to\s*(?:reports|sources)|it\s*is\s*said|rumor)/gi;
      const vagueClaims = claims.filter((c) => vagueSourcePattern.test(c));
      if (vagueClaims.length > 0) {
        score = Math.min(1.0, score + 0.15 * vagueClaims.length);
        findings.push({
          category: 'vague_source_claims',
          description: `${vagueClaims.length} claims rely on vague sourcing`,
          severity: 'high',
          evidence: vagueClaims[0]!,
        });
      }

      const statPattern = /\d+%\s*of\s*(?:people|Americans?|voters?|respondents?)/gi;
      const statClaims = claims.filter((c) => statPattern.test(c));
      if (statClaims.length > 0) {
        score = Math.min(1.0, score + 0.1 * statClaims.length);
        findings.push({
          category: 'unsourced_statistics',
          description: `${statClaims.length} claims contain statistics without clear sourcing`,
          severity: 'medium',
          evidence: statClaims[0]!,
        });
      }

      if (claims.length > 5 && vagueClaims.length / claims.length > 0.5) {
        score = Math.min(1.0, score + 0.15);
        findings.push({
          category: 'poor_source_ratio',
          description: 'More than 50% of claims rely on vague sourcing',
          severity: 'high',
        });
      }
    }

    const hedgingWords = ['allegedly', 'reportedly', 'supposedly', 'apparently', 'purportedly', 'presumably'];
    const hedgingCount = hedgingWords.filter((w) => context.processedBody.toLowerCase().includes(w)).length;
    if (hedgingCount >= 3) {
      score = Math.min(1.0, score + 0.1);
      findings.push({
        category: 'excessive_hedging',
        description: `Excessive hedging language detected (${hedgingCount} instances)`,
        severity: 'medium',
        evidence: `${hedgingCount} hedging terms`,
      });
    }

    if (this.llmClient.isAvailable() && !ctx.tokenBudget.isExhausted) {
      try {
        const llmResult = await this.runLlmAnalysis('fact_check', context, ctx);
        score = this.blendScores(score, llmResult.score, 0.4);
        confidence = Math.max(confidence, llmResult.confidence);
        findings.push(...llmResult.findings);
        metadata.llmTokensUsed = llmResult.tokensUsed;
      } catch (error) {
        logger.warn('Fact checker LLM analysis failed', { error: (error as Error).message }, agentName);
      }
    }

    return {
      name: agentName,
      score: Math.max(0, Math.min(1, score)),
      confidence,
      weight,
      findings,
      metadata,
      analysisMode: this.llmClient.isAvailable() && !ctx.tokenBudget.isExhausted ? 'full' : 'pattern_only',
    };
  }

  private async runLlmAnalysis(
    agentType: AgentType,
    context: PipelineContext,
    ctx: ToolContext,
  ): Promise<{ score: number; confidence: number; findings: Finding[]; tokensUsed: number }> {
    const prompts = this.buildLlmPrompt(agentType, context);
    const { data, tokensUsed } = await this.llmClient.chatJson<unknown>(prompts);
    ctx.tokenBudget.consume(tokensUsed);
    const parsed = parseAgentLlmResponse(data);

    return {
      score: parsed.score,
      confidence: parsed.confidence,
      findings: parsed.findings.map((f) => ({
        category: f.category,
        description: f.description,
        severity: f.severity,
        evidence: f.evidence,
      })),
      tokensUsed,
    };
  }

  private buildLlmPrompt(
    agentType: AgentType,
    context: PipelineContext,
  ): LlmMessage[] {
    const bodyPreview = context.processedBody.slice(0, 2000);

    const systemPrompts: Record<AgentType, string> = {
      clickbait: `You are an expert clickbait detection analyst. Analyze the article headline for clickbait techniques including curiosity gaps, emotional amplification, exaggeration, numbered list hooks, question teasers, urgency, vague references, and headline-body mismatch. Score 0.0 (not clickbait) to 1.0 (extreme clickbait).`,
      fake_news: `You are an expert fake news detection analyst. Analyze for fabricated content indicators including source attribution issues, factual inconsistency, poor evidence quality, sensationalism, conspiracy language, structural quality, and verifiability. Score 0.0 (legitimate) to 1.0 (fabricated).`,
      source_credibility: `You are a source credibility analyst. Evaluate the credibility of the news source based on domain reputation, author credibility, publication transparency, and URL legitimacy. Score 0.0 (highly credible) to 1.0 (disinformation source).`,
      sentiment: `You are a sentiment and emotional manipulation analyst. Analyze for emotional tone, intensity, manipulation techniques, political bias, commercial bias, framing, and us-vs-them dynamics. Score 0.0 (neutral) to 1.0 (extreme manipulation).`,
      fact_check: `You are a fact-checking analyst. Extract factual claims, assess verifiability, specificity, evidence, and plausibility. Identify unsupported assertions, misleading statistics, out-of-context quotes, and unsupported causal claims. Score 0.0 (well-supported) to 1.0 (unsupported/misleading).`,
    };

    const userPrompts: Record<AgentType, string> = {
      clickbait: `HEADLINE: ${context.processedHeadline}\nBODY: ${bodyPreview || '(not available)'}`,
      fake_news: `HEADLINE: ${context.processedHeadline}\nBODY: ${bodyPreview}\nSOURCE: ${context.sourceDomain ?? 'unknown'}\nAUTHOR: ${context.article.author ?? 'unknown'}`,
      source_credibility: `SOURCE DOMAIN: ${context.sourceDomain ?? 'unknown'}\nURL: ${context.article.url ?? 'unknown'}\nAUTHOR: ${context.article.author ?? 'unknown'}`,
      sentiment: `HEADLINE: ${context.processedHeadline}\nBODY: ${bodyPreview || '(not available)'}`,
      fact_check: `HEADLINE: ${context.processedHeadline}\nBODY: ${bodyPreview}`,
    };

    const responseFormat = `Respond with ONLY a JSON object: {"score": <0-1>, "confidence": <0-1>, "findings": [{"category": "<name>", "description": "<what was detected>", "severity": "<low|medium|high>", "evidence": "<specific text>"}], "metadata": {"key_insight": "<observation>"}}`;

    return [
      { role: 'system', content: systemPrompts[agentType] },
      { role: 'user', content: `${userPrompts[agentType]}\n\n${responseFormat}` },
    ];
  }

  private blendScores(patternScore: number, llmScore: number, llmWeight: number): number {
    return patternScore * (1 - llmWeight) + llmScore * llmWeight;
  }

  private collectEvidence(agentResults: AgentResult[]): Array<{ agent: string; finding: string; detail?: string }> {
    const evidence: Array<{ agent: string; finding: string; detail?: string }> = [];
    for (const agent of agentResults) {
      for (const finding of agent.findings) {
        evidence.push({
          agent: agent.name,
          finding: finding.description,
          detail: finding.evidence,
        });
      }
    }
    return evidence;
  }

  private async timedAgent(name: string, fn: () => Promise<AgentResult>): Promise<AgentResult> {
    const start = Date.now();
    try {
      return await fn();
    } finally {
      getMetrics().observe('cfnd_agent_duration_ms', Date.now() - start, { agent: name });
    }
  }

  private computeResearchFeatures(context: PipelineContext, ctx: ToolContext): ResearchFeatureOutput | null {
    if (!this.config.analysis.enableClickbaitDetection && !this.config.analysis.enableFakeNewsDetection) {
      return null;
    }
    const res = this.tools.executeSync<ResearchFeatureOutput>(
      'analyze.research_features',
      { headline: context.processedHeadline, body: context.processedBody },
      ctx,
    );
    if (!res.ok) {
      logger.warn('research features tool failed', { error: res.error });
      return null;
    }
    return res.data;
  }

  private applyResearchFindings(
    research: ResearchFeatureOutput | null,
    axis: 'clickbait' | 'fake_news',
  ): { delta: number; findings: Finding[] } {
    if (!research) return { delta: 0, findings: [] };
    let delta = 0;
    const findings: Finding[] = [];
    for (const f of research.findings) {
      if (f.axis !== axis) continue;
      delta += f.delta;
      findings.push({
        category: f.category,
        description: f.description,
        severity: f.severity,
        evidence: f.evidence,
      });
    }
    return { delta, findings };
  }

  private handleAgentError(error: Error, agentName: string, _context: PipelineContext): null {
    logger.error(`Agent ${agentName} failed completely`, {
      error: error.message,
      stack: error.stack,
    }, agentName);
    return null;
  }
}
