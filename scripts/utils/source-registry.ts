import type { Severity } from '../types.js';

/**
 * Central registry of news source domains grouped by credibility tier.
 *
 * This is the single source of truth used by both the source-credibility
 * analysis pipeline and the database seeding script, so the lists never
 * drift out of sync.
 */

export type SourceTier = 1 | 2 | 3 | 'disinformation' | 'satire' | 'unknown';

export interface SourceLookupResult {
  domain: string;
  tier: SourceTier;
  /** Base risk score in [0,1] where 0 = highly credible, 1 = disinformation. */
  baseScore: number;
  confidence: number;
  isSatire: boolean;
  isKnown: boolean;
}

export const TIER1_SOURCES: readonly string[] = [
  'reuters.com', 'apnews.com', 'bbc.com', 'bbc.co.uk', 'nytimes.com',
  'washingtonpost.com', 'theguardian.com', 'nature.com', 'science.org',
  'scientificamerican.com', 'bloomberg.com', 'npr.org', 'pbs.org',
  'theeconomist.com', 'wsj.com', 'ft.com', 'aljazeera.com', 'nhk.or.jp',
  'abc.net.au', 'cbc.ca',
];

export const TIER2_SOURCES: readonly string[] = [
  'cnn.com', 'foxnews.com', 'msnbc.com', 'nbcnews.com', 'cbsnews.com',
  'usatoday.com', 'newsweek.com', 'time.com', 'businessinsider.com',
  'techcrunch.com', 'theverge.com', 'wired.com', 'politico.com',
  'thehill.com', 'huffpost.com', 'dailymail.co.uk', 'express.co.uk',
];

export const TIER3_SOURCES: readonly string[] = [
  'tmz.com', 'perezhilton.com', 'nationalenquirer.com', 'infowars.com',
  'breitbart.com', 'dailycaller.com', 'thegatewaypundit.com', 'newsmax.com',
  'oann.com', 'rt.com', 'sputniknews.com', 'presstv.com',
];

export const DISINFORMATION_SOURCES: readonly string[] = [
  'yournews.com', '70news.com', '24newsflash.com', 'americannews.com',
  'bukownnews.com', 'cnnnext.com', 'truepundit.com', 'usadailynews.com',
  'wtoenews.com',
];

export const SATIRE_SOURCES: readonly string[] = [
  'theonion.com', 'babylonbee.com', 'clickhole.com', 'reducedshakespeare.com',
  'waterfordwhispersnews.com', 'thebeaverton.com', 'newsthump.com',
  'theshovel.com.au', 'betootaadvocate.com',
];

const TIER1_SET = new Set(TIER1_SOURCES);
const TIER2_SET = new Set(TIER2_SOURCES);
const TIER3_SET = new Set(TIER3_SOURCES);
const DISINFORMATION_SET = new Set(DISINFORMATION_SOURCES);
const SATIRE_SET = new Set(SATIRE_SOURCES);

/** Frequently-abused TLDs that correlate with low-quality or scam sites. */
const SUSPICIOUS_TLDS = new Set(['xyz', 'top', 'gq', 'tk', 'ml', 'cf', 'ga']);
/** TLDs that imply institutional trust. */
const TRUSTED_TLDS = new Set(['gov', 'edu', 'mil']);

export interface SourceFinding {
  category: string;
  description: string;
  severity: Severity;
  evidence?: string;
}

export interface DetailedSourceLookup extends SourceLookupResult {
  findings: SourceFinding[];
  tldAdjustment: number;
}

/** Normalise a raw domain/hostname to a comparable canonical form. */
export function normalizeDomain(domain: string): string {
  return domain.trim().toLowerCase().replace(/^www\./, '').replace(/\s+/g, '');
}

/**
 * Look up a domain against the known credibility tier lists.
 * Returns a base risk score, confidence, and tier classification.
 */
