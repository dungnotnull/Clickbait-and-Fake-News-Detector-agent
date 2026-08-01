import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig, resetConfigCache } from '../config/index.js';
import { LlmClient } from '../scripts/utils/llm-client.js';
import { TextProcessor } from '../scripts/utils/text-processor.js';
import { PatternMatcher } from '../scripts/utils/pattern-matcher.js';
import { TokenBudget } from '../scripts/utils/token-budget.js';
import { getLogger } from '../scripts/utils/logger.js';
import { createToolRegistry } from '../tools/index.js';
import type { ToolContext } from '../tools/index.js';
import { EmbeddingsClient, cosineSimilarity } from '../scripts/utils/embeddings.js';
import { FileBackend, MemoryBackend, ResultCache } from '../scripts/utils/result-cache.js';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';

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

test('embeddings client unavailable without key/model', () => {
  const c = new EmbeddingsClient({ apiKey: '', model: '', dimensions: 0, timeoutMs: 1000 });
  assert.equal(c.isAvailable(), false);
});

test('cosineSimilarity is 1 for identical, 0 for orthogonal', () => {
  assert.equal(Math.round(cosineSimilarity([1, 0, 0], [1, 0, 0]) * 1000) / 1000, 1);
  assert.equal(cosineSimilarity([1, 0], [0, 1]), 0);
});

test('detect.language tool returns a supported language', () => {
  const reg = createToolRegistry();
  const res = reg.executeSync<{ language: string; supported: string[] }>('detect.language', { text: 'The president of the United States announced policy.' }, makeCtx());
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.data.language, 'en');
    assert.ok(res.data.supported.includes('en'));
  }
});

test('semantic alignment falls back to lexical overlap when embeddings disabled', async () => {
  const reg = createToolRegistry();
  const res = await reg.execute<{ available: boolean; fallback: string; aligned: boolean; alignmentScore: number }>(
    'analyze.semantic_alignment',
    { headline: 'Council approves budget for 2024', body: 'The council approved the municipal budget for the 2024 fiscal year.' },
    makeCtx(),
  );
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.data.available, false);
    assert.equal(res.data.fallback, 'lexical_overlap');
    assert.ok(res.data.alignmentScore > 0);
  }
});

test('semantic alignment flags low overlap as misaligned', async () => {
  const reg = createToolRegistry();
  const res = await reg.execute<{ aligned: boolean; alignmentScore: number }>(
    'analyze.semantic_alignment',
    { headline: 'Apple announces record quarterly earnings', body: 'A cat sat on a mat in a quiet room with no related words at all.' },
    makeCtx(),
  );
  assert.equal(res.ok, true);
  if (res.ok) assert.equal(res.data.aligned, false);
});

test('LLM client exposes circuit state and rate-limiter flag', () => {
  resetConfigCache();
  const config = loadConfig();
  const client = new LlmClient(config.llm);
  assert.equal(client.getCircuitState(), 'closed');
  // provider none => unavailable; rate limiter enabled flag reflects config (0 => disabled)
  assert.equal(client.getRateLimiterEnabled(), false);
});

test('memory backend stores and retrieves entries', () => {
  const b = new MemoryBackend<{ x: number }>();
  b.set('k', { value: { x: 1 }, expiresAt: Date.now() + 1000 });
  assert.deepEqual(b.get('k')?.value, { x: 1 });
  assert.equal(b.size(), 1);
  b.delete('k');
  assert.equal(b.get('k'), undefined);
});

test('file backend persists entries across instances', () => {
  const dir = resolve('.test-cache-dir');
  if (existsSync(dir)) rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  try {
    const b1 = new FileBackend<{ x: number }>(dir);
    b1.set('k', { value: { x: 42 }, expiresAt: Date.now() + 100000 });
    const b2 = new FileBackend<{ x: number }>(dir);
    assert.deepEqual(b2.get('k')?.value, { x: 42 });
    assert.ok(b2.size() >= 1);
    b2.clear();
    assert.equal(b2.size(), 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('ResultCache.fromConfig builds memory cache by default', () => {
  resetConfigCache();
  const config = loadConfig();
  const cache = ResultCache.fromConfig<{ x: number }>(config.features);
  assert.ok(cache.getBackend() instanceof MemoryBackend);
});

test('ResultCache.fromConfig builds file cache when configured', () => {
  const dir = resolve('.test-cache-dir2');
  if (existsSync(dir)) rmSync(dir, { recursive: true, force: true });
  const cache = ResultCache.fromConfig<{ x: number }>({ caching: true, cacheTtlMs: 1000, cacheBackend: 'file', cacheDir: dir });
  assert.ok(cache.getBackend() instanceof FileBackend);
  cache.set('k', { x: 1 });
  assert.deepEqual(cache.get('k'), { x: 1 });
  rmSync(dir, { recursive: true, force: true });
});
