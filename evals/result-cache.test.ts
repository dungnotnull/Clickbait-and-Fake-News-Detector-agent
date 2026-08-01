import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ResultCache } from '../scripts/utils/result-cache.js';
import { loadConfig, resetConfigCache } from '../config/index.js';
import { AnalysisPipeline } from '../scripts/pipeline.js';

test('disabled cache never stores or returns', () => {
  const c = new ResultCache<{ x: number }>(false, 1000);
  c.set('k', { x: 1 });
  assert.equal(c.get('k'), undefined);
  assert.equal(c.size, 0);
  assert.equal(c.isEnabled, false);
});

test('enabled cache stores and returns within TTL', () => {
  const c = new ResultCache<{ x: number }>(true, 10000);
  c.set('k', { x: 42 });
  assert.deepEqual(c.get('k'), { x: 42 });
  assert.equal(c.stats().hits, 1);
  assert.equal(c.stats().misses, 0);
});

test('expired entries are not returned and pruned', async () => {
  const c = new ResultCache<{ x: number }>(true, 10);
  c.set('k', { x: 1 });
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(c.get('k'), undefined);
  assert.ok(c.prune() >= 0);
});

test('contentKey is stable for identical inputs and varies for different', () => {
  const k1 = ResultCache.contentKey({ headline: 'A', body: 'b' });
  const k2 = ResultCache.contentKey({ headline: 'A', body: 'b' });
  const k3 = ResultCache.contentKey({ headline: 'A', body: 'c' });
  assert.equal(k1, k2);
  assert.notEqual(k1, k3);
});

test('pipeline serves a cached result on the second identical call', async () => {
  resetConfigCache();
  const config = loadConfig();
  config.features.caching = true;
  config.features.cacheTtlMs = 60000;
  const pipeline = new AnalysisPipeline(config);
  const article = { headline: 'Council approves municipal budget for fiscal year 2024', body: 'The council voted to approve the budget.' };
  const first = await pipeline.analyze(article);
  assert.equal(first.fromCache, false);
  const second = await pipeline.analyze(article);
  assert.equal(second.fromCache, true);
});

test('pipeline does not cache when caching is disabled', async () => {
  resetConfigCache();
  const config = loadConfig();
  config.features.caching = false;
  const pipeline = new AnalysisPipeline(config);
  const article = { headline: 'A calm headline about local events today' };
  const first = await pipeline.analyze(article);
  assert.equal(first.fromCache, false);
  const second = await pipeline.analyze(article);
  assert.equal(second.fromCache, false);
});
