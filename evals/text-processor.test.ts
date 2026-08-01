import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TextProcessor } from '../scripts/utils/text-processor.js';

const tp = new TextProcessor({ maxBodyLength: 1000, minHeadlineLength: 1, maxHeadlineLength: 100 });

test('extracts domain from URL stripping www', () => {
  assert.equal(tp.extractDomain('https://www.example.com/path'), 'example.com');
  assert.equal(tp.extractDomain('http://sub.example.co.uk'), 'sub.example.co.uk');
  assert.equal(tp.extractDomain('not a url'), undefined);
});

test('normalize collapses whitespace and smart quotes', () => {
  assert.equal(tp.normalize('hello   “world”'), 'hello "world"');
  assert.equal(tp.normalize('a — b'), 'a - b');
});

test('cleanHtml strips scripts and tags', () => {
  const html = '<script>bad()</script><h1>Title</h1><p>Body &amp; more</p>';
  const text = tp.cleanHtml(html);
  assert.ok(!text.includes('script'));
  assert.ok(!text.includes('<'));
  assert.ok(text.includes('Title'));
  assert.ok(text.includes('Body & more'));
});

test('extractHeadlineFromHtml prefers h1 then title then og:title', () => {
  assert.equal(tp.extractHeadlineFromHtml('<h1>Head One</h1><title>Title</title>'), 'Head One');
  assert.equal(tp.extractHeadlineFromHtml('<title>Site | Page</title>'), 'Site');
  assert.equal(tp.extractHeadlineFromHtml('<meta property="og:title" content="OG Title">'), 'OG Title');
});

test('extractArticleFromHtml pulls article body from <article>', () => {
  const html = '<article><h1>H</h1><p>Paragraph one.</p><p>Paragraph two.</p></article>';
  const { headline, body } = tp.extractArticleFromHtml(html);
  assert.equal(headline, 'H');
  assert.ok(body?.includes('Paragraph one.'));
});

test('extractClaims finds attribution and statistics', () => {
  const text = 'The mayor said the budget increased by 10% this year. Approximately 50% of voters agree with the proposal. A random sentence without claims.';
  const claims = tp.extractClaims(text);
  assert.ok(claims.length >= 2);
});

test('calculateReadability returns bounded Flesch score', () => {
  const r = tp.calculateReadability('The cat sat on the mat. It was a sunny day.');
  assert.ok(r.fleschScore >= 0 && r.fleschScore <= 100);
  assert.ok(r.avgWordsPerSentence > 0);
});

test('process truncates oversized headline and body', () => {
  const processed = tp.process({
    headline: 'A'.repeat(200),
    body: 'B'.repeat(2000),
  });
  assert.ok(processed.headline.length <= 100);
  assert.ok(processed.body.length <= 1000);
  assert.ok(processed.hasBody);
});

test('tokenize lowercases and strips punctuation', () => {
  assert.deepEqual(tp.tokenize("Hello, WORLD!"), ['hello', 'world']);
});
