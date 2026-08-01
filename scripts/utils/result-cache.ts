import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { getLogger } from './logger.js';
import { getMetrics } from './metrics.js';

const logger = getLogger();

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

/** Storage backend for the result cache. */
export interface CacheBackend<T> {
  get(key: string): CacheEntry<T> | undefined;
  set(key: string, entry: CacheEntry<T>): void;
  delete(key: string): void;
  size(): number;
  clear(): void;
  prune(now: number): number;
}

/** In-memory Map backend. */
export class MemoryBackend<T> implements CacheBackend<T> {
  private readonly store = new Map<string, CacheEntry<T>>();
  get(key: string): CacheEntry<T> | undefined { return this.store.get(key); }
  set(key: string, entry: CacheEntry<T>): void { this.store.set(key, entry); }
  delete(key: string): void { this.store.delete(key); }
  size(): number { return this.store.size; }
  clear(): void { this.store.clear(); }
  prune(now: number): number {
    let removed = 0;
    for (const [k, v] of this.store) {
      if (now > v.expiresAt) { this.store.delete(k); removed++; }
    }
    return removed;
  }
}

/** Filesystem backend: one JSON file per cache key (cross-process shared). */
export class FileBackend<T> implements CacheBackend<T> {
  private readonly dir: string;
  constructor(dir: string) {
    this.dir = resolve(dir);
    if (!existsSync(this.dir)) mkdirSync(this.dir, { recursive: true });
  }
  private path(key: string): string { return join(this.dir, `${key}.json`); }
  get(key: string): CacheEntry<T> | undefined {
    const p = this.path(key);
    if (!existsSync(p)) return undefined;
    try {
      return JSON.parse(readFileSync(p, 'utf-8')) as CacheEntry<T>;
    } catch {
      return undefined;
    }
  }
  set(key: string, entry: CacheEntry<T>): void {
    writeFileSync(this.path(key), JSON.stringify(entry), 'utf-8');
  }
  delete(key: string): void {
    const p = this.path(key);
    if (existsSync(p)) unlinkSync(p);
  }
  size(): number {
    if (!existsSync(this.dir)) return 0;
    return readdirSync(this.dir).filter((f) => f.endsWith('.json')).length;
  }
  clear(): void {
    if (!existsSync(this.dir)) return;
    for (const f of readdirSync(this.dir)) if (f.endsWith('.json')) unlinkSync(join(this.dir, f));
  }
  prune(now: number): number {
    if (!existsSync(this.dir)) return 0;
    let removed = 0;
    for (const f of readdirSync(this.dir)) {
      if (!f.endsWith('.json')) continue;
      const p = join(this.dir, f);
      try {
        const entry = JSON.parse(readFileSync(p, 'utf-8')) as CacheEntry<T>;
        if (now > entry.expiresAt) { unlinkSync(p); removed++; }
      } catch {
        unlinkSync(p); removed++;
      }
    }
    return removed;
  }
}

/**
 * TTL-bounded result cache keyed by a content hash of the article input.
 * Supports an in-memory or filesystem backend (`features.cacheBackend`),
 * so batch ingestion can share results across processes.
 */
export class ResultCache<T> {
  private readonly backend: CacheBackend<T>;
  private readonly enabled: boolean;
  private readonly ttlMs: number;
  private hits = 0;
  private misses = 0;

  constructor(enabled: boolean, ttlMs: number, backend?: CacheBackend<T>) {
    this.enabled = enabled;
    this.ttlMs = Math.max(0, Math.floor(ttlMs));
    this.backend = backend ?? new MemoryBackend<T>();
  }

  get isEnabled(): boolean {
    return this.enabled;
  }

  getBackend(): CacheBackend<T> {
    return this.backend;
  }

  static contentKey(input: { headline?: string; body?: string; url?: string; sourceDomain?: string; author?: string }): string {
    const parts = [
      (input.headline ?? '').trim().toLowerCase(),
      (input.body ?? '').trim().toLowerCase(),
      (input.url ?? '').trim().toLowerCase(),
      (input.sourceDomain ?? '').trim().toLowerCase(),
      (input.author ?? '').trim().toLowerCase(),
    ];
    return createHash('sha256').update(parts.join('\u0001')).digest('hex');
  }

  /** Build the configured cache (memory or file) from AppConfig features. */
  static fromConfig<T>(features: { caching: boolean; cacheTtlMs: number; cacheBackend: 'memory' | 'file'; cacheDir: string }): ResultCache<T> {
    const backend = features.cacheBackend === 'file'
      ? new FileBackend<T>(features.cacheDir)
      : new MemoryBackend<T>();
    return new ResultCache<T>(features.caching, features.cacheTtlMs, backend);
  }

  get(key: string): T | undefined {
    if (!this.enabled) return undefined;
    const entry = this.backend.get(key);
    if (!entry) {
      this.misses++;
      getMetrics().inc('cfnd_cache_misses_total');
      return undefined;
    }
    if (Date.now() > entry.expiresAt) {
      this.backend.delete(key);
      this.misses++;
      getMetrics().inc('cfnd_cache_misses_total');
      getMetrics().set('cfnd_cache_size', this.backend.size());
      return undefined;
    }
    this.hits++;
    getMetrics().inc('cfnd_cache_hits_total');
    logger.debug('result cache hit', { key: key.slice(0, 12) });
    return entry.value;
  }

  set(key: string, value: T): void {
    if (!this.enabled) return;
    this.backend.set(key, { value, expiresAt: Date.now() + this.ttlMs });
    getMetrics().set('cfnd_cache_size', this.backend.size());
  }

  clear(): void {
    this.backend.clear();
    this.hits = 0;
    this.misses = 0;
    getMetrics().set('cfnd_cache_size', this.backend.size());
  }

  get size(): number {
    return this.backend.size();
  }

  prune(): number {
    const removed = this.backend.prune(Date.now());
    getMetrics().set('cfnd_cache_size', this.backend.size());
    return removed;
  }

  stats(): { enabled: boolean; size: number; hits: number; misses: number; ttlMs: number } {
    return { enabled: this.enabled, size: this.backend.size(), hits: this.hits, misses: this.misses, ttlMs: this.ttlMs };
  }
}
