import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RateLimiter, CircuitBreaker } from '../scripts/utils/rate-limiter.js';

test('rate limiter disabled when capacity is 0', async () => {
  const rl = new RateLimiter(0);
  assert.equal(rl.isEnabled, false);
  await rl.acquire(); // returns immediately
});

test('rate limiter allows first acquire within capacity', async () => {
  const rl = new RateLimiter(60); // 1/sec
  assert.equal(rl.isEnabled, true);
  await rl.acquire();
});

test('circuit breaker disabled when threshold is 0', () => {
  const cb = new CircuitBreaker(0, 1000);
  assert.equal(cb.canExecute(), true);
  cb.recordFailure();
  assert.equal(cb.canExecute(), true);
});

test('circuit breaker opens after threshold consecutive failures', () => {
  const cb = new CircuitBreaker(2, 1000);
  assert.equal(cb.canExecute(), true);
  cb.recordFailure();
  assert.equal(cb.canExecute(), true);
  cb.recordFailure();
  assert.equal(cb.isOpen, true);
  assert.equal(cb.canExecute(), false);
});

test('circuit breaker half-opens after reset window and closes on success', async () => {
  const cb = new CircuitBreaker(1, 20);
  cb.recordFailure();
  assert.equal(cb.isOpen, true);
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(cb.canExecute(), true); // half-open probe allowed
  cb.recordSuccess();
  assert.equal(cb.isOpen, false);
  assert.equal(cb.getState(), 'closed');
});

test('half-open probe failure re-opens the breaker', async () => {
  const cb = new CircuitBreaker(1, 20);
  cb.recordFailure();
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(cb.canExecute(), true);
  cb.recordFailure();
  assert.equal(cb.isOpen, true);
});

test('success resets failure count', () => {
  const cb = new CircuitBreaker(3, 1000);
  cb.recordFailure();
  cb.recordFailure();
  cb.recordSuccess();
  cb.recordFailure();
  cb.recordFailure();
  assert.equal(cb.isOpen, false); // only 2 after reset, threshold 3
});
