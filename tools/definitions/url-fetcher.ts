import type { ToolDefinition } from '../types.js';
import { ok, err } from '../registry.js';

export interface UrlFetcherParams {
  url: string;
}

export interface UrlFetcherOutput {
  url: string;
  rawText: string;
  headline?: string;
  body?: string;
  sourceDomain?: string;
}

export const urlFetcherTool: ToolDefinition<UrlFetcherParams, UrlFetcherOutput> = {
  name: 'fetch.url',
  description:
    'Fetches a URL and extracts the article headline and body text from the returned HTML. Used to resolve --url input into structured article content.',
  parameters: {
    type: 'object',
    required: ['url'],
    properties: {
      url: {
        type: 'string',
        description: 'The article URL to fetch (http/https).',
        minLength: 1,
      },
    },
    additionalProperties: false,
  },
  handler: async (params, ctx) => {
    const { url } = params;
    ctx.logger.info('fetch.url tool executing', { url });
    try {
      const html = await ctx.textProcessor.fetchUrl(url);
      const extracted = ctx.textProcessor.extractArticleFromHtml(html);
      const sourceDomain = ctx.textProcessor.extractDomain(url);
      return ok<UrlFetcherOutput>({
        url,
        rawText: html,
        headline: extracted.headline,
        body: extracted.body,
        sourceDomain,
      });
    } catch (error) {
      return err(`Failed to fetch/extract URL "${url}": ${(error as Error).message}`);
    }
  },
};