export function lookupSource(domain: string | undefined): SourceLookupResult {
  if (!domain) {
    return {
      domain: '',
      tier: 'unknown',
      baseScore: 0.5,
      confidence: 0.3,
      isSatire: false,
      isKnown: false,
    };
  }

  const d = normalizeDomain(domain);

  if (TIER1_SET.has(d)) {
    return { domain: d, tier: 1, baseScore: 0.1, confidence: 0.9, isSatire: false, isKnown: true };
  }
  if (TIER2_SET.has(d)) {
    return { domain: d, tier: 2, baseScore: 0.4, confidence: 0.8, isSatire: false, isKnown: true };
  }
  if (TIER3_SET.has(d)) {
    return { domain: d, tier: 3, baseScore: 0.7, confidence: 0.85, isSatire: false, isKnown: true };
  }
  if (DISINFORMATION_SET.has(d)) {
    return { domain: d, tier: 'disinformation', baseScore: 0.9, confidence: 0.95, isSatire: false, isKnown: true };
  }
  if (SATIRE_SET.has(d)) {
    return { domain: d, tier: 'satire', baseScore: 0.3, confidence: 0.9, isSatire: true, isKnown: true };
  }

  return { domain: d, tier: 'unknown', baseScore: 0.5, confidence: 0.4, isSatire: false, isKnown: false };
}

/**
 * Extended lookup that also applies TLD reputation adjustments and emits
 * human-readable findings. This is what the source-credibility agent uses.
 */
export function detailedLookup(domain: string | undefined): DetailedSourceLookup {
  const base = lookupSource(domain);
  const findings: SourceFinding[] = [];
  let tldAdjustment = 0;

  if (base.isKnown) {
    findings.push({
      category: credibilityCategory(base.tier),
      description: credibilityDescription(base.domain, base.tier),
      severity: severityForTier(base.tier),
    });
  } else if (base.domain) {
    findings.push({
      category: 'unknown_source',
      description: `Domain "${base.domain}" is not in known credibility lists`,
      severity: 'medium',
    });

    const tld = base.domain.split('.').pop() ?? '';
    if (TRUSTED_TLDS.has(tld)) {
      tldAdjustment = -0.2;
      findings.push({ category: 'trusted_tld', description: `Domain uses trusted TLD (.${tld})`, severity: 'low' });
    } else if (SUSPICIOUS_TLDS.has(tld)) {
      tldAdjustment = 0.2;
      findings.push({ category: 'suspicious_tld', description: `Domain uses frequently abused TLD (.${tld})`, severity: 'high' });
    }
  }

  const baseScore = Math.max(0, Math.min(1, base.baseScore + tldAdjustment));

  return { ...base, baseScore, findings, tldAdjustment };
}

function credibilityCategory(tier: SourceTier): string {
  switch (tier) {
    case 1: return 'credible_source';
    case 2: return 'moderate_source';
    case 3: return 'low_credibility_source';
    case 'disinformation': return 'disinformation_source';
    case 'satire': return 'satire_source';
    default: return 'unknown_source';
  }
}

function credibilityDescription(domain: string, tier: SourceTier): string {
  switch (tier) {
    case 1: return `Domain "${domain}" is a Tier 1 high-credibility source`;
    case 2: return `Domain "${domain}" is a Tier 2 moderate-credibility source`;
    case 3: return `Domain "${domain}" is a Tier 3 low-credibility/tabloid source`;
    case 'disinformation': return `Domain "${domain}" is a known disinformation source`;
    case 'satire': return `Domain "${domain}" is a known satire source`;
    default: return `Domain "${domain}" is not in known credibility lists`;
  }
}

function severityForTier(tier: SourceTier): Severity {
  switch (tier) {
    case 1: return 'low';
    case 2: return 'medium';
    case 3: return 'high';
    case 'disinformation': return 'high';
    case 'satire': return 'medium';
    default: return 'medium';
  }
}

export interface SourceRegistryStats {
  tier1: number;
  tier2: number;
  tier3: number;
  disinformation: number;
  satire: number;
  total: number;
}

export function getRegistryStats(): SourceRegistryStats {
  return {
    tier1: TIER1_SOURCES.length,
    tier2: TIER2_SOURCES.length,
    tier3: TIER3_SOURCES.length,
    disinformation: DISINFORMATION_SOURCES.length,
    satire: SATIRE_SOURCES.length,
    total:
      TIER1_SOURCES.length +
      TIER2_SOURCES.length +
      TIER3_SOURCES.length +
      DISINFORMATION_SOURCES.length +
      SATIRE_SOURCES.length,
  };
}
