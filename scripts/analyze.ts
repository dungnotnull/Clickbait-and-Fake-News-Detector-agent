#!/usr/bin/env node

import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadConfig, type AppConfig, type OutputFormat } from '../config/index.js';
import { getLogger } from './utils/logger.js';
import { SchemaValidator } from './utils/schema-validator.js';
import { AnalysisPipeline } from './pipeline.js';
import type { ArticleInput, AnalysisResult } from './types.js';

interface CliArgs {
  url?: string;
  text?: string;
  file?: string;
  headline?: string;
  body?: string;
  format?: OutputFormat;
  config?: string;
  sourceDomain?: string;
  author?: string;
  help?: boolean;
}

function parseArgs(argv: string[]): CliArgs {
  const args: CliArgs = {};

  for (let i = 2; i < argv.length; i++) {
    const arg = argv[i]!;
    const next = argv[i + 1];

    switch (arg) {
      case '--url':
      case '-u':
        args.url = next;
        i++;
        break;
      case '--text':
      case '-t':
        args.text = next;
        i++;
        break;
      case '--file':
      case '-f':
        args.file = next;
        i++;
        break;
      case '--headline':
      case '-h':
        args.headline = next;
        i++;
        break;
      case '--body':
      case '-b':
        args.body = next;
        i++;
        break;
      case '--format':
        args.format = next as OutputFormat;
        i++;
        break;
      case '--config':
      case '-c':
        args.config = next;
        i++;
        break;
      case '--source-domain':
        args.sourceDomain = next;
        i++;
        break;
      case '--author':
        args.author = next;
        i++;
        break;
      case '--help':
      case '--usage':
        args.help = true;
        break;
      default:
        if (!arg.startsWith('-') && !args.headline) {
          args.headline = arg;
        }
        break;
    }
  }

  return args;
}

function printHelp(): void {
  console.error(`
Clickbait & Fake News Detector
==============================

Usage: analyze [options] [headline]

Options:
  --url, -u <url>            Analyze article from URL (fetches and extracts content)
  --text, -t <text>          Analyze article from raw text (treated as headline + body)
  --file, -f <path>          Analyze article from file (JSON or plain text)
  --headline, -h <text>      Article headline (required if not using --url or --file)
  --body, -b <text>          Article body text
  --source-domain <domain>   Source domain (e.g., example.com)
  --author <name>            Article author name
  --format <format>          Output format: json, text, or both (default: json)
  --config, -c <path>        Path to custom config file
  --help                     Show this help message

Examples:
  analyze --url "https://example.com/article"
  analyze --headline "You won't believe what happened!" --body "The full article text..."
  analyze --file article.json --format text
  analyze "Breaking: Scientists discover new species"
`);
}

function loadArticleFromFile(filePath: string): ArticleInput {
  const fullPath = resolve(process.cwd(), filePath);
  if (!existsSync(fullPath)) {
    throw new Error(`File not found: ${fullPath}`);
  }

  const content = readFileSync(fullPath, 'utf-8');

  try {
    const json = JSON.parse(content) as ArticleInput;
    if (json.headline) return json;
  } catch {
    // Not JSON, treat as plain text
  }

  const lines = content.split('\n').filter((l) => l.trim().length > 0);
  if (lines.length === 0) {
    throw new Error('File is empty or contains no text');
  }

  return {
    headline: lines[0]!.trim(),
    body: lines.slice(1).join('\n').trim() || undefined,
  };
}

function buildArticleInput(args: CliArgs): ArticleInput {
  if (args.file) {
    return loadArticleFromFile(args.file);
  }

  if (args.url) {
    return {
      url: args.url,
      sourceDomain: args.sourceDomain,
      author: args.author,
      headline: args.headline ?? '',
    };
  }

  if (args.text) {
    const sentences = args.text.split(/(?<=[.!?])\s+/).filter((s) => s.trim().length > 0);
    if (sentences.length > 1) {
      return {
        headline: sentences[0]!.trim(),
        body: args.text,
        sourceDomain: args.sourceDomain,
        author: args.author,
      };
    }
    return {
      headline: args.text,
      sourceDomain: args.sourceDomain,
      author: args.author,
    };
  }

  if (args.headline) {
    return {
      headline: args.headline,
      body: args.body,
      sourceDomain: args.sourceDomain,
      author: args.author,
      url: args.url,
    };
  }

  throw new Error('No input provided. Use --url, --text, --file, or --headline. See --help for usage.');
}

