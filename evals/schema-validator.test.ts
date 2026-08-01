import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SchemaValidator } from '../scripts/utils/schema-validator.js';

const v = new SchemaValidator();

test('valid article input passes', () => {
  const r = v.validateArticleInput({ headline: 'A valid headline', body: 'body text' });
  assert.equal(r.valid, true);
});

test('missing headline fails', () => {
  const r = v.validateArticleInput({ body: 'no headline' });
  assert.equal(r.valid, false);
  assert.ok(r.errors.some((e) => e.includes('headline')));
});

test('invalid url fails ajv format check', () => {
  const r = v.validateArticleInput({ headline: 'H', url: 'not-a-url' });
  assert.equal(r.valid, false);
  assert.ok(r.errors.some((e) => e.toLowerCase().includes('uri') || e.toLowerCase().includes('url')));
});

test('invalid category fails', () => {
  const r = v.validateArticleInput({ headline: 'H', category: 'not-a-category' });
  assert.equal(r.valid, false);
});

test('valid analysis result passes both manual and ajv', () => {
  const result = {
    article: { headline: 'H' },
    overallScore: 0.5,
    confidence: 0.8,
    riskLevel: 'suspicious',
    classification: 'uncertain',
    timestamp: new Date().toISOString(),
    agents: [{ name: 'a', score: 0.5, confidence: 0.5, findings: [] }],
    evidence: [],
    recommendations: [],
    analysisMode: 'pattern_only',
    processingTimeMs: 10,
  };
  const r = v.validateAnalysisResult(result);
  assert.equal(r.valid, true, r.errors.join('; '));
});

test('analysis result with bad risk level fails', () => {
  const r = v.validateAnalysisResult({
    article: { headline: 'H' },
    overallScore: 0.5,
    riskLevel: 'bogus',
    classification: 'uncertain',
    timestamp: new Date().toISOString(),
    agents: [],
  });
  assert.equal(r.valid, false);
});

test('validateWithSchema with unloaded schema returns valid', () => {
  const r = v.validateWithSchema('never-loaded', {});
  assert.equal(r.valid, true);
});

test('loadSchema compiles and is usable', () => {
  const v2 = new SchemaValidator(false);
  v2.loadSchema('article-input', 'assets/schemas/article-input.json');
  const ok = v2.validateWithSchema('article-input', { headline: 'H' });
  assert.equal(ok.valid, true);
  const bad = v2.validateWithSchema('article-input', { body: 'x' });
  assert.equal(bad.valid, false);
});
