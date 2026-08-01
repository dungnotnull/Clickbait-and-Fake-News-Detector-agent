# SKILL.md — Clickbait & Fake News Detector Skill Registry

This document is the canonical registry and contract specification for the
**Clickbait & Fake News Detector** skill. It describes how the skill is
registered, resolved, executed, and validated, including the input/output
JSON schemas, the agent hierarchy, the tool registry, the lifecycle hooks,
and the configuration model.

> Status: production-grade, open-source. Deterministic core runs with **no
> LLM** (pattern-only mode); a configurable LLM layer deepens analysis when an
> API key is provided. Everything degrades gracefully.

---

## 1. Overview

The skill classifies a news article along two axes:

- **Clickbait** — does the headline overpromise / misrepresent the content?
- **Fake news** — does the body contain fabricated, unsourced, or manipulative
  content, and is the source credible?

It fuses a **rule-based pattern engine** (fast, deterministic, offline) with an
**optional LLM layer** (deep reasoning) using a weighted scoring engine, and
emits a single machine-readable report with a risk level, classification,
confidence interval, per-agent breakdown, evidence, and recommendations.

### Execution modes

| Mode          | Condition                                   | Behaviour                                   |
|---------------|---------------------------------------------|---------------------------------------------|
| `full`        | LLM available + token budget remaining + patterns present | Pattern + LLM, blended per agent      |
| `pattern_only`| No LLM (or budget exhausted) + patterns present | Rule-based analysis only                |
| `llm_only`    | LLM available + no patterns                 | LLM only (degraded)                         |
| `degraded`    | Neither available, or a fatal input error   | Error handler returns a partial, safe report |

---

## 2. Architecture

```
Input -> Pre-Analysis Hook -> Router (CoT dispatch)
  +-> clickbait_detector       (scan.patterns, analyze.text_stats, LLM)
  +-> fake_news_detector       (scan.patterns, structural heuristics, LLM)
  +-> source_credibility_analyzer (credibility.lookup, LLM)
  +-> sentiment_analyzer       (analyze.sentiment_lexicon, LLM)
  +-> fact_checker            (extract.claims, LLM)
  -> Scoring Engine -> Post-Analysis Hook -> Report
```

The router dispatches agents in parallel or sequentially based on content
availability and config flags (see `agents/router.md`). Agents invoke **tools**
through a registry rather than calling helpers directly.

---

## 3. Skill registration & resolution

The skill is composed of three registries that follow the same lifecycle:
**register -> resolve -> validate -> execute**.

### 3.1 Tool registry (`tools/`)

A `ToolRegistry` (`tools/registry.ts`) holds `ToolDefinition` objects keyed by a
dotted name. Each tool declares:

- `name` — unique identifier (e.g. `credibility.lookup`)
- `description` — human summary
- `parameters` — a JSON-Schema object used to validate inputs with **Ajv**
- `handler(params, ctx)` — sync or async function returning a `ToolResult`

Resolution & execution:
1. `registry.execute(name, params, ctx)` resolves the tool by name.
2. Parameters are validated against the compiled JSON schema.
3. On success the handler runs; on failure a non-OK `ToolResult` is returned
   (never throws to the caller).
4. `executeSync` exists for deterministic tools and rejects async handlers.

Built-in tools (`tools/index.ts`):

| Tool                     | Purpose                                                        | Async |
|--------------------------|----------------------------------------------------------------|-------|
| `fetch.url`              | Fetch a URL and extract headline/body from HTML                | yes   |
| `extract.claims`         | Extract factual-claim sentences from body text                 | no    |
| `credibility.lookup`     | Domain credibility tier lookup + TLD reputation                | no    |
| `scan.patterns`          | Run clickbait/fake-news pattern matching                        | no    |
| `analyze.readability`    | Flesch reading-ease + avg words/sentence                        | no    |
| `analyze.sentiment_lexicon` | Emotional / bias / us-vs-them counts                       | no    |
| `analyze.text_stats`     | Word/char counts, all-caps, excessive punctuation              | no    |
| `analyze.research_features` | Research-grounded linguistic features (curiosity gap, mismatch, sourcing, specificity) | no |
| `analyze.semantic_alignment` | Headline/body alignment via embeddings (lexical-overlap fallback) | yes |
| `detect.language`            | Stopword-ratio language detection (en/es/fr/de/it/pt) | no |
`createToolRegistry()` returns a registry pre-loaded with all built-ins;
custom tools can be added with `register()`.

### 3.2 Agent registry (conceptual)

Agents are not a runtime plugin registry; they are orchestrated by the
`AnalysisPipeline` (`scripts/pipeline.ts`) following the router rules in
`agents/router.md`. Each agent is a documented sub-skill (`agents/*.md`) and
maps to a scoring weight in `config.scoring.weights` and a feature flag in
`config.analysis`. Adding an agent = document it in `agents/`, implement its
`runXxxDetector` method, add a weight (sum must be 1.0), and add a flag.

