import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TokenBudget } from '../scripts/utils/token-budget.js';

test('unlimited budget (0) never exhausts', () => {
  const b = new TokenBudget(0);
  assert.equal(b.isExhausted, false);
  assert.equal(b.remaining, Infinity);
  for (let i = 0; i < 100; i++) b.consume(50);
  assert.equal(b.isExhausted, false);
});

test('tracks cumulative token usage', () => {
  const b = new TokenBudget(1000);
  b.consume(100);
  b.consume(200);
  assert.equal(b.tokensUsed, 300);
  assert.equal(b.isExhausted, false);
});

test('exhausts when budget reached', () => {
  const b = new TokenBudget(100);
  const stillOk = b.consume(100);
  assert.equal(stillOk, false);
  assert.equal(b.isExhausted, true);
  assert.equal(b.remaining, 0);
});

test('estimate approximates tokens (~4 chars/token)', () => {
  assert.equal(TokenBudget.estimate(''), 0);
  assert.equal(TokenBudget.estimate('abcd'), 1);
  assert.ok(TokenBudget.estimate('a'.repeat(40)) === 10);
});

test('toJSON reports totalTokens and exhausted', () => {
  const b = new TokenBudget(50);
  b.consume(60);
  const j = b.toJSON();
  assert.equal(j.totalTokens, 60);
  assert.equal(j.exhausted, true);
  assert.equal(j.budget, 50);
});