function formatAsText(result: AnalysisResult): string {
  const lines: string[] = [];

  lines.push('â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•');
  lines.push('  CLICKBAIT & FAKE NEWS DETECTION REPORT');
  lines.push('â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•');
  lines.push('');
  lines.push(`Headline: ${result.article.headline}`);
  if (result.article.url) lines.push(`URL: ${result.article.url}`);
  if (result.article.sourceDomain) lines.push(`Source: ${result.article.sourceDomain}`);
  if (result.article.author) lines.push(`Author: ${result.article.author}`);
  lines.push('');
  lines.push('â”€'.repeat(55));
  lines.push('OVERALL ASSESSMENT');
  lines.push('â”€'.repeat(55));
  lines.push(`Risk Level:     ${result.riskLevel.toUpperCase()}`);
  lines.push(`Classification: ${result.classification}`);
  lines.push(`Overall Score:  ${(result.overallScore * 100).toFixed(1)}%`);
  lines.push(`Confidence:     ${(result.confidence * 100).toFixed(1)}%`);
  lines.push(`Analysis Mode:  ${result.analysisMode}`);
  lines.push(`Processing:     ${result.processingTimeMs}ms`);
  lines.push('');

  if (result.agents.length > 0) {
    lines.push('â”€'.repeat(55));
    lines.push('AGENT BREAKDOWN');
    lines.push('â”€'.repeat(55));
    for (const agent of result.agents) {
      lines.push('');
      lines.push(`  ${agent.name}`);
      lines.push(`    Score:     ${(agent.score * 100).toFixed(1)}%`);
      lines.push(`    Confidence: ${(agent.confidence * 100).toFixed(1)}%`);
      lines.push(`    Mode:     ${agent.analysisMode}`);
      if (agent.findings.length > 0) {
        lines.push(`    Findings:`);
        for (const finding of agent.findings) {
          lines.push(`      [${finding.severity.toUpperCase()}] ${finding.category}: ${finding.description}`);
          if (finding.evidence) {
            lines.push(`        Evidence: "${finding.evidence}"`);
          }
        }
      }
    }
  }

  if (result.recommendations.length > 0) {
    lines.push('');
    lines.push('â”€'.repeat(55));
    lines.push('RECOMMENDATIONS');
    lines.push('â”€'.repeat(55));
    for (let i = 0; i < result.recommendations.length; i++) {
      lines.push(`${i + 1}. ${result.recommendations[i]}`);
    }
  }

  lines.push('');
  lines.push('â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•');
  lines.push(`  Generated: ${result.timestamp}`);
  lines.push('â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•');

  return lines.join('\n');
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv);

  if (args.help) {
    printHelp();
    process.exit(0);
  }

  let config: AppConfig;
  try {
    config = loadConfig(args.config);
  } catch (error) {
    console.error(`Failed to load configuration: ${(error as Error).message}`);
    process.exit(1);
  }

  const logger = getLogger(config.logging.level, config.logging.format);

  let articleInput: ArticleInput;
  try {
    articleInput = buildArticleInput(args);
  } catch (error) {
    console.error(`Error: ${(error as Error).message}`);
    printHelp();
    process.exit(1);
  }

  const validator = new SchemaValidator();
  const validation = validator.validateArticleInput(articleInput);
  if (!validation.valid) {
    console.error('Invalid article input:');
    for (const err of validation.errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  const format = args.format ?? config.output.format;

  logger.info('Starting clickbait/fake news analysis', {
    format,
    hasUrl: !!articleInput.url,
    hasBody: !!articleInput.body,
  });

  const pipeline = new AnalysisPipeline(config);

  let result: AnalysisResult;
  try {
    result = await pipeline.analyze(articleInput);
  } catch (error) {
    logger.error('Analysis failed', { error: (error as Error).message });
    console.error(`Analysis failed: ${(error as Error).message}`);
    process.exit(1);
  }

  const resultValidation = validator.validateAnalysisResult(result);
  if (!resultValidation.valid) {
    logger.warn('Analysis result failed validation', { errors: resultValidation.errors });
  }

  switch (format) {
    case 'json':
      console.log(JSON.stringify(result, null, config.output.prettyPrint ? 2 : 0));
      break;
    case 'text':
      console.log(formatAsText(result));
      break;
    case 'both':
      console.log(JSON.stringify(result, null, config.output.prettyPrint ? 2 : 0));
      console.log('\n' + formatAsText(result));
      break;
  }

  process.exit(0);
}

main().catch((error) => {
  console.error(`Fatal error: ${error.message}`);
  process.exit(1);
});
