import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ScoringEngine } from '../scripts/utils/scoring-engine.js';
import type { ScoringConfig } from '../config/index.js';

const config: ScoringConfig = {
  weights: { clickbait: 0.3, fakeNews: 0.35, sourceCredibility: 0.15, sentiment: 0.1, factCheck: 0.1 },
  thresholds: { safe: 0.2, suspicious: 0.4, likelyClickbait: 0.6, likelyFakeNews: 0.75 },
  confidenceInterval: 0.05,
};
const engine = new ScoringEngine(config);

test('empty agent list yields uncertain safe result', () => {
  const r = engine.combine([]);
  assert.equal(r.classification, 'uncertain');
  assert.equal(r.riskLevel, 'safe');
  assert.equal(r.overallScore, 0);
});

test('high clickbait, low fake news classifies as clickbait', () => {
  const r = engine.combine([
    { name: 'clickbait_detector', score: 0.9, confidence: 0.9, weight: 0.3 },
    { name: 'fake_news_detector', score: 0.1, confidence: 0.9, weight: 0.35 },
  ]);
  assert.equal(r.classification, 'clickbait');
});

test('high fake news classifies as fake_news', () => {
  const r = engine.combine([
    { name: 'clickbait_detector', score: 0.1, confidence: 0.9, weight: 0.3 },
    { name: 'fake_news_detector', score: 0.8, confidence: 0.9, weight: 0.35 },
  ]);
  assert.equal(r.classification, 'fake_news');
});

test('both high classifies as clickbait_and_fake_news', () => {
  const r = engine.combine([
    { name: 'clickbait_detector', score: 0.9, confidence: 0.9, weight: 0.3 },
    { name: 'fake_news_detector', score: 0.8, confidence: 0.9, weight: 0.35 },
  ]);
  assert.equal(r.classification, 'clickbait_and_fake_news');
});

test('low confidence yields uncertain classification', () => {
  const r = engine.combine([
    { name: 'clickbait_detector', score: 0.9, confidence: 0.1, weight: 0.3 },
  ]);
  assert.equal(r.classification, 'uncertain');
});

test('risk levels follow thresholds', () => {
  const r = engine.combine([
    { name: 'clickbait_detector', score: 0.85, confidence: 0.95, weight: 1 },
  ]);
  assert.equal(r.riskLevel, 'dangerous');
  assert.ok(r.overallScore >= config.thresholds.likelyFakeNews);
});

test('confidence interval brackets the score', () => {
  const r = engine.combine([
    { name: 'clickbait_detector', score: 0.5, confidence: 0.9, weight: 1 },
  ]);
  assert.ok(r.confidenceInterval.lower <= r.overallScore);
  assert.ok(r.confidenceInterval.upper >= r.overallScore);
});

test('calculateAgentWeight maps known agents', () => {
  assert.equal(engine.calculateAgentWeight('clickbait_detector'), 0.3);
  assert.equal(engine.calculateAgentWeight('fake_news_detector'), 0.35);
  assert.equal(engine.calculateAgentWeight('unknown_agent'), 0.1);
});

test('generateRecommendations produces non-empty output for each classification', () => {
  const scores = [{ name: 'clickbait_detector', score: 0.8, confidence: 0.9, weight: 0.3 }];
  for (const c of ['legitimate', 'clickbait', 'fake_news', 'clickbait_and_fake_news', 'uncertain'] as const) {
    const recs = engine.generateRecommendations(c, 'suspicious', scores, 0.5);
    assert.ok(recs.length > 0, `${c} produced no recommendations`);
  }
});
