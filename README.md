# Clickbait & Fake News Detector

A production-grade, open-source **skill** for detecting clickbait headlines and
fake-news articles using a multi-agent analysis pipeline, a rule-based pattern
engine, an optional LLM verification layer, and a weighted scoring engine.

The deterministic core runs **offline with no LLM** (pattern-only mode) and
degrades gracefully; an optional OpenAI/Anthropic key deepens analysis with
per-run token budgeting and automatic fallback.

## Features

- **Multi-Agent Architecture**: chain-of-thought router dispatches to five
  specialized sub-agents (clickbait, fake-news, source credibility, sentiment,
  fact checker).
- **Skill-Registry Tools**: agents invoke schema-validated tools (Ajv) through
  a `ToolRegistry` instead of calling helpers directly.
- **Dual Detection Mode**: fast rule-based pattern matching + deep LLM analysis,
  blended per agent.
- **Token & Context Management**: per-run `TokenBudget`, prompt body-preview
  caps, and transparent fallback when the budget is exhausted.
- **Confidence Scoring**: weighted scoring with confidence intervals and risk
  classification (safe -> suspicious -> likely_clickbait -> likely_fake_news ->
  dangerous).
- **Flexible Input**: URLs, raw text, files, or structured JSON.
- **Structured Output**: machine-readable JSON with agent breakdown, evidence,
  recommendations, confidence interval, token usage, and tool list.
- **Graceful Degradation**: tool/LLM/URL-fetch/validation failures all yield a
  safe, explainable report.
- **Type-Safe Config**: JSON-schema-validated config with `CFND_*` env overrides.
- **Structured Logging**: configurable level/format, JSON or text.
- **Lifecycle Hooks**: pre-analysis, post-analysis, and error-handler hooks.
- **Research-Grounded**: every heuristic is traceable to a peer-reviewed paper; see `RESEARCH-PAPER-KNOWLEDGE-BRAIN.md` (20+ papers) and the `analyze.research_features` tool.
- **Result Caching**: optional TTL result cache (content-hash keyed) wired to `features.caching`, so batch ingestion skips redundant work.
- **Production Hardening**: Prometheus metrics (`/metrics` server), LLM rate-limit + circuit breaker, multilingual language detection (en/es/fr/de/it/pt), optional embeddings-based headline/body alignment, and a pluggable memory/file cache backend.
- **Tested**: 124 `node:test` tests (unit + integration + labeled eval corpus),
  passing under both `tsx` and the compiled `dist/`.

## Quick Start

```bash
npm install
npm run build

# Analyze an article from a URL
node dist/scripts/analyze.js --url "https://example.com/article"

# Analyze from raw text
node dist/scripts/analyze.js --text "You won't believe what happened next!"

# Analyze from a file (JSON or plain text)
node dist/scripts/analyze.js --file ./article.txt

# Output as text summary
node dist/scripts/analyze.js --headline "..." --body "..." --format text

# Run the Prometheus metrics server
npm run metrics -- --port 9100   # or: node dist/scripts/metrics-server.js --port 9100
```

Run the test suite:

```bash
npm test            # via tsx (source)
npm run test:build  # against compiled dist/
```

## Architecture

```
Input -> Pre-Analysis Hook -> Router Agent (CoT dispatch)
  +-> clickbait_detector       (scan.patterns, analyze.text_stats, LLM)
  +-> fake_news_detector       (scan.patterns, structural heuristics, LLM)
  +-> source_credibility_analyzer (credibility.lookup, LLM)
  +-> sentiment_analyzer       (analyze.sentiment_lexicon, LLM)
  +-> fact_checker            (extract.claims, LLM)
  -> Scoring Engine -> Post-Analysis Hook -> Report
```

See `assets/diagrams/architecture.md` for the full system diagram and
`SKILL.md` for the complete skill-registry contract.

## Configuration

Configuration is managed via `config/default.json` with environment variable
overrides (`CFND_*`) and validated by `config/schema.json`. Key variables:

- `CFND_LLM_PROVIDER` - `openai` | `anthropic` | `none` (default `none`)
- `CFND_LLM_API_KEY` - API key for the chosen provider
- `CFND_LLM_MODEL` - model identifier
- `CFND_LLM_MAX_TOKENS_PER_RUN` - per-run token budget (0 = unlimited)
- `CFND_LOG_LEVEL` - `debug` | `info` | `warn` | `error`
- `CFND_OUTPUT_FORMAT` - `json` | `text` | `both`
- `CFND_PARALLEL_AGENTS` - run agents in parallel
- `CFND_URL_FETCHING` - enable URL content fetching
- `CFND_LLM_RATE_LIMIT_PER_MIN` - max LLM requests/minute (0 = unlimited)
- `CFND_LLM_CIRCUIT_BREAKER_THRESHOLD` - consecutive LLM failures to open the breaker (0 = off)
- `CFND_LLM_EMBEDDING_MODEL` - OpenAI embeddings model (empty = disabled)
- `CFND_CACHE_BACKEND` - `memory` | `file`
- `CFND_CACHE_DIR` - file cache directory

## Project Structure

```
SKILL.md                          # Skill-registry contract & schemas
PROJECT-detail.md                 # Mission, scope, design decisions
PROJECT-DEVELOPMENT-PHASE-TRACKING.md  # Phase tracker (100% complete)
DEVELOPMENT-TRACKING.md           # Working memory log
RESEARCH-PAPER-KNOWLEDGE-BRAIN.md  # Scientific grounding (20+ papers)
config/                           # Type-safe config + JSON schema
scripts/                          # pipeline, CLI, utils, ingestion, seed, setup
hooks/                            # pre/post-analysis + error handler
tools/                            # tool registry + tool definitions
evals/                            # node:test suite + fixtures + eval corpus
references/                       # domain knowledge & prompt templates
assets/                           # JSON schemas + system diagrams
agents/                           # sub-agent documentation
```

## Programmatic Use

```ts
import { loadConfig } from './config/index.js';
import { AnalysisPipeline } from './scripts/pipeline.js';

const pipeline = new AnalysisPipeline(loadConfig());
const result = await pipeline.analyze({ headline: '...', body: '...' });
console.log(result.riskLevel, result.classification, result.overallScore);
```

## License

MIT - see [LICENSE](LICENSE).
