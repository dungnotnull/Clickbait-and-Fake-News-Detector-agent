import { getLogger } from './logger.js';

const logger = getLogger();

/**
 * Research-grounded linguistic features. Each function below corresponds to a
 * published result documented in `RESEARCH-PAPER-KNOWLEDGE-BRAIN.md`. They are
 * deterministic, fast, and LLM-independent — they form the interpretable
 * "first-line" detector (Bakir & McStay 2017; systematic reviews).
 */

const STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'if', 'of', 'to', 'in', 'on', 'at', 'by',
  'for', 'with', 'as', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'this',
  'that', 'these', 'those', 'it', 'they', 'he', 'she', 'we', 'you', 'i', 'his',
  'her', 'their', 'our', 'your', 'my', 'its', 'from', 'into', 'over', 'after',
  'before', 'not', 'no', 'so', 'than', 'then', 'there', 'here', 'what', 'which',
  'who', 'whom', 'whose', 'will', 'would', 'can', 'could', 'should', 'may',
  'might', 'must', 'do', 'does', 'did', 'has', 'have', 'had', 'said', 'says',
  'about', 'up', 'out', 'them', 'him', 'me', 'us',
]);

const DEICTIC_PRONOUNS = ['this', 'that', 'these', 'those', 'it', 'they', 'he', 'she'];

const VAGUE_QUANTIFIER_PATTERNS: RegExp[] = [
  /\bsome people\b/i, /\bmany people\b/i, /\bmost people\b/i, /\beveryone\b/i,
  /\bnobody\b/i, /\blots of people\b/i, /\bpeople are saying\b/i,
  /\baccording to (?:some|many|several)\b/i, /\bmany experts\b/i,
  /\bsources say\b/i, /\baccording to reports\b/i, /\bsome say\b/i,
];

const MONTHS = new Set([
  'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august',
  'september', 'october', 'november', 'december',
]);

export interface ResearchFeatures {
  /** Deictic/forward-reference pronouns in the headline (curiosity gap). */
  forwardReferenceCount: number;
  /** Second-person (you/your) address in the headline. */
  readerAddressCount: number;
  /** Headline is a question or ends with "?". */
  isQuestionHeadline: boolean;
  /** Content-word Jaccard overlap between headline and body (0..1). */
  headlineBodyOverlap: number;
  /** Overlap is low enough to suggest headline-body mismatch. */
  headlineBodyMismatch: boolean;
  /** Vague quantifier / unverified-attribution phrases. */
  vagueQuantifierCount: number;
  /** Number of attribution-bearing claim sentences. */
  claimCount: number;
  /** Fraction of claims with a named (capitalized) source. 0..1. */
  namedSourceRatio: number;
  /** Fraction of claims with vague sourcing. 0..1. */
  vagueSourceRatio: number;
  /** Count of specificity markers (dates, money, percentages, named entities). */
  specificityScore: number;
  /** Low specificity relative to claims (weak evidence). */
  lowSpecificity: boolean;
  /** Body lexical diversity (type-token ratio, 0..1). */
  lexicalDiversity: number;
}

