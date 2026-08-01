import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  lookupSource,
  detailedLookup,
  normalizeDomain,
  getRegistryStats,
  TIER1_SOURCES,
  DISINFORMATION_SOURCES,
  SATIRE_SOURCES,
} from '../scripts/utils/source-registry.js';

test('normalizeDomain strips www and whitespace', () => {
  assert.equal(normalizeDomain('  WWW.Example.com '), 'example.com');
});

test('lookupSource recognises Tier 1 domains', () => {
  const r = lookupSource('reuters.com');
  assert.equal(r.tier, 1);
  assert.ok(r.baseScore <= 0.15);
  assert.equal(r.isKnown, true);
});

test('lookupSource recognises disinformation domains', () => {
  const r = lookupSource('infowars.com');
  assert.equal(r.tier, 3);
  const dis = lookupSource('70news.com');
  assert.equal(dis.tier, 'disinformation');
  assert.ok(dis.baseScore >= 0.85);
});

test('lookupSource recognises satire domains and sets isSatire', () => {
  const r = lookupSource('theonion.com');
  assert.equal(r.tier, 'satire');
  assert.equal(r.isSatire, true);
});

test('unknown domain returns neutral with low confidence', () => {
  const r = lookupSource('something-unknown-12345.com');
  assert.equal(r.tier, 'unknown');
  assert.ok(r.confidence <= 0.5);
});

test('detailedLookup applies trusted TLD adjustment for .gov', () => {
  const r = detailedLookup('city.gov');
  assert.equal(r.tier, 'unknown');
  assert.ok(r.tldAdjustment < 0);
  assert.ok(r.findings.some((f) => f.category === 'trusted_tld'));
});

test('detailedLookup applies suspicious TLD adjustment for .xyz', () => {
  const r = detailedLookup('sketchy.xyz');
  assert.ok(r.tldAdjustment > 0);
  assert.ok(r.findings.some((f) => f.category === 'suspicious_tld'));
  assert.ok(r.baseScore > 0.5);
});

test('getRegistryStats totals all sources', () => {
  const stats = getRegistryStats();
  assert.equal(
    stats.total,
    TIER1_SOURCES.length + getRegistryStats().tier2 + getRegistryStats().tier3 + DISINFORMATION_SOURCES.length + SATIRE_SOURCES.length,
  );
  assert.ok(stats.total > 50);
});
