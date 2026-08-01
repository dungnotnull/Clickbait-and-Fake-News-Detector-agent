export interface ArticleInput {
  headline: string;
  body?: string;
  url?: string;
  sourceDomain?: string;
  author?: string;
  publishedDate?: string;
  category?: string;
  language?: string;
  metadata?: Record<string, unknown>;
  html?: string;
}

export type Severity = 'low' | 'medium' | 'high';

export interface Finding {
  category: string;
  description: string;
  severity: Severity;
  evidence?: string;
  location?: { start: number; end: number };
}

export interface AgentResult {
  name: string;
  score: number;
  confidence: number;
  weight: number;
  findings: Finding[];
  metadata?: Record<string, unknown>;
  analysisMode: 'full' | 'pattern_only' | 'llm_only' | 'degraded';
}

export type RiskLevel = 'safe' | 'suspicious' | 'likely_clickbait' | 'likely_fake_news' | 'dangerous';
export type Classification = 'legitimate' | 'clickbait' | 'fake_news' | 'clickbait_and_fake_news' | 'uncertain';
export type AnalysisMode = 'full' | 'pattern_only' | 'llm_only' | 'degraded';

export interface ConfidenceInterval {
  lower: number;
  upper: number;
}

export interface TokenUsage {
  totalTokens: number;
  budget: number;
  exhausted: boolean;
}

export interface AnalysisResult {
  article: {
    headline: string;
    url?: string;
    sourceDomain?: string;
    author?: string;
  };
  overallScore: number;
  confidence: number;
  confidenceInterval?: ConfidenceInterval;
  riskLevel: RiskLevel;
  classification: Classification;
  timestamp: string;
  agents: AgentResult[];
  evidence: Array<{ agent: string; finding: string; detail?: string }>;
  recommendations: string[];
  analysisMode: AnalysisMode;
  processingTimeMs: number;
  tokenUsage?: TokenUsage;
  toolsAvailable?: string[];
  fromCache?: boolean;
}

export interface PipelineContext {
  article: ArticleInput;
  processedHeadline: string;
  processedBody: string;
  sourceDomain?: string;
  hasBody: boolean;
  hasUrl: boolean;
  hasAuthor: boolean;
  wordCount: number;
  startTime: number;
  language: string;
}
