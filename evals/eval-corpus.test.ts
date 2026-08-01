import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadConfig } from '../config/index.js';
import { AnalysisPipeline } from '../scripts/pipeline.js';
import type { ArticleInput, Classification, RiskLevel } from '../scripts/types.js';

interface CorpusEntry {
  id: string;
  label: 'clickbait' | 'legitimate' | 'fake_news';
  article: ArticleInput;
}

const corpus: CorpusEntry[] = JSON.parse(
  readFileSync(resolve('evals/fixtures/eval-corpus.json'), 'utf-8'),
) as CorpusEntry[];

const pipeline = new AnalysisPipeline(loadConfig());

function labelMatches(label: CorpusEntry['label'], classification: Classification, riskLevel: RiskLevel): boolean {
  switch (label) {
    case 'legitimate':
      return classification === 'legitimate' || classification === 'uncertain' || riskLevel === 'safe' || riskLevel === 'suspicious';
    case 'clickbait':
      return classification === 'clickbait' || classification === 'clickbait_and_fake_news' ||
        riskLevel === 'likely_clickbait' || riskLevel === 'likely_fake_news' || riskLevel === 'dangerous';
    case 'fake_news':
      return classification === 'fake_news' || classification === 'clickbait_and_fake_news' ||
        riskLevel === 'likely_fake_news' || riskLevel === 'dangerous';
    default:
      return false;
  }
}

test('eval corpus: every fixture is analysed without throwing', async () => {
  for (const entry of corpus) {
    const res = await pipeline.analyze(entry.article);
    assert.ok(typeof res.overallScore === 'number', `${entry.id} produced a score`);
  }
});

test('eval corpus: directional classification matches labels', async () => {
  let correct = 0;
  for (const entry of corpus) {
    const res = await pipeline.analyze(entry.article);
    if (labelMatches(entry.label, res.classification, res.riskLevel)) correct++;
  }
  const accuracy = correct / corpus.length;
  // Pattern-only mode is a floor; require a clear majority to pass.
  assert.ok(accuracy >= 0.6, `corpus accuracy ${accuracy} below 0.6 floor`);
});

test('eval corpus: clickbait fixtures score higher than legitimate ones on average', async () => {
  const avg = async (label: CorpusEntry['label']) => {
    const entries = corpus.filter((e) => e.label === label);
    let sum = 0;
    for (const e of entries) {
      const res = await pipeline.analyze(e.article);
      sum += res.overallScore;
    }
    return sum / entries.length;
  };
  const clickbaitAvg = await avg('clickbait');
  const legitAvg = await avg('legitimate');
  assert.ok(clickbaitAvg > legitAvg, `clickbait avg ${clickbaitAvg} not above legit avg ${legitAvg}`);
});
