#!/usr/bin/env node

import { writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getLogger } from './utils/logger.js';
import { CLICKBAIT_PATTERNS, FAKE_NEWS_PATTERNS } from './utils/pattern-matcher.js';
import {
  TIER1_SOURCES,
  TIER2_SOURCES,
  TIER3_SOURCES,
  DISINFORMATION_SOURCES,
  SATIRE_SOURCES,
  getRegistryStats,
} from './utils/source-registry.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const logger = getLogger();

interface SeedData {
  generatedAt: string;
  clickbaitPatterns: Array<{
    regex: string;
    category: string;
    description: string;
    severity: string;
    score: number;
  }>;
  fakeNewsPatterns: Array<{
    regex: string;
    category: string;
    description: string;
    severity: string;
    score: number;
  }>;
  sourceLists: {
    tier1: string[];
    tier2: string[];
    tier3: string[];
    disinformation: string[];
    satire: string[];
  };
  stats: {
    totalClickbaitPatterns: number;
    totalFakeNewsPatterns: number;
    totalSources: number;
    categories: Record<string, number>;
  };
}

async function main(): Promise<void> {
  logger.info('Starting pattern database seeding');

  const categories: Record<string, number> = {};

  const clickbaitData = CLICKBAIT_PATTERNS.map((p) => {
    categories[p.category] = (categories[p.category] ?? 0) + 1;
    return {
      regex: p.regex.source,
      category: p.category,
      description: p.description,
      severity: p.severity,
      score: p.score,
    };
  });

  const fakeNewsData = FAKE_NEWS_PATTERNS.map((p) => {
    categories[p.category] = (categories[p.category] ?? 0) + 1;
    return {
      regex: p.regex.source,
      category: p.category,
      description: p.description,
      severity: p.severity,
      score: p.score,
    };
  });

  const stats = getRegistryStats();

  const seedData: SeedData = {
    generatedAt: new Date().toISOString(),
    clickbaitPatterns: clickbaitData,
    fakeNewsPatterns: fakeNewsData,
    sourceLists: {
      tier1: [...TIER1_SOURCES],
      tier2: [...TIER2_SOURCES],
      tier3: [...TIER3_SOURCES],
      disinformation: [...DISINFORMATION_SOURCES],
      satire: [...SATIRE_SOURCES],
    },
    stats: {
      totalClickbaitPatterns: clickbaitData.length,
      totalFakeNewsPatterns: fakeNewsData.length,
      totalSources: stats.total,
      categories,
    },
  };

  const outputDir = resolve(__dirname, '..', 'dist', 'seed');
  if (!existsSync(outputDir)) {
    mkdirSync(outputDir, { recursive: true });
  }

  const outputPath = resolve(outputDir, 'pattern-database.json');
  writeFileSync(outputPath, JSON.stringify(seedData, null, 2), 'utf-8');

  logger.info('Pattern database seeded successfully', {
    outputPath,
    clickbaitPatterns: seedData.stats.totalClickbaitPatterns,
    fakeNewsPatterns: seedData.stats.totalFakeNewsPatterns,
    totalSources: seedData.stats.totalSources,
  });

  console.log('Pattern database seeded successfully!');
  console.log(`  Output: ${outputPath}`);
  console.log(`  Clickbait patterns: ${seedData.stats.totalClickbaitPatterns}`);
  console.log(`  Fake news patterns: ${seedData.stats.totalFakeNewsPatterns}`);
  console.log(`  Known sources: ${seedData.stats.totalSources}`);
  console.log(`  Categories: ${Object.keys(categories).length}`);
  console.log('');
  console.log('Category breakdown:');
  for (const [cat, count] of Object.entries(categories).sort((a, b) => b[1] - a[1])) {
    console.log(`  ${cat}: ${count}`);
  }
}

main().catch((error) => {
  logger.error('Seeding failed', { error: error.message });
  console.error(`Seeding failed: ${error.message}`);
  process.exit(1);
});