### 3.3 Schema registry (`scripts/utils/schema-validator.ts`)

`SchemaValidator` loads JSON Schemas from `assets/schemas/` and compiles them
with Ajv (+ `ajv-formats`). It performs both hand-written field checks (clear
domain messages) and strict JSON-Schema validation, merging the error sets.

---

## 4. Execution contract

### 4.1 Input — `assets/schemas/article-input.json`

```jsonc
{
  "headline": "string",            // required, non-empty
  "body": "string",                // optional
  "url": "uri",                    // optional
  "sourceDomain": "string",        // optional
  "author": "string",              // optional
  "publishedDate": "date-time",    // optional
  "category": "politics|entertainment|health|science|technology|business|sports|world|local|opinion|other",
  "language": "string",            // optional, default "en"
  "metadata": "object",            // optional
  "html": "string"                 // optional, raw HTML to extract from
}
```

### 4.2 Output — `assets/schemas/analysis-result.json`

```jsonc
{
  "article": { "headline": "string", "url"?: "string", "sourceDomain"?: "string", "author"?: "string" },
  "overallScore": 0..1,
  "confidence": 0..1,
  "confidenceInterval"?: { "lower": 0..1, "upper": 0..1 },
  "riskLevel": "safe|suspicious|likely_clickbait|likely_fake_news|dangerous",
  "classification": "legitimate|clickbait|fake_news|clickbait_and_fake_news|uncertain",
  "timestamp": "date-time",
  "agents": [ { "name", "score", "confidence", "weight", "findings": [...], "metadata"? } ],
  "evidence": [ { "agent", "finding", "detail"? } ],
  "recommendations": [ "string" ],
  "analysisMode": "full|pattern_only|llm_only|degraded",
  "processingTimeMs": "number",
  "tokenUsage"?: { "totalTokens", "budget", "remaining", "exhausted" },
  "toolsAvailable"?: [ "string" ]
}
```

A `Finding` is:
```jsonc
{ "category": "string", "description": "string", "severity": "low|medium|high", "evidence"?: "string", "location"?: { "start": int, "end": int } }
```

---

## 5. Scoring

`overallScore = sum(agent.score * agent.weight * agent.confidence) / sum(agent.weight)`

Risk thresholds (configurable in `config.scoring.thresholds`):

| Score range        | Risk level          |
|--------------------|---------------------|
| `< safe`           | `safe`              |
| `< suspicious`     | `suspicious`        |
| `< likelyClickbait`| `likely_clickbait`  |
| `< likelyFakeNews` | `likely_fake_news`  |
| `>= likelyFakeNews`| `dangerous`         |

Classification combines the clickbait and fake-news agent scores against the
thresholds; `confidence < 0.4` yields `uncertain`.

---

## 6. Hooks (`hooks/`)

| Hook          | File               | Fires            | Responsibility                                   |
|---------------|--------------------|------------------|--------------------------------------------------|
| Pre-analysis  | `pre-analysis.ts`  | Before agents    | Validate input, normalize, collect metadata       |
| Post-analysis | `post-analysis.ts` | After scoring    | Aggregate evidence, tune recommendations, satire note |
| Error handler | `error-handler.ts` | On fatal error   | Log, return a safe partial `degraded` report      |

Hooks are toggled by `config.hooks.*`.

---

## 7. Configuration (`config/`)

Type-safe config loaded from `config/default.json`, overridden by `CFND_*`
environment variables, and validated by `config/schema.json` (Ajv) plus
in-code checks (`validateConfig`). Key knobs:

- `llm.*` — provider (`openai`/`anthropic`/`none`), model, temperature, retries,
  and **`maxTokensPerRun`** (per-run LLM token budget; 0 = unlimited).
- `analysis.*` — which agents run, parallelism, length limits.
- `scoring.*` — weights (must sum to 1.0), thresholds, confidence interval.
- `features.*` — URL fetching, parallel processing, caching.

---

## 7b. Research grounding (`RESEARCH-PAPER-KNOWLEDGE-BRAIN.md`)

Every deterministic heuristic is traceable to a published result. The
`analyze.research_features` tool (backed by `scripts/utils/research-features.ts`)
implements signals from 20+ peer-reviewed papers (Potthast 2016, Chakraborty
2016, Chen 2015, Horne & Adali 2017, Rashkin 2017, Wang 2017, Thorne 2018,
Popat 2018, Pennycook & Rand 2019, et al.), including forward-reference
(curiosity gap), reader address, question teaser, headline-body overlap/stance
proxy, vague quantifiers, named-source ratio, specificity markers, and lexical
diversity. Findings carry an `axis` (`clickbait` | `fake_news`) and a research-
justified `delta`, applied conservatively and additively so the deterministic
floor stays stable.

