import { getMetrics } from './metrics.js';
import { getLogger } from './logger.js';

const logger = getLogger();

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/**
 * Token-bucket rate limiter. `capacity` tokens refill continuously at
 * `capacity` per minute. `acquire()` blocks until a token is available.
 * A capacity of 0 disables limiting (unlimited).
 */
export class RateLimiter {
  private tokens: number;
  private lastRefill: number;
  private readonly capacity: number;
  private readonly refillPerMs: number;

  constructor(requestsPerMinute: number) {
    this.capacity = Math.max(0, requestsPerMinute);
    this.tokens = this.capacity;
    this.lastRefill = Date.now();
    this.refillPerMs = this.capacity / 60000;
  }

  get isEnabled(): boolean {
    return this.capacity > 0;
  }

  private refill(): void {
    const now = Date.now();
    const elapsed = now - this.lastRefill;
    if (elapsed <= 0) return;
    this.tokens = Math.min(this.capacity, this.tokens + elapsed * this.refillPerMs);
    this.lastRefill = now;
  }

  async acquire(): Promise<void> {
    if (!this.isEnabled) return;
    for (;;) {
      this.refill();
      if (this.tokens >= 1) {
        this.tokens -= 1;
        return;
      }
      const deficit = 1 - this.tokens;
      const waitMs = Math.ceil(deficit / Math.max(this.refillPerMs, 1e-9));
      logger.debug('Rate limiter throttling LLM call', { waitMs });
      await sleep(Math.min(waitMs, 60000));
    }
  }
}

export type CircuitState = 'closed' | 'open' | 'half-open';

/**
 * Circuit breaker for the LLM client. Opens after `threshold` consecutive
 * failures, blocks calls for `resetMs`, then allows a single half-open probe.
 * A successful probe closes the circuit; a failed probe re-opens it.
 */
export class CircuitBreaker {
  private failures = 0;
  private state: CircuitState = 'closed';
  private openedAt = 0;
  private readonly threshold: number;
  private readonly resetMs: number;

  constructor(threshold: number, resetMs: number) {
    this.threshold = Math.max(0, threshold);
    this.resetMs = Math.max(0, resetMs);
  }

  get isOpen(): boolean {
    return this.state === 'open';
  }

  getState(): CircuitState {
    return this.state;
  }

  /** Returns true if a call may proceed; transitions open->half-open after reset. */
  canExecute(): boolean {
    if (this.threshold === 0) return true;
    if (this.state === 'closed') return true;
    if (this.state === 'open') {
      if (Date.now() - this.openedAt >= this.resetMs) {
        this.state = 'half-open';
        logger.warn('Circuit breaker half-open, probing next call');
        return true;
      }
      return false;
    }
    // half-open: allow exactly one probe
    return true;
  }

  recordSuccess(): void {
    if (this.state === 'half-open') {
      logger.info('Circuit breaker closed after successful probe');
    }
    this.failures = 0;
    this.state = 'closed';
    getMetrics().set('cfnd_circuit_breaker_open', 0);
  }

  recordFailure(): void {
    this.failures++;
    if (this.state === 'half-open') {
      this.trip();
      return;
    }
    if (this.threshold > 0 && this.failures >= this.threshold) {
      this.trip();
    }
  }

  private trip(): void {
    this.state = 'open';
    this.openedAt = Date.now();
    getMetrics().inc('cfnd_circuit_breaker_opens_total');
    getMetrics().set('cfnd_circuit_breaker_open', 1);
    logger.warn('Circuit breaker opened', { failures: this.failures, resetMs: this.resetMs });
  }

  reset(): void {
    this.failures = 0;
    this.state = 'closed';
    getMetrics().set('cfnd_circuit_breaker_open', 0);
  }
}
