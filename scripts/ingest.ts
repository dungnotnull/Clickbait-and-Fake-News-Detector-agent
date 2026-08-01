#!/usr/bin/env node

import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getConfig } from '../config/index.js';
import { getLogger } from './utils/logger.js';
import { AnalysisPipeline } from './pipeline.js';
import type { ArticleInput, AnalysisResult } from './types.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const logger = getLogger();

interface IngestArgs {
  input?: string;
  output?: string;
  batch?: string;
  format?: 'json' | 'csv';
}

function parseArgs(argv: string[]): IngestArgs {
  const args: IngestArgs = {};
  for (let i = 2; i < argv.length; i++) {
    const arg = argv[i]!;
    const next = argv[i + 1];
    switch (arg) {
      case '--input': case '-i': args.input = next; i++; break;
      case '--output': case '-o': args.output = next; i++; break;
      case '--batch': case '-B': args.batch = next; i++; break;
      case '--format': args.format = next as 'json' | 'csv'; i++; break;
    }
  }
  return args;
}

function loadBatchFile(filePath: string): ArticleInput[] {
  const fullPath = resolve(process.cwd(), filePath);
  if (!existsSync(fullPath)) {
    throw new Error(`Batch file not found: ${fullPath}`);
  }

  const content = readFileSync(fullPath, 'utf-8');
  const data = JSON.parse(content);

  if (Array.isArray(data)) {
    return data as ArticleInput[];
  }

  if (data.articles && Array.isArray(data.articles)) {
    return data.articles as ArticleInput[];
  }

  throw new Error('Batch file must contain a JSON array of articles or an object with an "articles" array');
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv);

  if (!args.input && !args.batch) {
    console.error('Usage: ingest --input <file> --output <file> OR ingest --batch <file> --output <file>');
    console.error('  --input, -i   Single article JSON file to ingest and analyze');
    console.error('  --batch, -B   Batch JSON file with array of articles');
    console.error('  --output, -o  Output file path for results');
    console.error('  --format      Output format: json or csv (default: json)');
    process.exit(1);
  }

  const config = getConfig();
  const pipeline = new AnalysisPipeline(config);

  const articles: ArticleInput[] = [];

  if (args.batch) {
    const batchArticles = loadBatchFile(args.batch);
    articles.push(...batchArticles);
    logger.info('Loaded batch file', { count: articles.length, file: args.batch });
  } else if (args.input) {
    const fullPath = resolve(process.cwd(), args.input);
    if (!existsSync(fullPath)) {
      throw new Error(`Input file not found: ${fullPath}`);
    }
    const content = readFileSync(fullPath, 'utf-8');
    articles.push(JSON.parse(content) as ArticleInput);
    logger.info('Loaded single article', { file: args.input });
  }

  console.log(`Ingesting ${articles.length} article(s)...`);

  const results: AnalysisResult[] = [];
  for (let i = 0; i < articles.length; i++) {
    const article = articles[i]!;
    try {
      console.log(`  [${i + 1}/${articles.length}] Analyzing: ${article.headline?.slice(0, 60) ?? '(no headline)'}...`);
      const result = await pipeline.analyze(article);
      results.push(result);
      console.log(`    → ${result.riskLevel} (score: ${(result.overallScore * 100).toFixed(1)}%)`);
    } catch (error) {
      logger.error('Failed to analyze article', { index: i, error: (error as Error).message });
      console.error(`    → FAILED: ${(error as Error).message}`);
    }
  }

  const format = args.format ?? 'json';
  const outputDir = resolve(__dirname, '..', 'dist', 'ingest');
  if (!existsSync(outputDir)) {
    mkdirSync(outputDir, { recursive: true });
  }

  const outputPath = args.output
    ? resolve(process.cwd(), args.output)
    : resolve(outputDir, `results-${Date.now()}.${format}`);

  let outputContent: string;
  if (format === 'csv') {
    outputContent = generateCsv(results);
  } else {
    outputContent = JSON.stringify(results, null, 2);
  }

  writeFileSync(outputPath, outputContent, 'utf-8');

  console.log('');
  console.log(`Ingestion complete! ${results.length}/${articles.length} articles analyzed.`);
  console.log(`  Output: ${outputPath}`);

  if (results.length > 0) {
    const avgScore = results.reduce((sum, r) => sum + r.overallScore, 0) / results.length;
    const riskCounts = results.reduce((acc, r) => {
      acc[r.riskLevel] = (acc[r.riskLevel] ?? 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    console.log(`  Average score: ${(avgScore * 100).toFixed(1)}%`);
    console.log(`  Risk distribution: ${JSON.stringify(riskCounts)}`);
  }
}

function generateCsv(results: AnalysisResult[]): string {
  const headers = [
    'headline', 'url', 'sourceDomain', 'overallScore', 'confidence',
    'riskLevel', 'classification', 'analysisMode', 'processingTimeMs', 'timestamp',
  ];

  const rows = results.map((r) => [
    `"${r.article.headline.replace(/"/g, '""')}"`,
    r.article.url ?? '',
    r.article.sourceDomain ?? '',
    r.overallScore.toFixed(4),
    r.confidence.toFixed(4),
    r.riskLevel,
    r.classification,
    r.analysisMode,
    r.processingTimeMs.toString(),
    r.timestamp,
  ]);

  return [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
}

main().catch((error) => {
  logger.error('Ingestion failed', { error: error.message });
  console.error(`Ingestion failed: ${error.message}`);
  process.exit(1);
});
