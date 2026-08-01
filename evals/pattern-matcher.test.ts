import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PatternMatcher, CLICKBAIT_PATTERNS, FAKE_NEWS_PATTERNS } from '../scripts/utils/pattern-matcher.js';

const matcher = new PatternMatcher();

test('detects curiosity gap clickbait', () => {
  const result = matcher.matchClickbait("You won't believe what happened next!");
  assert.ok(result.totalScore > 0);
  assert.ok(result.categories.includes('curiosity_gap'));
  assert.ok(result.matches.length >= 2);
});

test('detects numbered list hooks', () => {
  const result = matcher.matchClickbait('10 things you need to know about crypto');
  assert.ok(result.categories.some((c) => c === 'numbered_list'));
});

test('returns zero score for clean headline', () => {
  const result = matcher.matchClickbait('City council approves new budget for 2024');
  assert.equal(result.matches.length, 0);
  assert.equal(result.totalScore, 0);
});

test('detects fake news sensational language', () => {
  const result = matcher.matchFakeNews('EXPOSED: the cover-up they don\'t want you to know');
  assert.ok(result.categories.includes('sensational_language'));
  assert.ok(result.totalScore > 0);
});

test('detects conspiracy indicators', () => {
  const result = matcher.matchFakeNews('The deep state is using mind control via the new world order');
  assert.ok(result.categories.includes('conspiracy'));
});

test('detects vague source attribution', () => {
  const result = matcher.matchFakeNews('Sources say many experts believe the rumor has it');
  assert.ok(result.categories.includes('source_attribution'));
});

test('detectAllCaps flags all-caps headlines', () => {
  assert.equal(matcher.detectAllCaps('THIS IS AN AMAZING HEADLINE ABOUT NEWS'), true);
  assert.equal(matcher.detectAllCaps('A normal headline about daily events'), false);
});

test('detectExcessivePunctuation flags !!! and ???', () => {
  assert.equal(matcher.detectExcessivePunctuation('Wait what???!!!'), true);
  assert.equal(matcher.detectExcessivePunctuation('A calm sentence.'), false);
});

test('pattern databases are non-empty', () => {
  assert.ok(CLICKBAIT_PATTERNS.length > 20);
  assert.ok(FAKE_NEWS_PATTERNS.length > 15);
});

test('confidence increases with match count', () => {
  const one = matcher.matchClickbait('shocking');
  const many = matcher.matchClickbait("You won't believe what happened next! This is shocking!");
  assert.ok(many.confidence >= one.confidence);
});
