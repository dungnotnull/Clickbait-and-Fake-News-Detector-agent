#!/usr/bin/env node

import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getConfig } from '../config/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

interface SetupCheck {
  name: string;
  passed: boolean;
  message: string;
}

async function main(): Promise<void> {
  console.log('═══════════════════════════════════════════════════════');
  console.log('  Clickbait & Fake News Detector - Setup');
  console.log('═══════════════════════════════════════════════════════');
  console.log('');

  const checks: SetupCheck[] = [];

  // Check Node.js version
  const nodeVersion = process.version;
  const majorVersion = parseInt(nodeVersion.slice(1).split('.')[0]!, 10);
  checks.push({
    name: 'Node.js version',
    passed: majorVersion >= 18,
    message: majorVersion >= 18
      ? `Node.js ${nodeVersion} (>=18.0.0 required)`
      : `Node.js ${nodeVersion} is too old. Requires >=18.0.0`,
  });

  // Check fetch availability
  checks.push({
    name: 'Fetch API',
    passed: typeof fetch !== 'undefined',
    message: typeof fetch !== 'undefined'
      ? 'Fetch API available for URL fetching'
      : 'Fetch API not available - URL fetching will be disabled',
  });

  // Check AbortController
  checks.push({
    name: 'AbortController',
    passed: typeof AbortController !== 'undefined',
    message: typeof AbortController !== 'undefined'
      ? 'AbortController available for timeout handling'
      : 'AbortController not available - timeouts may not work',
  });

  // Load and validate config
  try {
    const config = getConfig();
    checks.push({
      name: 'Configuration',
      passed: true,
      message: `Configuration loaded successfully (LLM provider: ${config.llm.provider})`,
    });

    // Check LLM provider
    if (config.llm.provider !== 'none') {
      const hasApiKey = !!config.llm.apiKey || !!process.env.CFND_LLM_API_KEY;
      checks.push({
        name: 'LLM API Key',
        passed: hasApiKey,
        message: hasApiKey
          ? `API key configured for ${config.llm.provider}`
          : `No API key found for ${config.llm.provider}. Set CFND_LLM_API_KEY env var or running in pattern-only mode`,
      });
    } else {
      checks.push({
        name: 'LLM Provider',
        passed: true,
        message: 'Running in pattern-only mode (no LLM)',
      });
    }

    // Check scoring weights
    const weightSum = Object.values(config.scoring.weights).reduce((a, b) => a + b, 0);
    checks.push({
      name: 'Scoring weights',
      passed: Math.abs(weightSum - 1.0) < 0.01,
      message: `Scoring weights sum to ${weightSum.toFixed(2)} (should be 1.0)`,
    });
  } catch (error) {
    checks.push({
      name: 'Configuration',
      passed: false,
      message: `Failed to load configuration: ${(error as Error).message}`,
    });
  }

  // Check reference files exist
  const referenceFiles = [
    'references/clickbait-patterns.md',
    'references/fake-news-indicators.md',
    'references/credibility-sources.md',
    'references/prompt-templates.md',
    'references/domain-knowledge.md',
  ];

  for (const refFile of referenceFiles) {
    const fullPath = resolve(__dirname, '..', refFile);
    checks.push({
      name: `Reference: ${refFile}`,
      passed: existsSync(fullPath),
      message: existsSync(fullPath) ? 'Found' : 'Missing - agents may have reduced accuracy',
    });
  }

  // Check schema files exist
  const schemaFiles = [
    'assets/schemas/article-input.json',
    'assets/schemas/analysis-result.json',
    'assets/schemas/agent-config.json',
  ];

  for (const schemaFile of schemaFiles) {
    const fullPath = resolve(__dirname, '..', schemaFile);
    checks.push({
      name: `Schema: ${schemaFile}`,
      passed: existsSync(fullPath),
      message: existsSync(fullPath) ? 'Found' : 'Missing - validation may fail',
    });
  }

  // Create output directories
  const dirs = ['dist', 'dist/seed', 'dist/ingest'];
  for (const dir of dirs) {
    const fullPath = resolve(__dirname, '..', dir);
    if (!existsSync(fullPath)) {
      mkdirSync(fullPath, { recursive: true });
    }
  }
  checks.push({
    name: 'Output directories',
    passed: true,
    message: 'dist/, dist/seed/, dist/ingest/ directories ready',
  });

  // Create .env.example if it doesn't exist
  const envExamplePath = resolve(__dirname, '..', '.env.example');
  if (!existsSync(envExamplePath)) {
    writeFileSync(envExamplePath, `# Clickbait & Fake News Detector - Environment Variables

# LLM Configuration
CFND_LLM_PROVIDER=none          # openai | anthropic | none
CFND_LLM_API_KEY=               # API key for the chosen provider
CFND_LLM_MODEL=gpt-4o           # Model identifier
CFND_LLM_TEMPERATURE=0.3        # Temperature (0-2)
CFND_LLM_MAX_TOKENS=4096        # Max tokens per response
CFND_LLM_MAX_TOKENS_PER_RUN=0   # Per-run token budget (0 = unlimited)
CFND_LLM_RATE_LIMIT_PER_MIN=0   # Max LLM requests/minute (0 = unlimited)
CFND_LLM_CIRCUIT_BREAKER_THRESHOLD=5  # Consecutive failures to open (0 = off)
CFND_LLM_CIRCUIT_BREAKER_RESET_MS=60000  # Open-circuit reset window (ms)
CFND_LLM_EMBEDDING_MODEL=        # OpenAI embeddings model (empty = disabled)
CFND_LLM_EMBEDDING_DIMENSIONS=1536
CFND_LLM_TIMEOUT_MS=30000       # Request timeout in ms

# Logging
CFND_LOG_LEVEL=info             # debug | info | warn | error
CFND_LOG_FORMAT=json            # json | text

# Output
CFND_OUTPUT_FORMAT=json         # json | text | both

# Features
CFND_PARALLEL_AGENTS=true       # Run agents in parallel
CFND_URL_FETCHING=true          # Enable URL content fetching
CFND_CACHE_BACKEND=memory       # memory | file
CFND_CACHE_DIR=.cache/cfnd      # File cache directory (when backend=file)
`, 'utf-8');
  }
  checks.push({
    name: 'Environment example',
    passed: true,
    message: '.env.example created',
  });

  // Print results
  console.log('Setup Checks:');
  console.log('');
  let allPassed = true;
  for (const check of checks) {
    const icon = check.passed ? '[OK]' : '[FAIL]';
    if (!check.passed) allPassed = false;
    console.log(`  ${icon} ${check.name}: ${check.message}`);
  }

  console.log('');
  console.log('═══════════════════════════════════════════════════════');
  if (allPassed) {
    console.log('  Setup complete! All checks passed.');
  } else {
    console.log('  Setup complete with warnings. See [FAIL] items above.');
  }
  console.log('');
  console.log('  Next steps:');
  console.log('    1. Run "npm install" to install dependencies');
  console.log('    2. Run "npm run build" to compile TypeScript');
  console.log('    3. Run "npm run seed" to seed the pattern database');
  console.log('    4. Run "npm start -- --help" to see analysis options');
  console.log('═══════════════════════════════════════════════════════');
}

main().catch((error) => {
  console.error(`Setup failed: ${error.message}`);
  process.exit(1);
});
