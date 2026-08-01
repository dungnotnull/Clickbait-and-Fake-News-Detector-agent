import { getLogger } from './logger.js';

const logger = getLogger();

/** Common stopwords per language (small, high-signal sets). */
const STOPWORDS: Record<string, Set<string>> = {
  en: new Set(['the', 'and', 'of', 'to', 'in', 'a', 'is', 'that', 'it', 'for', 'on', 'with', 'as', 'was', 'are', 'this', 'by', 'from', 'at', 'an']),
  es: new Set(['el', 'la', 'de', 'que', 'y', 'en', 'los', 'se', 'las', 'un', 'por', 'con', 'no', 'una', 'su', 'para', 'es', 'al', 'lo', 'como']),
  fr: new Set(['le', 'la', 'de', 'et', 'les', 'des', 'un', 'une', 'du', 'en', 'est', 'que', 'qui', 'dans', 'pour', 'pas', 'sur', 'se', 'au', 'ne']),
  de: new Set(['der', 'die', 'und', 'den', 'von', 'ist', 'das', 'zu', 'mit', 'auf', 'für', 'nicht', 'ein', 'eine', 'sich', 'auch', 'es', 'als', 'bei', 'dem']),
  it: new Set(['il', 'di', 'che', 'la', 'e', 'un', 'in', 'per', 'non', 'una', 'si', 'con', 'del', 'le', 'della', 'sono', 'ma', 'come', 'anche', 'più']),
  pt: new Set(['o', 'de', 'que', 'e', 'do', 'da', 'em', 'um', 'para', 'com', 'não', 'uma', 'os', 'as', 'se', 'por', 'mas', 'como', 'no', 'na']),
};

export interface LanguageDetectionResult {
  language: string;
  confidence: number;
  scores: Record<string, number>;
}

function tokenize(text: string): string[] {
  return text.toLowerCase().replace(/[^\p{L}\s]/gu, ' ').split(/\s+/).filter((t) => t.length > 1);
}

/**
 * Lightweight stopword-ratio language detector for en/es/fr/de/it/pt.
 * Falls back to 'en' with low confidence when no language clearly wins.
 */
export class LanguageDetector {
  detect(text: string): LanguageDetectionResult {
    const tokens = tokenize(text);
    const scores: Record<string, number> = {};
    if (tokens.length === 0) {
      return { language: 'en', confidence: 0, scores };
    }
    const tokenSet = new Set(tokens);
    for (const [lang, stopwords] of Object.entries(STOPWORDS)) {
      let hits = 0;
      for (const t of tokenSet) if (stopwords.has(t)) hits++;
      scores[lang] = hits / Math.min(tokenSet.size, stopwords.size);
    }
    let bestLang = 'en';
    let bestScore = -1;
    for (const [lang, score] of Object.entries(scores)) {
      if (score > bestScore) {
        bestScore = score;
        bestLang = lang;
      }
    }
    const confidence = bestScore <= 0 ? 0 : Math.min(1, bestScore);
    logger.debug('Language detected', { language: bestLang, confidence, scores });
    return { language: bestLang, confidence, scores };
  }

  /** Resolve the effective language from explicit input, else detect, else 'en'. */
  resolve(explicit: string | undefined, text: string): string {
    if (explicit && explicit.trim().length > 0) return explicit.trim().toLowerCase();
    return this.detect(text).language;
  }
}

export const SUPPORTED_LANGUAGES = Object.keys(STOPWORDS);