function contentWords(text: string): Set<string> {
  const tokens = text.toLowerCase().replace(/[^\w\s']/g, ' ').split(/\s+/);
  return new Set(tokens.filter((t) => t.length > 2 && !STOPWORDS.has(t)));
}

function countReaderAddress(headline: string): number {
  return (headline.match(/\b(?:you|your|yours|yourself)\b/gi) ?? []).length;
}

function countForwardReference(headline: string): number {
  const tokens = headline.toLowerCase().split(/\s+/);
  return tokens.filter((t) => DEICTIC_PRONOUNS.includes(t.replace(/[^a-z]/g, ''))).length;
}

function extractClaims(text: string): string[] {
  const sentences = text.split(/(?<=[.!?])\s+/).filter((s) => s.length > 20);
  const claimIndicators = [
    /\b(?:said|stated|claimed|reported|announced|declared|confirmed)\b/i,
    /\b(?:according to|based on|data shows|study found|research indicates)\b/i,
    /\b\d+%\s*(?:of|more|less|increase|decrease)\b/i,
    /\$\d+(?:\.\d+)?\s*(?:billion|million|trillion|thousand)\b/i,
  ];
  return sentences.filter((s) => claimIndicators.some((re) => re.test(s)));
}

function namedSourceRatio(claims: string[]): { named: number; vague: number } {
  if (claims.length === 0) return { named: 0, vague: 0 };
  let named = 0;
  let vague = 0;
  for (const c of claims) {
    const hasNamed = /\b[A-Z][a-z]+(?:\s[A-Z][a-z]+)?\s+(?:said|stated|told|reported|wrote|announced|noted)/.test(c) ||
      /(?:according to)\s+[A-Z][a-z]+/.test(c);
    const hasVague = /\b(?:sources?|officials?|insiders?|experts?|reports?|rumors?)\s*(?:said|say|believe|claim|report)?\b/i.test(c) ||
      /\b(?:according to (?:reports?|sources?|officials?))\b/i.test(c);
    if (hasVague) vague++;
    else if (hasNamed) named++;
  }
  return { named, vague };
}

function specificityScore(text: string): number {
  let score = 0;
  // 4-digit years
  score += (text.match(/\b(?:19|20)\d{2}\b/g) ?? []).length;
  // month names
  const lower = text.toLowerCase();
  for (const m of MONTHS) if (lower.includes(m)) score++;
  // monetary figures
  score += (text.match(/\$\s?\d+(?:\.\d+)?\s?(?:billion|million|trillion|thousand|bn|m|k)?/gi) ?? []).length;
  // percentages with context
  score += (text.match(/\b\d+(?:\.\d+)?%/g) ?? []).length;
  // capitalized proper-noun-like sequences (2+ words)
  const capsSeq = text.match(/\b[A-Z][a-z]{2,}\s[A-Z][a-z]{2,}/g) ?? [];
  score += Math.min(capsSeq.length, 5);
  return score;
}

function lexicalDiversity(text: string): number {
  const tokens = text.toLowerCase().replace(/[^\w\s']/g, ' ').split(/\s+/).filter((t) => t.length > 0);
  if (tokens.length === 0) return 0;
  const types = new Set(tokens);
  return types.size / tokens.length;
}

export function extractResearchFeatures(headline: string, body: string): ResearchFeatures {
  const claims = body ? extractClaims(body) : [];
  const { named, vague } = namedSourceRatio(claims);
  const namedRatio = claims.length > 0 ? named / claims.length : 0;
  const vagueRatio = claims.length > 0 ? vague / claims.length : 0;

  let overlap = 1;
  let mismatch = false;
  if (body && body.trim().length > 0) {
    const hWords = contentWords(headline);
    const bWords = contentWords(body);
    const inter = [...hWords].filter((w) => bWords.has(w)).length;
    const union = new Set([...hWords, ...bWords]).size;
    overlap = union > 0 ? inter / union : 0;
    mismatch = overlap < 0.12 && hWords.size >= 3 && bWords.size >= 5;
  }

  const spec = specificityScore(`${headline} ${body}`);
  const lowSpec = claims.length > 0 && spec === 0;

  const features: ResearchFeatures = {
    forwardReferenceCount: countForwardReference(headline),
    readerAddressCount: countReaderAddress(headline),
    isQuestionHeadline: headline.trim().endsWith('?'),
    headlineBodyOverlap: Number(overlap.toFixed(4)),
    headlineBodyMismatch: mismatch,
    vagueQuantifierCount: VAGUE_QUANTIFIER_PATTERNS.reduce((n, re) => n + (re.test(body) ? 1 : 0), 0) +
      VAGUE_QUANTIFIER_PATTERNS.reduce((n, re) => n + (re.test(headline) ? 1 : 0), 0),
    claimCount: claims.length,
    namedSourceRatio: Number(namedRatio.toFixed(4)),
    vagueSourceRatio: Number(vagueRatio.toFixed(4)),
    specificityScore: spec,
    lowSpecificity: lowSpec,
    lexicalDiversity: Number(lexicalDiversity(body).toFixed(4)),
  };

  logger.debug('Research features extracted', { features });
  return features;
}

/**
 * Convert research features into discrete, evidence-bearing findings with
 * modest, research-justified score deltas. Designed to be additive and
 * conservative so the deterministic floor stays stable.
 */
export function researchFindings(
  features: ResearchFeatures,
  hasBody: boolean,
): Array<{ category: string; description: string; severity: 'low' | 'medium' | 'high'; evidence?: string; delta: number; axis: 'clickbait' | 'fake_news' }> {
  const out: Array<{ category: string; description: string; severity: 'low' | 'medium' | 'high'; evidence?: string; delta: number; axis: 'clickbait' | 'fake_news' }> = [];

  // Curiosity-gap forward reference (Potthast 2016; Chakraborty 2016)
  if (features.forwardReferenceCount >= 2) {
    out.push({
      category: 'forward_reference',
      description: `Headline relies on ${features.forwardReferenceCount} forward-reference pronouns (curiosity-gap device)`,
      severity: 'medium',
      evidence: `${features.forwardReferenceCount} deictic pronouns`,
      delta: 0.08,
      axis: 'clickbait',
    });
  }

  // Second-person address (Chakraborty 2016)
  if (features.readerAddressCount >= 1) {
    out.push({
      category: 'reader_address',
      description: 'Headline addresses the reader directly (second-person)',
      severity: 'low',
      evidence: `${features.readerAddressCount} you/your token(s)`,
      delta: 0.05,
      axis: 'clickbait',
    });
  }

  // Question teaser (Biyani 2016)
  if (features.isQuestionHeadline) {
    out.push({
      category: 'question_teaser',
      description: 'Headline is phrased as a question (withheld answer)',
      severity: 'low',
      delta: 0.05,
      axis: 'clickbait',
    });
  }

  if (hasBody) {
    // Headline-body mismatch (Chen 2015; stance proxy Riedel 2017)
    if (features.headlineBodyMismatch) {
      out.push({
        category: 'headline_body_mismatch',
        description: `Low headline-body overlap (${(features.headlineBodyOverlap * 100).toFixed(0)}%): body may not deliver the headline promise`,
        severity: 'high',
        evidence: `overlap ${features.headlineBodyOverlap}`,
        delta: 0.12,
        axis: 'clickbait',
      });
    }

    // Vague quantifiers / unverified attribution (Rashkin 2017; Wang 2017)
    if (features.vagueQuantifierCount >= 1) {
      out.push({
        category: 'vague_quantifiers',
        description: `${features.vagueQuantifierCount} vague quantifier/unverified-attribution phrase(s)`,
        severity: features.vagueQuantifierCount >= 3 ? 'high' : 'medium',
        evidence: `${features.vagueQuantifierCount} vague phrase(s)`,
        delta: Math.min(0.15, 0.06 * features.vagueQuantifierCount),
        axis: 'fake_news',
      });
    }

    // Named-source credibility (Wang 2017; Popat 2018)
    if (features.claimCount > 0 && features.vagueSourceRatio > 0.5) {
      out.push({
        category: 'poor_named_source_ratio',
        description: `Most claims use vague rather than named sourcing (${(features.vagueSourceRatio * 100).toFixed(0)}% vague)`,
        severity: 'high',
        evidence: `vague ratio ${features.vagueSourceRatio}`,
        delta: 0.1,
        axis: 'fake_news',
      });
    } else if (features.claimCount > 0 && features.namedSourceRatio >= 0.5) {
      // Named sourcing is a credibility signal -> reduce fake-news risk.
      out.push({
        category: 'named_source_support',
        description: `Claims are mostly backed by named sources (${(features.namedSourceRatio * 100).toFixed(0)}% named)`,
        severity: 'low',
        evidence: `named ratio ${features.namedSourceRatio}`,
        delta: -0.08,
        axis: 'fake_news',
      });
    }

    // Specificity markers (Pérez-Rosas 2018; Pennycook & Rand 2019)
    if (features.lowSpecificity) {
      out.push({
        category: 'low_specificity',
        description: 'Claims lack specificity markers (dates, money, percentages, named entities)',
        severity: 'medium',
        delta: 0.06,
        axis: 'fake_news',
      });
    }
  }

  return out;
}
