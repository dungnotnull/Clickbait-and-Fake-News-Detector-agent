import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MetricsCollector } from '../scripts/utils/metrics.js';

test('counters increment with labels', () => {
  const m = new MetricsCollector();
  m.registerCounter('x_total');
  m.inc('x_total');
  m.inc('x_total', 2, { kind: 'a' });
  assert.equal(m.getCounterValue('x_total'), 1);
  assert.equal(m.getCounterValue('x_total', { kind: 'a' }), 2);
});

test('gauges set and read', () => {
  const m = new MetricsCollector();
  m.registerGauge('g');
  m.set('g', 5);
  assert.equal(m.getGaugeValue('g'), 5);
  m.set('g', 3, { host: 'h' });
  assert.equal(m.getGaugeValue('g', { host: 'h' }), 3);
});

test('histograms record count, sum, and buckets', () => {
  const m = new MetricsCollector();
  m.registerHistogram('dur', [10, 100]);
  m.observe('dur', 5);
  m.observe('dur', 50);
  m.observe('dur', 200);
  const out = m.formatPrometheus();
  assert.ok(out.includes('# TYPE dur histogram'));
  assert.ok(out.includes('dur_count 3'));
  assert.ok(out.includes('dur_sum 255'));
});

test('formatPrometheus emits TYPE and HELP lines', () => {
  const m = new MetricsCollector();
  m.registerCounter('analyses_total', 'Total analyses.');
  m.inc('analyses_total');
  const out = m.formatPrometheus();
  assert.ok(out.includes('# TYPE analyses_total counter'));
  assert.ok(out.includes('# HELP analyses_total Total analyses.'));
  assert.ok(out.includes('analyses_total 1'));
});

test('counter labels render as Prometheus labels', () => {
  const m = new MetricsCollector();
  m.registerCounter('classification_total');
  m.inc('classification_total', 1, { classification: 'clickbait' });
  const out = m.formatPrometheus();
  assert.ok(out.includes('classification_total{classification="clickbait"} 1'));
});

test('reset clears values', () => {
  const m = new MetricsCollector();
  m.registerCounter('c');
  m.inc('c', 5);
  m.reset();
  assert.equal(m.getCounterValue('c'), 0);
});
