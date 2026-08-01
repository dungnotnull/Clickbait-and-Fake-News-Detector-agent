import { getLogger } from './logger.js';

const logger = getLogger();

/**
 * Tracks cumulative LLM token consumption during a single analysis run and
 * enforces an optional budget. This keeps context-window / token spend under
 * control when many agents call the LLM in parallel.
 *
 * A budget of 0 (or unset) disables enforcement and the tracker only reports.
 */
export class TokenBudget {
  private used = 0;
  private readonly budget: number;
  private exhausted = false;

  constructor(budget: number) {
    this.budget = Math.max(0, Math.floor(budget));
  }

  /** Returns the per-run token budget. 0 means unlimited. */
  get limit(): number {
    return this.budget;
  }

  get tokensUsed(): number {
    return this.used;
  }

  get isExhausted(): boolean {
    if (this.budget === 0) return false;
    return this.exhausted || this.used >= this.budget;
  }

  get remaining(): number {
    if (this.budget === 0) return Infinity;
    return Math.max(0, this.budget - this.used);
  }

  /**
   * Record tokens consumed by an LLM call. Returns true if further LLM calls
   * are still allowed, false once the budget is exhausted.
   */
  consume(tokens: number): boolean {
    if (tokens < 0) return !this.isExhausted;
    this.used += Math.floor(tokens);

    if (this.budget > 0 && this.used >= this.budget) {
      if (!this.exhausted) {
        this.exhausted = true;
        logger.warn('LLM token budget exhausted, remaining agents will use pattern-only mode', {
          used: this.used,
          budget: this.budget,
        });
      }
      return false;
    }
    return true;
  }

  /** Lightweight estimate of tokens for a given string (~4 chars/token). */
  static estimate(text: string): number {
    if (!text) return 0;
    return Math.ceil(text.length / 4);
  }

  toJSON(): { totalTokens: number; budget: number; remaining: number; exhausted: boolean } {
    return {
      totalTokens: this.used,
      budget: this.budget,
      remaining: this.remaining,
      exhausted: this.exhausted,
    };
  }
}
