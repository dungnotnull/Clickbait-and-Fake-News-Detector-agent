import { getLogger } from './logger.js';

const logger = getLogger();

export type PatternSeverity = 'low' | 'medium' | 'high';

export interface PatternDefinition {
  regex: RegExp;
  category: string;
  description: string;
  severity: PatternSeverity;
  score: number;
}

export interface PatternMatch {
  pattern: PatternDefinition;
  matchedText: string;
  index: number;
}

export interface PatternMatchResult {
  matches: PatternMatch[];
  totalScore: number;
  confidence: number;
  categories: string[];
}

const SEVERITY_WEIGHT: Record<PatternSeverity, number> = {
  low: 0.5,
  medium: 0.8,
  high: 1.0,
};

export const CLICKBAIT_PATTERNS: PatternDefinition[] = [
  // Curiosity Gap
  { regex: /you\s*won'?t\s*believe/gi, category: 'curiosity_gap', description: 'Curiosity gap: "You won\'t believe"', severity: 'high', score: 0.85 },
  { regex: /what\s*happened\s*next/gi, category: 'curiosity_gap', description: 'Curiosity gap: "What happened next"', severity: 'high', score: 0.80 },
  { regex: /this\s*is\s*what/gi, category: 'curiosity_gap', description: 'Curiosity gap: "This is what"', severity: 'medium', score: 0.65 },
  { regex: /the\s*reason\s*why/gi, category: 'curiosity_gap', description: 'Curiosity gap: "The reason why"', severity: 'medium', score: 0.60 },
  { regex: /what\s*this\s*means/gi, category: 'curiosity_gap', description: 'Curiosity gap: "What this means"', severity: 'medium', score: 0.60 },
  { regex: /here'?s\s*why/gi, category: 'curiosity_gap', description: 'Curiosity gap: "Here\'s why"', severity: 'medium', score: 0.55 },
  { regex: /what\s*you\s*need\s*to\s*know/gi, category: 'curiosity_gap', description: 'Curiosity gap: "What you need to know"', severity: 'medium', score: 0.50 },
  { regex: /this\s*one\s*(?:thing|trick|reason)/gi, category: 'curiosity_gap', description: 'Curiosity gap: "This one thing/trick/reason"', severity: 'medium', score: 0.60 },
  { regex: /is\s*not\s*what\s*you\s*think/gi, category: 'curiosity_gap', description: 'Curiosity gap: "Is not what you think"', severity: 'high', score: 0.75 },
  { regex: /will\s*shock\s*you/gi, category: 'curiosity_gap', description: 'Curiosity gap: "Will shock you"', severity: 'high', score: 0.80 },
  { regex: /you'?ll?\s*never\s*guess/gi, category: 'curiosity_gap', description: 'Curiosity gap: "You\'ll never guess"', severity: 'high', score: 0.75 },

  // Emotional Amplification
  { regex: /\bshocking\b/gi, category: 'emotional_amplification', description: 'Emotional amplification: "shocking"', severity: 'high', score: 0.75 },
  { regex: /\boutrageous\b/gi, category: 'emotional_amplification', description: 'Emotional amplification: "outrageous"', severity: 'high', score: 0.75 },
  { regex: /\bbombshell\b/gi, category: 'emotional_amplification', description: 'Emotional amplification: "bombshell"', severity: 'high', score: 0.75 },
  { regex: /\bhorrifying\b/gi, category: 'emotional_amplification', description: 'Emotional amplification: "horrifying"', severity: 'high', score: 0.75 },
  { regex: /\bdestroy(?:ed|s)\b/gi, category: 'emotional_amplification', description: 'Emotional amplification: "destroyed"', severity: 'high', score: 0.70 },
  { regex: /\bmeltdown\b/gi, category: 'emotional_amplification', description: 'Emotional amplification: "meltdown"', severity: 'high', score: 0.70 },
  { regex: /\bunbelievable\b/gi, category: 'emotional_amplification', description: 'Emotional amplification: "unbelievable"', severity: 'high', score: 0.70 },
  { regex: /\bmind.?blowing\b/gi, category: 'emotional_amplification', description: 'Emotional amplification: "mind-blowing"', severity: 'high', score: 0.70 },
  { regex: /\bepic\b/gi, category: 'emotional_amplification', description: 'Emotional amplification: "epic"', severity: 'medium', score: 0.50 },
  { regex: /\binsane\b/gi, category: 'emotional_amplification', description: 'Emotional amplification: "insane"', severity: 'medium', score: 0.55 },
  { regex: /\bstunning\b/gi, category: 'emotional_amplification', description: 'Emotional amplification: "stunning"', severity: 'medium', score: 0.55 },
  { regex: /!{2,}/g, category: 'emotional_amplification', description: 'Excessive exclamation marks', severity: 'medium', score: 0.50 },

  // Numbered List Hooks
  { regex: /\d+\s+things\b/gi, category: 'numbered_list', description: 'Numbered list: "N things"', severity: 'medium', score: 0.55 },
  { regex: /\d+\s+reasons\b/gi, category: 'numbered_list', description: 'Numbered list: "N reasons"', severity: 'medium', score: 0.55 },
  { regex: /\d+\s+ways\b/gi, category: 'numbered_list', description: 'Numbered list: "N ways"', severity: 'medium', score: 0.50 },
  { regex: /\d+\s+signs\b/gi, category: 'numbered_list', description: 'Numbered list: "N signs"', severity: 'medium', score: 0.55 },
  { regex: /\d+\s+secrets\b/gi, category: 'numbered_list', description: 'Numbered list: "N secrets"', severity: 'high', score: 0.65 },
  { regex: /\d+\s+mistakes\b/gi, category: 'numbered_list', description: 'Numbered list: "N mistakes"', severity: 'medium', score: 0.50 },
  { regex: /\d+\s+facts\b/gi, category: 'numbered_list', description: 'Numbered list: "N facts"', severity: 'medium', score: 0.50 },
  { regex: /top\s+\d+/gi, category: 'numbered_list', description: 'Numbered list: "Top N"', severity: 'low', score: 0.35 },

  // Question Teasers
  { regex: /could\s*this/gi, category: 'question_teaser', description: 'Question teaser: "Could this"', severity: 'medium', score: 0.55 },
  { regex: /what\s*if/gi, category: 'question_teaser', description: 'Question teaser: "What if"', severity: 'medium', score: 0.50 },
  { regex: /guess\s*what/gi, category: 'question_teaser', description: 'Question teaser: "Guess what"', severity: 'medium', score: 0.55 },

  // Exaggeration
  { regex: /everyone\s*(?:is|was|will\s*be)/gi, category: 'exaggeration', description: 'Exaggeration: "everyone is/was"', severity: 'medium', score: 0.55 },
  { regex: /\bnobody\b/gi, category: 'exaggeration', description: 'Exaggeration: "nobody"', severity: 'medium', score: 0.50 },
  { regex: /best\s*ever/gi, category: 'exaggeration', description: 'Exaggeration: "best ever"', severity: 'medium', score: 0.55 },
  { regex: /worst\s*ever/gi, category: 'exaggeration', description: 'Exaggeration: "worst ever"', severity: 'medium', score: 0.55 },
  { regex: /of\s*all\s*time/gi, category: 'exaggeration', description: 'Exaggeration: "of all time"', severity: 'medium', score: 0.50 },
  { regex: /game.?changer/gi, category: 'exaggeration', description: 'Exaggeration: "game changer"', severity: 'medium', score: 0.50 },
  { regex: /chang(?:ed|es)\s*everything/gi, category: 'exaggeration', description: 'Exaggeration: "changed everything"', severity: 'high', score: 0.65 },
  { regex: /broke?\s*the\s*internet/gi, category: 'exaggeration', description: 'Exaggeration: "broke the internet"', severity: 'high', score: 0.70 },

  // Urgency & FOMO
  { regex: /before\s*it'?s?\s*too\s*late/gi, category: 'urgency_fomo', description: 'Urgency: "before it\'s too late"', severity: 'high', score: 0.70 },
  { regex: /going\s*viral/gi, category: 'urgency_fomo', description: 'FOMO: "going viral"', severity: 'medium', score: 0.55 },
  { regex: /trending\s*now/gi, category: 'urgency_fomo', description: 'FOMO: "trending now"', severity: 'medium', score: 0.50 },
  { regex: /don'?t\s*miss/gi, category: 'urgency_fomo', description: 'FOMO: "don\'t miss"', severity: 'medium', score: 0.55 },

  // Vague References
  { regex: /this\s*(?:man|woman|person|guy|girl)/gi, category: 'vague_reference', description: 'Vague reference: "this man/woman/person"', severity: 'medium', score: 0.55 },
  { regex: /this\s*(?:celebrity|star|actor|actress)/gi, category: 'vague_reference', description: 'Vague reference: "this celebrity/star"', severity: 'medium', score: 0.55 },
  { regex: /they\s*didn'?t\s*expect/gi, category: 'vague_reference', description: 'Vague reference: "they didn\'t expect"', severity: 'medium', score: 0.55 },
  { regex: /nobody\s*expected/gi, category: 'vague_reference', description: 'Vague reference: "nobody expected"', severity: 'medium', score: 0.55 },
  { regex: /one\s*simple/gi, category: 'vague_reference', description: 'Vague reference: "one simple"', severity: 'medium', score: 0.50 },

  // Before/After
  { regex: /you'?ll?\s*never\s*guess/gi, category: 'before_after', description: 'Before/after: "you\'ll never guess"', severity: 'high', score: 0.75 },
];

export const FAKE_NEWS_PATTERNS: PatternDefinition[] = [
  // Sensational Language
  { regex: /\bexposed\b/gi, category: 'sensational_language', description: 'Sensational: "exposed"', severity: 'high', score: 0.65 },
  { regex: /\bcover.?up\b/gi, category: 'sensational_language', description: 'Sensational: "cover-up"', severity: 'high', score: 0.65 },
  { regex: /\bscandal\b/gi, category: 'sensational_language', description: 'Sensational: "scandal"', severity: 'medium', score: 0.45 },
  { regex: /\bleaked\b/gi, category: 'sensational_language', description: 'Sensational: "leaked"', severity: 'medium', score: 0.45 },
  { regex: /\bTRUTH\b/g, category: 'sensational_language', description: 'Sensational: "TRUTH" in caps', severity: 'medium', score: 0.50 },
  { regex: /they\s*don'?t\s*want\s*you\s*to\s*know/gi, category: 'sensational_language', description: 'Sensational: "they don\'t want you to know"', severity: 'high', score: 0.75 },
  { regex: /mainstream\s*media\s*won'?t/gi, category: 'sensational_language', description: 'Sensational: "mainstream media won\'t"', severity: 'high', score: 0.70 },
  { regex: /[!?]{3,}/g, category: 'sensational_language', description: 'Excessive punctuation', severity: 'medium', score: 0.45 },

  // Source Attribution Issues
  { regex: /sources\s*say/gi, category: 'source_attribution', description: 'Vague sourcing: "sources say"', severity: 'medium', score: 0.55 },
  { regex: /some\s*people\s*(?:say|think|believe)/gi, category: 'source_attribution', description: 'Vague sourcing: "some people say/think"', severity: 'medium', score: 0.50 },
  { regex: /many\s*experts/gi, category: 'source_attribution', description: 'Vague sourcing: "many experts"', severity: 'medium', score: 0.50 },
  { regex: /anonymous\s*source/gi, category: 'source_attribution', description: 'Vague sourcing: "anonymous source"', severity: 'medium', score: 0.45 },
  { regex: /according\s*to\s*reports/gi, category: 'source_attribution', description: 'Vague sourcing: "according to reports"', severity: 'medium', score: 0.50 },
  { regex: /rumor\s*has\s*it/gi, category: 'source_attribution', description: 'Vague sourcing: "rumor has it"', severity: 'high', score: 0.60 },
  { regex: /insiders?\s*say/gi, category: 'source_attribution', description: 'Vague sourcing: "insiders say"', severity: 'medium', score: 0.50 },
  { regex: /unconfirmed\s*reports/gi, category: 'source_attribution', description: 'Vague sourcing: "unconfirmed reports"', severity: 'high', score: 0.60 },

  // Conspiracy Indicators
  { regex: /new\s*world\s*order/gi, category: 'conspiracy', description: 'Conspiracy: "new world order"', severity: 'high', score: 0.70 },
  { regex: /deep\s*state/gi, category: 'conspiracy', description: 'Conspiracy: "deep state"', severity: 'high', score: 0.65 },
  { regex: /\bwake\s*up\b/gi, category: 'conspiracy', description: 'Conspiracy: "wake up"', severity: 'medium', score: 0.50 },
  { regex: /sheeple/gi, category: 'conspiracy', description: 'Conspiracy: "sheeple"', severity: 'high', score: 0.65 },
  { regex: /mind\s*control/gi, category: 'conspiracy', description: 'Conspiracy: "mind control"', severity: 'high', score: 0.70 },
  { regex: /false\s*flag/gi, category: 'conspiracy', description: 'Conspiracy: "false flag"', severity: 'high', score: 0.70 },
  { regex: /depopulation/gi, category: 'conspiracy', description: 'Conspiracy: "depopulation"', severity: 'high', score: 0.70 },
  { regex: /the\s*elites?\s*(?:are|want|plan)/gi, category: 'conspiracy', description: 'Conspiracy: "the elites are/want/plan"', severity: 'medium', score: 0.55 },

  // Factual Claim Red Flags
  { regex: /\d+%\s*of\s*people\s*(?:say|think|believe)/gi, category: 'unverified_claims', description: 'Unverified: "N% of people say"', severity: 'high', score: 0.60 },
  { regex: /studies\s*show/gi, category: 'unverified_claims', description: 'Unverified: "studies show" without citation', severity: 'medium', score: 0.45 },
  { regex: /science\s*proves/gi, category: 'unverified_claims', description: 'Unverified: "science proves"', severity: 'medium', score: 0.45 },
  { regex: /doctors\s*hate/gi, category: 'unverified_claims', description: 'Unverified: "doctors hate"', severity: 'high', score: 0.65 },
  { regex: /\bpurportedly\b/gi, category: 'unverified_claims', description: 'Hedging: "purportedly"', severity: 'medium', score: 0.40 },

  // Appeal to Fear
  { regex: /^(?:beware|warning|danger|threat)\b/gi, category: 'appeal_to_fear', description: 'Appeal to fear at headline start', severity: 'high', score: 0.55 },
];

export class PatternMatcher {
  match(text: string, patterns: PatternDefinition[]): PatternMatch[] {
    const matches: PatternMatch[] = [];

    for (const pattern of patterns) {
      const regex = new RegExp(pattern.regex.source, pattern.regex.flags);
      let match: RegExpExecArray | null;

      while ((match = regex.exec(text)) !== null) {
        matches.push({
          pattern,
          matchedText: match[0],
          index: match.index,
        });

        if (match.index === regex.lastIndex) {
          regex.lastIndex++;
        }
      }
    }

    return matches;
  }

  score(matches: PatternMatch[], textLength: number): PatternMatchResult {
    if (matches.length === 0) {
      return { matches: [], totalScore: 0, confidence: 0.5, categories: [] };
    }

    let weightedSum = 0;
    const categories = new Set<string>();

    for (const m of matches) {
      const severityWeight = SEVERITY_WEIGHT[m.pattern.severity];
      weightedSum += m.pattern.score * severityWeight;
      categories.add(m.pattern.category);
    }

    const densityFactor = textLength > 0
      ? Math.min(2.0, 1.0 + (matches.length / Math.max(1, textLength / 20)))
      : 1.0;

    const totalScore = Math.min(1.0, weightedSum * densityFactor * 0.5);

    let confidence: number;
    if (matches.length >= 3) {
      confidence = 0.9;
    } else if (matches.length === 2) {
      confidence = 0.75;
    } else {
      confidence = 0.6;
    }

    logger.debug('Pattern matching complete', {
      matchCount: matches.length,
      totalScore,
      confidence,
      categories: Array.from(categories),
    });

    return {
      matches,
      totalScore,
      confidence,
      categories: Array.from(categories),
    };
  }

  matchClickbait(text: string): PatternMatchResult {
    const matches = this.match(text, CLICKBAIT_PATTERNS);
    return this.score(matches, text.length);
  }
  matchFakeNews(text: string): PatternMatchResult {
    const matches = this.match(text, FAKE_NEWS_PATTERNS);

    let weightedSum = 0;
    const categories = new Set<string>();

    for (const m of matches) {
      let multiplier = 1.0;
      if (m.pattern.category === 'conspiracy') multiplier = 1.1;
      if (m.pattern.category === 'source_attribution') multiplier = 1.2;

      weightedSum += m.pattern.score * SEVERITY_WEIGHT[m.pattern.severity] * multiplier;
      categories.add(m.pattern.category);
    }

    const totalScore = Math.min(1.0, weightedSum * 0.5);

    let confidence: number;
    const highSeverityCount = matches.filter((m) => m.pattern.severity === 'high').length;
    if (highSeverityCount >= 2) {
      confidence = 0.9;
    } else if (highSeverityCount >= 1 || matches.length >= 3) {
      confidence = 0.75;
    } else {
      confidence = 0.6;
    }

    return { matches, totalScore, confidence, categories: Array.from(categories) };
  }

  detectAllCaps(text: string): boolean {
    const letters = text.replace(/[^A-Za-z]/g, '');
    if (letters.length < 10) return false;
    const upperCount = text.replace(/[^A-Z]/g, '').length;
    return upperCount / letters.length > 0.7;
  }

  detectExcessivePunctuation(text: string): boolean {
    return /[!?]{3,}/.test(text) || (text.match(/[!?]/g)?.length ?? 0) > 5;
  }
}
