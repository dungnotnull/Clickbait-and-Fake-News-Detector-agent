import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractResearchFeatures, researchFindings } from '../scripts/utils/research-features.js';
import { loadConfig, resetConfigCache } from '../config/index.js';
import { LlmClient } from '../scripts/utils/llm-client.js';
import { TextProcessor } from '../scripts/utils/text-processor.js';
import { PatternMatcher } from '../scripts/utils/pattern-matcher.js';
import { TokenBudget } from '../scripts/utils/token-budget.js';
import { getLogger } from '../scripts/utils/logger.js';
import { createToolRegistry } from '../tools/index.js';
import type { ToolContext } from '../tools/index.js';
import type { ResearchFeatureOutput } from '../tools/definitions/research-features.js';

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

test('forward-reference pronouns are counted in the headline', () => {
  const f = extractResearchFeatures('This is what happened and they did it', '');
  assert.ok(f.forwardReferenceCount >= 3);
});

test('reader address counts you/your', () => {
  const f = extractResearchFeatures('You will love your new results', '');
  assert.ok(f.readerAddressCount >= 2);
});

test('question headline is detected', () => {
  const f = extractResearchFeatures('Is this the end of the road?', '');
  assert.equal(f.isQuestionHeadline, true);
  const f2 = extractResearchFeatures('A statement about the world', '');
  assert.equal(f2.isQuestionHeadline, false);
});

test('headline-body mismatch flagged on low overlap', () => {
  const f = extractResearchFeatures('Apple announces record quarterly earnings', 'A cat sat on a mat in a quiet room with no related words at all whatsoever.');
  assert.ok(f.headlineBodyOverlap < 0.2);
  assert.equal(f.headlineBodyMismatch, true);
});

test('high overlap does not flag mismatch', () => {
  const f = extractResearchFeatures('Council approves budget for 2024', 'The council approved the municipal budget for the 2024 fiscal year after lengthy debate.');
  assert.ok(f.headlineBodyOverlap >= 0.2, `overlap ${f.headlineBodyOverlap}`);
  assert.equal(f.headlineBodyMismatch, false);
});

test('vague quantifiers are counted', () => {
  const f = extractResearchFeatures('H', 'Some people say many people believe it. According to reports everyone agrees.');
  assert.ok(f.vagueQuantifierCount >= 3);
});

test('named-source ratio favors named sources', () => {
  const f = extractResearchFeatures('H', 'Jane Smith said the policy changed. John Doe reported the findings. According to official records the numbers rose.');
  assert.ok(f.namedSourceRatio > 0, `named ${f.namedSourceRatio}`);
});

test('low specificity flagged when claims lack markers', () => {
  const f = extractResearchFeatures('H', 'Someone said something happened somewhere today.');
  assert.ok(f.lowSpecificity || f.specificityScore <= 1);
});

test('specificity markers counted for numbers, dates, money', () => {
  const f = extractResearchFeatures('H', 'On January 15 2024 the company earned $5 million, up 12%.');
  assert.ok(f.specificityScore >= 4);
});

test('researchFindings emits clickbait and fake_news axis findings', () => {
  const f = extractResearchFeatures('This is what happened next and you will love it', 'Unrelated body with no overlap. Some people say many people believe it.');
  const findings = researchFindings(f, true);
  const axes = new Set(findings.map((x) => x.axis));
  assert.ok(axes.has('clickbait'));
  assert.ok(axes.has('fake_news'));
  assert.ok(findings.every((x) => typeof x.delta === 'number'));
});

test('analyze.research_features tool returns features and findings', () => {
  const reg = createToolRegistry();
  const res = reg.executeSync<ResearchFeatureOutput>('analyze.research_features', { headline: 'This is what happened next?', body: 'Some people say many people believe it.' }, makeCtx());
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.ok(res.data.features.forwardReferenceCount >= 1);
    assert.ok(res.data.findings.length >= 1);
  }
});

test('named-source support reduces fake-news risk (negative delta)', () => {
  const f = extractResearchFeatures('H', 'Jane Smith reported the findings. John Doe stated the data. Mary Jones announced the results.');
  const findings = researchFindings(f, true);
  const support = findings.find((x) => x.category === 'named_source_support');
  assert.ok(support, 'expected named_source_support finding');
  assert.ok(support!.delta < 0, 'named-source support should reduce risk');
});
