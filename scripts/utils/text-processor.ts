import { getLogger } from './logger.js';

const logger = getLogger();

export interface ProcessedArticle {
  headline: string;
  body: string;
  url?: string;
  sourceDomain?: string;
  author?: string;
  publishedDate?: string;
  category?: string;
  language: string;
  metadata: Record<string, unknown>;
  wordCount: number;
  headlineWordCount: number;
  hasBody: boolean;
}

export interface TextProcessorOptions {
  maxBodyLength?: number;
  minHeadlineLength?: number;
  maxHeadlineLength?: number;
}

export class TextProcessor {
  private readonly options: Required<TextProcessorOptions>;

  constructor(options: TextProcessorOptions = {}) {
    this.options = {
      maxBodyLength: options.maxBodyLength ?? 50000,
      minHeadlineLength: options.minHeadlineLength ?? 5,
      maxHeadlineLength: options.maxHeadlineLength ?? 300,
    };
  }

  cleanHtml(html: string): string {
    let text = html;

    text = text.replace(/<script[\s\S]*?<\/script>/gi, '');
    text = text.replace(/<style[\s\S]*?<\/style>/gi, '');
    text = text.replace(/<nav[\s\S]*?<\/nav>/gi, '');
    text = text.replace(/<footer[\s\S]*?<\/footer>/gi, '');
    text = text.replace(/<header[\s\S]*?<\/header>/gi, '');

    text = text.replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, '$1\n\n');
    text = text.replace(/<h[2-6][^>]*>([\s\S]*?)<\/h[2-6]>/gi, '$1\n');
    text = text.replace(/<p[^>]*>([\s\S]*?)<\/p>/gi, '$1\n\n');
    text = text.replace(/<br\s*\/?>/gi, '\n');
    text = text.replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, '• $1\n');

    text = text.replace(/<[^>]+>/g, '');

    text = text.replace(/&nbsp;/g, ' ');
    text = text.replace(/&amp;/g, '&');
    text = text.replace(/&lt;/g, '<');
    text = text.replace(/&gt;/g, '>');
    text = text.replace(/&quot;/g, '"');
    text = text.replace(/&#39;/g, "'");
    text = text.replace(/&apos;/g, "'");
    text = text.replace(/&hellip;/g, '...');
    text = text.replace(/&mdash;/g, '—');
    text = text.replace(/&ndash;/g, '–');
    text = text.replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(parseInt(code, 10)));

    text = text.replace(/[ \t]+/g, ' ');
    text = text.replace(/\n{3,}/g, '\n\n');
    text = text.trim();

    return text;
  }

  normalize(text: string): string {
    return text
      .replace(/[\u201C\u201D\u201F]/g, '"')
      .replace(/[\u2018\u2019\u201B]/g, "'")
      .replace(/[\u2013\u2014]/g, '-')
      .replace(/[\u2026]/g, '...')
      .replace(/[\u00A0\u2000-\u200A\u202F\u205F\u3000]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  tokenize(text: string): string[] {
    return text
      .toLowerCase()
      .replace(/[^\w\s']/g, ' ')
      .split(/\s+/)
      .filter((token) => token.length > 0);
  }

  extractDomain(url: string): string | undefined {
    try {
      const parsed = new URL(url);
      return parsed.hostname.replace(/^www\./, '');
    } catch {
      return undefined;
    }
  }

  extractHeadlineFromHtml(html: string): string | undefined {
    const h1Match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    if (h1Match && h1Match[1]) {
      return this.normalize(this.cleanHtml(h1Match[1]));
    }

    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    if (titleMatch && titleMatch[1]) {
      const title = this.normalize(this.cleanHtml(titleMatch[1]));
      const parts = title.split(/\s+[|–-]\s+/);
      return parts[0]?.trim() || title;
    }

    const ogTitleMatch = html.match(/<meta\s+property=["']og:title["']\s+content=["']([^"']+)["']/i);
    if (ogTitleMatch && ogTitleMatch[1]) {
      return this.normalize(ogTitleMatch[1]);
    }

    return undefined;
  }

  extractArticleFromHtml(html: string): { headline?: string; body?: string } {
    const headline = this.extractHeadlineFromHtml(html);

    const articleMatch = html.match(/<article[^>]*>([\s\S]*?)<\/article>/i);
    if (articleMatch && articleMatch[1]) {
      const body = this.cleanHtml(articleMatch[1]);
      return { headline, body: this.normalize(body) };
    }

    const mainMatch = html.match(/<main[^>]*>([\s\S]*?)<\/main>/i);
    if (mainMatch && mainMatch[1]) {
      const body = this.cleanHtml(mainMatch[1]);
      return { headline, body: this.normalize(body) };
    }

    const pMatches = html.match(/<p[^>]*>[\s\S]*?<\/p>/gi);
    if (pMatches && pMatches.length > 0) {
      const body = pMatches.map((p) => this.cleanHtml(p)).join('\n\n');
      return { headline, body: this.normalize(body) };
    }

    return { headline, body: undefined };
  }

  async fetchUrl(url: string): Promise<string> {
    logger.info('Fetching URL', { url });

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);

    try {
      const response = await fetch(url, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; ClickbaitDetector/1.0; +https://github.com/clickbait-detector)',
          'Accept': 'text/html,application/xhtml+xml',
        },
        redirect: 'follow',
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const contentType = response.headers.get('content-type') ?? '';
      if (!contentType.includes('text/html') && !contentType.includes('text/plain')) {
        throw new Error(`Unsupported content type: ${contentType}`);
      }

      return await response.text();
    } finally {
      clearTimeout(timeout);
    }
  }

  process(
    input: {
      headline?: string;
      body?: string;
      url?: string;
      sourceDomain?: string;
      author?: string;
      publishedDate?: string;
      category?: string;
      language?: string;
      metadata?: Record<string, unknown>;
      html?: string;
    },
  ): ProcessedArticle {
    let headline = input.headline ?? '';
    let body = input.body ?? '';

    if (input.html) {
      const extracted = this.extractArticleFromHtml(input.html);
      if (!headline && extracted.headline) {
        headline = extracted.headline;
      }
      if (!body && extracted.body) {
        body = extracted.body;
      }
    }

    headline = this.normalize(headline);
    body = this.normalize(body);

    if (headline.length > this.options.maxHeadlineLength) {
      logger.warn('Headline exceeds max length, truncating', {
        original: headline.length,
        max: this.options.maxHeadlineLength,
      });
      headline = headline.slice(0, this.options.maxHeadlineLength);
    }

    if (body.length > this.options.maxBodyLength) {
      logger.warn('Body exceeds max length, truncating', {
        original: body.length,
        max: this.options.maxBodyLength,
      });
      body = body.slice(0, this.options.maxBodyLength);
    }

    const sourceDomain = input.sourceDomain ?? (input.url ? this.extractDomain(input.url) : undefined);

    const headlineTokens = this.tokenize(headline);
    const bodyTokens = body ? this.tokenize(body) : [];

    return {
      headline,
      body,
      url: input.url,
      sourceDomain,
      author: input.author,
      publishedDate: input.publishedDate,
      category: input.category,
      language: input.language ?? 'en',
      metadata: input.metadata ?? {},
      wordCount: bodyTokens.length,
      headlineWordCount: headlineTokens.length,
      hasBody: body.length > 0,
    };
  }

  extractClaims(text: string): string[] {
    const sentences = text.split(/(?<=[.!?])\s+/).filter((s) => s.length > 20);

    const claimIndicators = [
      /\b(?:said|stated|claimed|reported|announced|declared|confirmed)\b/i,
      /\b(?:according to|based on|data shows|study found|research indicates)\b/i,
      /\b\d+%\s*(?:of|more|less|increase|decrease)\b/i,
      /\$\d+(?:\.\d+)?\s*(?:billion|million|trillion|thousand)\b/i,
      /\b(?:increase|decrease|rose|fell|grew|dropped)\s+(?:by\s+)?\d+/i,
    ];

    return sentences.filter((sentence) =>
      claimIndicators.some((indicator) => indicator.test(sentence)),
    );
  }

  calculateReadability(text: string): { fleschScore: number; avgWordsPerSentence: number } {
    const sentences = text.split(/(?<=[.!?])\s+/).filter((s) => s.length > 0);
    const words = this.tokenize(text);
    const syllables = words.reduce((count, word) => count + this.countSyllables(word), 0);

    if (sentences.length === 0 || words.length === 0) {
      return { fleschScore: 0, avgWordsPerSentence: 0 };
    }

    const avgWordsPerSentence = words.length / sentences.length;
    const avgSyllablesPerWord = syllables / words.length;
    const fleschScore = 206.835 - 1.015 * avgWordsPerSentence - 84.6 * avgSyllablesPerWord;

    return { fleschScore: Math.max(0, Math.min(100, fleschScore)), avgWordsPerSentence };
  }

  private countSyllables(word: string): number {
    word = word.toLowerCase().replace(/[^a-z]/g, '');
    if (word.length <= 3) return 1;

    const vowelGroups = word.match(/[aeiouy]+/g);
    let count = vowelGroups ? vowelGroups.length : 1;

    if (word.endsWith('e')) count--;
    if (word.endsWith('le') && word.length > 2 && !/[aeiouy]/.test(word[word.length - 3]!)) count++;

    return Math.max(1, count);
  }
}
