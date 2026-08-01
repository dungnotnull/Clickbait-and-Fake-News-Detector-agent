import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig, resetConfigCache } from '../config/index.js';
import { resolve } from 'node:path';

test('loads default configuration with all required sections', () => {
  resetConfigCache();
  const config = loadConfig();
  assert.equal(config.llm.provider, 'none');
  assert.equal(config.llm.maxTokensPerRun, 0);
  assert.ok(config.analysis.enableClickbaitDetection);
  assert.ok(config.scoring.weights);
  assert.ok(config.hooks.enablePreAnalysis);
  assert.ok(config.features.urlFetching);
});

test('scoring weights sum to 1.0 in the default config', () => {
  resetConfigCache();
  const config = loadConfig();
  const sum = Object.values(config.scoring.weights).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sum - 1.0) < 0.01, `weights sum ${sum} should be ~1.0`);
});

test('thresholds are strictly ascending', () => {
  resetConfigCache();
  const t = loadConfig().scoring.thresholds;
  assert.ok(t.safe < t.suspicious);
  assert.ok(t.suspicious < t.likelyClickbait);
  assert.ok(t.likelyClickbait < t.likelyFakeNews);
});

test('environment variables override defaults', () => {
  resetConfigCache();
  process.env.CFND_LLM_PROVIDER = 'openai';
  process.env.CFND_LLM_API_KEY = 'sk-test';
  process.env.CFND_LLM_MAX_TOKENS_PER_RUN = '12345';
  try {
    const config = loadConfig();
    assert.equal(config.llm.provider, 'openai');
    assert.equal(config.llm.apiKey, 'sk-test');
    assert.equal(config.llm.maxTokensPerRun, 12345);
  } finally {
    delete process.env.CFND_LLM_PROVIDER;
    delete process.env.CFND_LLM_API_KEY;
    delete process.env.CFND_LLM_MAX_TOKENS_PER_RUN;
    resetConfigCache();
  }
});

test('throws on invalid LLM provider', () => {
  resetConfigCache();
  assert.throws(
    () => loadConfig(resolve('evals/fixtures/invalid-provider.json')),
    /Invalid LLM provider/,
  );
});

test('throws on weights not summing to 1.0', () => {
  resetConfigCache();
  assert.throws(
    () => loadConfig(resolve('evals/fixtures/bad-weights.json')),
    /Scoring weights must sum to 1.0/,
  );
});
