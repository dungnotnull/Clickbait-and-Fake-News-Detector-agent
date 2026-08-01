import { getLogger } from './logger.js';

const logger = getLogger();

export type MetricType = 'counter' | 'gauge' | 'histogram';

interface CounterMetric {
  type: 'counter';
  values: Map<string, number>;
}

interface GaugeMetric {
  type: 'gauge';
  values: Map<string, number>;
}

interface HistogramMetric {
  type: 'histogram';
  buckets: number[];
  data: Map<string, { count: number; sum: number; bucketCounts: number[] }>;
}

type Metric = CounterMetric | GaugeMetric | HistogramMetric;

const DEFAULT_HISTOGRAM_BUCKETS = [5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000];

function escapeLabel(v: string): string {
  return v.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');
}

function labelKey(labels?: Record<string, string>): string {
  if (!labels) return '';
  return Object.keys(labels).sort().map((k) => `${k}="${escapeLabel(labels[k] ?? '')}"`).join(',');
}

/**
 * In-process metrics collector emitting a Prometheus text-exposition format.
 * Counters track totals (analyses, cache hits/misses, LLM calls/failures),
 * gauges track current state (in-progress, cache size, circuit-breaker open),
 * and histograms track distributions (analysis/agent latency, tokens/run).
 */
export class MetricsCollector {
  private readonly metrics = new Map<string, Metric>();
  private readonly helps = new Map<string, string>();

  registerCounter(name: string, help = ''): this {
    if (!this.metrics.has(name)) {
      this.metrics.set(name, { type: 'counter', values: new Map() });
      if (help) this.helps.set(name, help);
    }
    return this;
  }

  registerGauge(name: string, help = ''): this {
    if (!this.metrics.has(name)) {
      this.metrics.set(name, { type: 'gauge', values: new Map() });
      if (help) this.helps.set(name, help);
    }
    return this;
  }

  registerHistogram(name: string, buckets: number[] = DEFAULT_HISTOGRAM_BUCKETS, help = ''): this {
    if (!this.metrics.has(name)) {
      const sorted = [...buckets].sort((a, b) => a - b);
      this.metrics.set(name, { type: 'histogram', buckets: sorted, data: new Map() });
      if (help) this.helps.set(name, help);
    }
    return this;
  }

  inc(name: string, value = 1, labels?: Record<string, string>): void {
    const m = this.metrics.get(name);
    if (!m || m.type !== 'counter') return;
    const key = labelKey(labels);
    m.values.set(key, (m.values.get(key) ?? 0) + value);
  }

  set(name: string, value: number, labels?: Record<string, string>): void {
    const m = this.metrics.get(name);
    if (!m || m.type !== 'gauge') return;
    m.values.set(labelKey(labels), value);
  }

  observe(name: string, value: number, labels?: Record<string, string>): void {
    const m = this.metrics.get(name);
    if (!m || m.type !== 'histogram') return;
    const key = labelKey(labels);
    const entry = m.data.get(key) ?? { count: 0, sum: 0, bucketCounts: new Array(m.buckets.length).fill(0) };
    entry.count++;
    entry.sum += value;
    for (let i = 0; i < m.buckets.length; i++) {
      if (value <= (m.buckets[i] ?? Number.POSITIVE_INFINITY)) entry.bucketCounts[i]!++;
    }
    m.data.set(key, entry);
  }

  getCounterValue(name: string, labels?: Record<string, string>): number {
    const m = this.metrics.get(name);
    if (!m || m.type !== 'counter') return 0;
    return m.values.get(labelKey(labels)) ?? 0;
  }

  getGaugeValue(name: string, labels?: Record<string, string>): number {
    const m = this.metrics.get(name);
    if (!m || m.type !== 'gauge') return 0;
    return m.values.get(labelKey(labels)) ?? 0;
  }

  /** Produce Prometheus text-exposition format. */
  formatPrometheus(): string {
    const lines: string[] = [];
    for (const [name, m] of this.metrics) {
      lines.push(`# TYPE ${name} ${m.type}`);
      const help = this.helps.get(name);
      if (help) lines.push(`# HELP ${name} ${help}`);
      if (m.type === 'counter' || m.type === 'gauge') {
        for (const [key, value] of m.values) {
          lines.push(key ? `${name}{${key}} ${value}` : `${name} ${value}`);
        }
      } else {
        for (const [key, entry] of m.data) {
          const labelPrefix = key ? `${key},` : '';
          for (let i = 0; i < m.buckets.length; i++) {
            lines.push(`${name}_bucket{${labelPrefix}le="${m.buckets[i] ?? '+Inf'}"} ${entry.bucketCounts[i]}`);
          }
          lines.push(`${name}_bucket{${labelPrefix}le="+Inf"} ${entry.count}`);
          lines.push(key ? `${name}_count{${key}} ${entry.count}` : `${name}_count ${entry.count}`);
          lines.push(key ? `${name}_sum{${key}} ${entry.sum}` : `${name}_sum ${entry.sum}`);
        }
      }
    }
    return lines.join('\n') + (lines.length > 0 ? '\n' : '');
  }

  reset(): void {
    for (const [, m] of this.metrics) {
      if (m.type === 'counter' || m.type === 'gauge') m.values.clear();
      else m.data.clear();
    }
  }

  names(): string[] {
    return Array.from(this.metrics.keys());
  }
}

const DEFAULT_COUNTERS: Array<[string, string]> = [
  ['cfnd_analyses_total', 'Total analyses started.'],
  ['cfnd_cache_hits_total', 'Result cache hits.'],
  ['cfnd_cache_misses_total', 'Result cache misses.'],
  ['cfnd_llm_calls_total', 'Total LLM calls attempted.'],
  ['cfnd_llm_failures_total', 'Total LLM call failures.'],
  ['cfnd_circuit_breaker_opens_total', 'Circuit breaker open events.'],
  ['cfnd_classification_total', 'Analyses by classification label.'],
  ['cfnd_risk_level_total', 'Analyses by risk-level label.'],
];
const DEFAULT_GAUGES: Array<[string, string]> = [
  ['cfnd_in_progress', 'Analyses currently in progress.'],
  ['cfnd_cache_size', 'Result cache entry count.'],
  ['cfnd_circuit_breaker_open', '1 when the LLM circuit breaker is open.'],
];
const DEFAULT_HISTOGRAMS: Array<[string, string]> = [
  ['cfnd_analysis_duration_ms', 'Full analysis duration in ms.'],
  ['cfnd_agent_duration_ms', 'Per-agent duration in ms.'],
  ['cfnd_tokens_per_run', 'LLM tokens consumed per run.'],
];

let singleton: MetricsCollector | null = null;

export function getMetrics(): MetricsCollector {
  if (!singleton) {
    singleton = new MetricsCollector();
    for (const [n, h] of DEFAULT_COUNTERS) singleton.registerCounter(n, h);
    for (const [n, h] of DEFAULT_GAUGES) singleton.registerGauge(n, h);
    for (const [n, h] of DEFAULT_HISTOGRAMS) singleton.registerHistogram(n, DEFAULT_HISTOGRAM_BUCKETS, h);
    logger.debug('Metrics collector initialized', { counters: DEFAULT_COUNTERS.length });
  }
  return singleton;
}

export function resetMetrics(): void {
  if (singleton) singleton.reset();
}
