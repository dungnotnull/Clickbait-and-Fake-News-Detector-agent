import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig, resetConfigCache } from '../config/index.js';
import { LlmClient } from '../scripts/utils/llm-client.js';
import { TextProcessor } from '../scripts/utils/text-processor.js';
import { PatternMatcher, type PatternMatchResult } from '../scripts/utils/pattern-matcher.js';
import { TokenBudget } from '../scripts/utils/token-budget.js';
import { getLogger } from '../scripts/utils/logger.js';
import { createToolRegistry } from '../tools/index.js';
import type { ToolContext } from '../tools/index.js';
import type { DetailedSourceLookup } from '../scripts/utils/source-registry.js';
import type { SentimentLexiconOutput } from '../tools/definitions/sentiment-lexicon.js';
import type { TextStatOutput } from '../tools/definitions/text-stat.js';
import type { ReadabilityOutput } from '../tools/definitions/readability.js';

function makeCtx(): ToolContext {
  resetConfigCache();
  const config = loadConfig();
  return {
    config,
    textProcessor: new TextProcessor(),
    patternMatcher: new PatternMatcher(),
    llmClient: new LlmClient(config.llm),
    tokenBudget: new TokenBudget(0),
    logger: getLogger('error', 'json'),
  };
}

test('registry registers all default tools', () => {
  const reg = createToolRegistry();
  const names = reg.list().map((t) => t.name);
  for (const expected of [
    'fetch.url', 'extract.claims', 'credibility.lookup',
    'scan.patterns', 'analyze.readability', 'analyze.sentiment_lexicon', 'analyze.text_stats',
  ]) {
    assert.ok(names.includes(expected), `missing tool ${expected}`);
  }
});

test('duplicate registration throws', () => {
  const reg = createToolRegistry();
  assert.throws(() => reg.register(reg.get('credibility.lookup')), /already registered/);
});

test('unknown tool execution returns error result', async () => {
  const reg = createToolRegistry();
  await assert.rejects(() => reg.execute('does.not.exist', {}, makeCtx()), /Unknown tool/);
});

test('credibility.lookup resolves known domain', () => {
  const reg = createToolRegistry();
  const res = reg.executeSync<DetailedSourceLookup>('credibility.lookup', { domain: 'reuters.com' }, makeCtx());
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.data.tier, 1);
    assert.ok(res.data.baseScore < 0.2);
  }
});

test('scan.patterns validates required fields', () => {
  const reg = createToolRegistry();
  const res = reg.executeSync('scan.patterns', { text: 'x' }, makeCtx());
  assert.equal(res.ok, false);
});

test('scan.patterns returns matches for clickbait', () => {
  const reg = createToolRegistry();
  const res = reg.executeSync<PatternMatchResult>('scan.patterns', { text: "You won't believe this!", kind: 'clickbait' }, makeCtx());
  assert.equal(res.ok, true);
  if (res.ok) assert.ok(res.data.matches.length >= 1);
});

test('extract.claims returns claim strings', () => {
  const reg = createToolRegistry();
  const res = reg.executeSync<string[]>('extract.claims', { text: 'The CEO said profits rose by 20% this quarter.' }, makeCtx());
  assert.equal(res.ok, true);
  if (res.ok) assert.ok(res.data.length >= 1);
});

test('analyze.sentiment_lexicon counts emotional words', () => {
  const reg = createToolRegistry();
  const res = reg.executeSync<SentimentLexiconOutput>('analyze.sentiment_lexicon', { text: 'This is disgusting, appalling, terrifying, and an absolute scandal!' }, makeCtx());
  assert.equal(res.ok, true);
  if (res.ok) assert.ok(res.data.emotionCount >= 3);
});

test('analyze.text_stats reports all-caps', () => {
  const reg = createToolRegistry();
  const res = reg.executeSync<TextStatOutput>('analyze.text_stats', { text: 'THIS IS ALL CAPS HEADLINE' }, makeCtx());
  assert.equal(res.ok, true);
  if (res.ok) assert.equal(res.data.allCaps, true);
});

test('analyze.readability returns bounded score', () => {
  const reg = createToolRegistry();
  const res = reg.executeSync<ReadabilityOutput>('analyze.readability', { text: 'The dog ran fast.' }, makeCtx());
  assert.equal(res.ok, true);
  if (res.ok) assert.ok(res.data.fleschScore >= 0 && res.data.fleschScore <= 100);
});