---

## 7c. Result caching (`scripts/utils/result-cache.ts`)

When `features.caching` is enabled, the pipeline caches results by a SHA-256
content hash of the article input with a `cacheTtlMs` TTL. Repeated identical
analyses (common in batch ingestion) return a cached copy flagged
`fromCache: true` instead of recomputing, closing the previously-unused caching
config and bounding redundant work per run.

---

## 7d. Production hardening

These subsystems make the skill safe to run as a shared service:

- **Metrics** (`scripts/utils/metrics.ts`): in-process counters/gauges/histograms
  exposed in Prometheus text format. The standalone `scripts/metrics-server.ts`
  serves `/metrics` and `/healthz` (npm scripts `metrics` / `metrics:build`).
  Tracks analyses, cache hits/misses, LLM calls/failures, circuit-breaker opens,
  per-agent + analysis latency, tokens/run, classification & risk distribution.
- **Rate limiter + circuit breaker** (`scripts/utils/rate-limiter.ts`): token-bucket
  LLM rate limiting (`llm.rateLimitPerMinute`) and a closed/open/half-open circuit
  breaker (`llm.circuitBreakerThreshold`, `llm.circuitBreakerResetMs`) that blocks
  failing LLM endpoints and auto-probes recovery.
- **Language awareness** (`scripts/utils/language-detector.ts`): stopword-ratio
  detection for en/es/fr/de/it/pt; the detected language drives the multilingual
  sentiment lexicon (`analyze.sentiment_lexicon` accepts `language`).
- **Embeddings alignment** (`scripts/utils/embeddings.ts` +
  `analyze.semantic_alignment`): optional OpenAI-compatible embeddings compute
  headline/body cosine similarity; falls back to lexical overlap when no
  `llm.embeddingModel` is configured. Used (off by default) by the fake-news agent
  to flag semantic mismatch.
- **Pluggable cache backend** (`scripts/utils/result-cache.ts`): `memory` or `file`
  backend (`features.cacheBackend`, `features.cacheDir`) so batch ingestion can share
  results across processes.

---

## 8. Token & context-window management

- LLM prompts cap the body preview at 2000 characters (`buildLlmPrompt`).
- `TokenBudget` (`scripts/utils/token-budget.ts`) tracks cumulative token spend
  across all agents in a run. Once `maxTokensPerRun` is exhausted, remaining
  agents silently fall back to pattern-only mode and the run still completes.
- Per-call token counts are recorded in `agent.metadata.llmTokensUsed` and the
  run total is reported in `result.tokenUsage`.

---

## 9. Domain knowledge (`references/`)

Grounding material for the pattern engine and LLM prompts:

- `clickbait-patterns.md` — clickbait taxonomy
- `fake-news-indicators.md` — fabrication indicators
- `credibility-sources.md` — source tier methodology
- `prompt-templates.md` — LLM prompt base templates
- `domain-knowledge.md` — information-disorder framework & verification principles

These are documentation/grounding; the executable patterns live in
`scripts/utils/pattern-matcher.ts` and the source tiers in
`scripts/utils/source-registry.ts`.

---

## 10. CLI & programmatic use

```bash
# CLI
node dist/scripts/analyze.js --url "https://example.com/a"
node dist/scripts/analyze.js --headline "..." --body "..."
node dist/scripts/analyze.js --file article.json --format text
```

```ts
import { loadConfig } from './config/index.js';
import { AnalysisPipeline } from './scripts/pipeline.js';

const pipeline = new AnalysisPipeline(loadConfig());
const result = await pipeline.analyze({ headline: '...', body: '...' });
```

---

## 11. Validation & testing

- `npm run typecheck` — strict TypeScript.
- `npm test` — 75 tests via `node:test` (config, pattern-matcher, scoring,
  text-processor, source-registry, token-budget, tools, schema-validator,
  pipeline, eval corpus).
- `npm run test:build` — same suite against the compiled `dist/`.
- `npm run build` — compile + copy static assets into `dist/`.

---

## 12. Project layout

```
SKILL.md                 # this file
config/                  # type-safe config + JSON schema
scripts/                 # pipeline, CLI, utils (pattern-matcher, scoring, llm-client,
                         #   text-processor, source-registry, token-budget, schema-validator)
hooks/                   # pre/post-analysis + error handler
tools/                   # tool registry + definitions
evals/                   # node:test suite + fixtures/eval-corpus
references/              # domain knowledge & prompt templates
assets/                  # JSON schemas + diagrams
agents/                  # sub-agent documentation
```

## License

MIT — see [LICENSE](LICENSE).
