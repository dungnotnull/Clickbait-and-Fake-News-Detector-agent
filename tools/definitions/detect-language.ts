import type { ToolDefinition } from '../types.js';
import { ok } from '../registry.js';
import { LanguageDetector, SUPPORTED_LANGUAGES } from '../../scripts/utils/language-detector.js';

export interface DetectLanguageParams {
  text: string;
}

export interface DetectLanguageOutput {
  language: string;
  confidence: number;
  supported: string[];
}

export const detectLanguageTool: ToolDefinition<DetectLanguageParams, DetectLanguageOutput> = {
  name: 'detect.language',
  description:
    'Detects the dominant language of a text via stopword-ratio scoring (en/es/fr/de/it/pt). Returns the language, a confidence, and the list of supported languages.',
  parameters: {
    type: 'object',
    required: ['text'],
    properties: {
      text: { type: 'string', minLength: 1, description: 'The text to classify.' },
    },
    additionalProperties: false,
  },
  handler: (params) => {
    const detector = new LanguageDetector();
    const result = detector.detect(params.text);
    return ok<DetectLanguageOutput>({
      language: result.language,
      confidence: result.confidence,
      supported: SUPPORTED_LANGUAGES,
    });
  },
};
