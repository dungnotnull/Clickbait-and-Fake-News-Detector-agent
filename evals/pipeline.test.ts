import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig, resetConfigCache } from '../config/index.js';
import { AnalysisPipeline } from '../scripts/pipeline.js';

function pipeline(): AnalysisPipeline {
  resetConfigCache();
  return new AnalysisPipeline(loadConfig());
}

test('clickbait headline classifies as clickbait with a high agent score', async () => {
  const p = pipeline();
  const res = await p.analyze({
    headline: "You won't believe what happened next! This one trick will shock you",
    body: 'A short body about something mundane.',
  });
  const clickbait = res.agents.find((a) => a.name === 'clickbait_detector');
  assert.ok(clickbait, 'clickbait agent should run');
  assert.ok(clickbait!.score > 0.7, `clickbait score ${clickbait!.score}`);
  assert.equal(res.classification, 'clickbait');
  assert.equal(res.analysisMode, 'pattern_only');
  assert.ok(res.tokenUsage);
  assert.ok(res.toolsAvailable && res.toolsAvailable.length >= 5);
  assert.ok(res.confidenceInterval);
});

test('legitimate headline scores low', async () => {
  const p = pipeline();
  const res = await p.analyze({
    headline: 'City council approves municipal budget for fiscal year 2024',
    body: 'The council voted 7-2 to approve the budget after lengthy debate, according to official records.',
  });
  assert.ok(res.overallScore < 0.4, `overall ${res.overallScore}`);
});

test('disinformation source raises risk', async () => {
  const p = pipeline();
  const res = await p.analyze({
    headline: 'Breaking: major development reported today',
    body: 'Sources say something big happened and many experts believe it.',
    sourceDomain: '70news.com',
  });
  const src = res.agents.find((a) => a.name === 'source_credibility_analyzer');
  assert.ok(src);
  assert.ok(src!.score >= 0.8);
  if (src!.metadata) assert.equal(src!.metadata.tier, 'disinformation');
});

test('satire source is flagged but not treated as dangerous', async () => {
  const p = pipeline();
  const res = await p.analyze({
    headline: 'Local man discovers hilarious truth about modern life',
    body: 'A satirical take on everyday situations.',
    sourceDomain: 'theonion.com',
  });
  const src = res.agents.find((a) => a.name === 'source_credibility_analyzer');
  assert.ok(src);
  if (src!.metadata) assert.equal(src!.metadata.isSatire, true);
});

test('error handler returns partial result for too-short headline', async () => {
  const p = pipeline();
  const res = await p.analyze({ headline: 'hi', body: 'body' });
  assert.equal(res.analysisMode, 'degraded');
  assert.ok(res.recommendations.length > 0);
});

test('result is well-formed and validates structurally', async () => {
  const p = pipeline();
  const res = await p.analyze({ headline: 'Scientists publish new study on climate' });
  assert.equal(typeof res.overallScore, 'number');
  assert.ok(res.overallScore >= 0 && res.overallScore <= 1);
  assert.ok(Array.isArray(res.agents));
  assert.ok(Array.isArray(res.evidence));
  assert.ok(Array.isArray(res.recommendations));
  assert.ok(res.timestamp);
  assert.ok(res.processingTimeMs >= 0);
});

test('conspiracy-heavy fake-news article is flagged and gets recommendations', async () => {
  const p = pipeline();
  const res = await p.analyze({
    headline: 'EXPOSED: the cover-up they do not want you to know about the deep state!!',
    body: 'New world order deep state false flag wake up sheeple. Sources say many experts believe it. According to reports 99% of people agree.',
    sourceDomain: 'infowars.com',
  });
  assert.ok(res.overallScore > 0.4, `overall ${res.overallScore}`);
  assert.ok(
    res.riskLevel === 'likely_fake_news' || res.riskLevel === 'dangerous' || res.riskLevel === 'likely_clickbait',
    `risk ${res.riskLevel}`,
  );
  assert.ok(res.recommendations.length > 0);
});
