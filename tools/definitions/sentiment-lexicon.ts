import type { ToolDefinition } from '../types.js';
import { ok } from '../registry.js';

/**
 * Lexicon-based sentiment / manipulation analysis. Centralises the emotion,
 * political-bias, and us-vs-them lexicons used by the sentiment analyzer
 * agent so the heuristics live in exactly one place.
 */

export type Emotion = 'anger' | 'fear' | 'outrage' | 'joy';

export const EMOTION_LEXICON: Record<Emotion, readonly string[]> = {
  anger: ['outrage', 'furious', 'angry', 'disgusting', 'despicable', 'sick', 'appalling'],
  fear: ['terrifying', 'danger', 'threat', 'crisis', 'panic', 'alarm', 'warning', 'fear'],
  outrage: ['scandal', 'exposed', 'busted', 'caught', 'slammed', 'destroyed', 'demolished'],
  joy: ['amazing', 'incredible', 'wonderful', 'fantastic', 'thrilled', 'delighted'],
};

export const BIAS_LEXICON: Record<'left' | 'right', readonly string[]> = {
  left: ['progressive', 'activists demand', 'systemic', 'marginalized', 'right-wing', 'conservative backlash'],
  right: ['patriot', 'freedom', 'woke', 'cancel culture', 'left-wing', 'liberal agenda'],
};

export const US_VS_THEM_PATTERN = /\b(?:we|us|our)\b.{0,30}\b(?:they|them|their|those)\b/gi;

/** Multilingual emotion lexicons. English is the primary set; others are
 * supplementary high-signal terms. Unknown languages fall back to English. */
export const EMOTION_LEXICON_MULTILINGUAL: Record<string, Record<Emotion, readonly string[]>> = {
  en: EMOTION_LEXICON,
  es: {
    anger: ['indignación', 'furioso', 'despreciable', 'asqueroso', 'escandaloso'],
    fear: ['aterrador', 'peligro', 'amenaza', 'crisis', 'pánico', 'alarma'],
    outrage: ['escándalo', 'expuesto', 'descubierto', 'destruido'],
    joy: ['increíble', 'maravilloso', 'fantástico', 'emocionado'],
  },
  fr: {
    anger: ['indignation', 'furieux', 'dégoûtant', 'scandaleux'],
    fear: ['terrifiant', 'danger', 'menace', 'crise', 'panique'],
    outrage: ['scandale', 'exposé', 'détruit', 'démasqué'],
    joy: ['incroyable', 'merveilleux', 'fantastique', 'ravi'],
  },
  de: {
    anger: ['empört', 'wütend', 'abscheulich', 'skandalös'],
    fear: ['erschreckend', 'gefahr', 'bedrohung', 'krise', 'panik'],
    outrage: ['skandal', 'entlarvt', 'zerstört', 'ertappt'],
    joy: ['unglaublich', 'wunderbar', 'fantastisch', 'begeistert'],
  },
};

export interface SentimentLexiconParams {
  text: string;
  language?: string;
}

export interface SentimentLexiconOutput {
  emotionCount: number;
  dominantEmotion: Emotion | '';
  emotionCounts: Record<Emotion, number>;
  biasCounts: Record<'left' | 'right', number>;
  detectedBias: 'left' | 'right' | '';
  usVsThemCount: number;
  language: string;
}

export const sentimentLexiconTool: ToolDefinition<SentimentLexiconParams, SentimentLexiconOutput> = {
  name: 'analyze.sentiment_lexicon',
  description:
    'Counts emotional, political-bias, and us-vs-them language in text using deterministic lexicons. Returns aggregate counts and a dominant emotion.',
  parameters: {
    type: 'object',
    required: ['text'],
    properties: {
      text: { type: 'string', description: 'The text to analyse.', minLength: 1 },
      language: { type: 'string', description: 'ISO 639-1 language code (default: detected/english).' },
    },
    additionalProperties: false,
  },
  handler: (params) => {
    const language = (params.language ?? 'en').toLowerCase();
    const lexicon = EMOTION_LEXICON_MULTILINGUAL[language] ?? EMOTION_LEXICON;
    const textLower = params.text.toLowerCase();

    const emotionCounts: Record<Emotion, number> = { anger: 0, fear: 0, outrage: 0, joy: 0 };
    let emotionCount = 0;
    let dominantEmotion: Emotion | '' = '';
    let maxEmotionCount = 0;

    for (const emotion of Object.keys(lexicon) as Emotion[]) {
      const words = lexicon[emotion];
      let count = 0;
      for (const w of words) {
        if (textLower.includes(w)) count++;
      }
      emotionCounts[emotion] = count;
      emotionCount += count;
      if (count > maxEmotionCount) {
        maxEmotionCount = count;
        dominantEmotion = emotion;
      }
    }

    const biasCounts: Record<'left' | 'right', number> = { left: 0, right: 0 };
    let detectedBias: 'left' | 'right' | '' = '';
    for (const bias of Object.keys(BIAS_LEXICON) as Array<'left' | 'right'>) {
      const indicators = BIAS_LEXICON[bias];
      let count = 0;
      for (const ind of indicators) {
        if (textLower.includes(ind)) count++;
      }
      biasCounts[bias] = count;
      if (count >= 2 && !detectedBias) detectedBias = bias;
    }

    const usVsThemMatches = params.text.match(US_VS_THEM_PATTERN);
    const usVsThemCount = usVsThemMatches ? usVsThemMatches.length : 0;

    return ok<SentimentLexiconOutput>({
      language,
      emotionCount,
      dominantEmotion,
      emotionCounts,
      biasCounts,
      detectedBias,
      usVsThemCount,
    });
  },
};
