# System Architecture

## High-Level Data Flow

```
                    ┌──────────────────────────────────────────────────────┐
                    │                  Input Layer                          │
                    │  URL  │  Raw Text  │  File  │  Structured JSON       │
                    └────────────────────────┬─────────────────────────────┘
                                             │
                                             ▼
                    ┌────────────────────────────────────────┐
                    │         Pre-Analysis Hook               │
                    │  (validation, normalization, metadata)  │
                    └────────────────────────┬───────────────┘
                                             │
                                             ▼
                    ┌────────────────────────────────────────┐
                    │         Router Agent                    │
                    │  (chain-of-thought dispatch based on   │
                    │   article characteristics & config)     │
                    └──────┬─────────┬─────────┬─────────────┘
                           │         │         │
              ┌────────────┼─────────┼─────────┼────────────┐
              │            │         │         │            │
              ▼            ▼         ▼         ▼            ▼
         ┌────────┐ ┌──────────┐ ┌────────┐ ┌─────────┐ ┌────────┐
         │Clickbait│ │Fake News │ │Source  │ │Sentiment│ │Fact    │
         │Detector │ │Detector  │ │Cred.   │ │Analyzer │ │Checker │
         └────┬───┘ └────┬─────┘ └───┬────┘ └────┬────┘ └───┬────┘
              │          │           │           │           │
              │     Each agent runs pattern matching + LLM   │
              │     analysis with graceful fallback          │
              │          │           │           │           │
              └──────────┴─────┬─────┴───────────┴───────────┘
                               │
                               ▼
                    ┌────────────────────────────────────────┐
                    │         Scoring Engine                  │
                    │  (weighted combination, confidence      │
                    │   intervals, risk classification)        │
                    └────────────────────────┬───────────────┘
                                             │
                                             ▼
                    ┌────────────────────────────────────────┐
                    │         Post-Analysis Hook              │
                    │  (evidence aggregation, recommendations)│
                    └────────────────────────┬───────────────┘
                                             │
                                             ▼
                    ┌────────────────────────────────────────┐
                    │         Output Layer                    │
                    │     JSON Report  │  Text Summary        │
                    └────────────────────────────────────────┘
```

## Agent Pipeline Detail

### Router Agent
The router examines the article and determines which agents to invoke based on:
- Available content (headline-only vs. full article)
- Configuration flags (which detectors are enabled)
- Article characteristics (has URL? has author? has body?)

It uses a chain-of-thought process to decide the optimal analysis path.

### Clickbait Detector Agent
**Pattern Matching (fast, no LLM):**
- Curiosity gap phrases ("You won't believe...", "What happens next...")
- Emotional amplifiers ("SHOCKING", "OUTRAGEOUS")
- Numbered list hooks ("10 things...", "5 reasons...")
- Question headlines that withhold answers
- Exaggeration markers

**LLM Analysis (deep, optional):**
- Headline-vs-body alignment
- Emotional manipulation techniques
- Curiosity gap exploitation

### Fake News Detector Agent
**Pattern Matching:**
- Sensational language markers
- All-caps emphasis
- Excessive punctuation (!!!, ???)
- Conspiracy keyword detection
- Unsupported claims indicators

**LLM Analysis:**
- Logical consistency of claims
- Evidence quality assessment
- Source attribution analysis

### Source Credibility Agent
- Domain reputation lookup (known credible, known fake, unknown)
- Author verification
- Publication date sanity check
- URL structure analysis (satire indicators, TLD reputation)

### Sentiment Analyzer Agent
- Emotional tone classification (anger, fear, outrage, joy)
- Bias detection (political, commercial)
- Manipulation technique identification
- Sentiment extreme detection

### Fact Checker Agent
- Claim extraction from body text
- Verifiable statement identification
- Cross-reference suggestions
- Evidence requirement flagging

## Scoring Engine

```
overallScore = Σ(agent.score × agent.weight × agent.confidence)

Risk Level Classification:
  score < 0.20         → safe
  0.20 ≤ score < 0.40  → suspicious
  0.40 ≤ score < 0.60  → likely_clickbait
  0.60 ≤ score < 0.75  → likely_fake_news
  score ≥ 0.75         → dangerous

Classification:
  clickbait_score high, fakenews_score low  → clickbait
  fakenews_score high, clickbait_score low  → fake_news
  both high                                  → clickbait_and_fake_news
  both low                                   → legitimate
  uncertain                                  → uncertain
```

## Graceful Degradation

```
LLM Available + Patterns Available → Full Analysis (highest accuracy)
LLM Unavailable + Patterns Available → Pattern-Only Analysis (degraded)
LLM Available + No Patterns → LLM-Only Analysis (degraded)
Neither Available → Return Error with Partial Results
```

## Hook Lifecycle

```
1. Pre-Analysis Hook fires
   - Validates input
   - Normalizes text
   - Extracts metadata
   - Can abort analysis if input is invalid

2. Agents execute (parallel or sequential)

3. Post-Analysis Hook fires
   - Aggregates evidence
   - Generates recommendations
   - Formats output
   - Can modify final report

4. Error Handler Hook fires (on any error)
   - Logs error with context
   - Returns partial results if available
   - Escalates if critical
```

## Tool Registry

Agents do not call helper functions directly. Instead each agent receives a
`ToolContext` and invokes deterministic **tools** through a `ToolRegistry`
(`tools/registry.ts`) with Ajv-validated parameters:

- `fetch.url` - fetch a URL and extract headline/body from HTML
- `scan.patterns` - run clickbait/fake-news pattern matching
- `credibility.lookup` - domain credibility tier + TLD reputation
- `extract.claims` - extract factual-claim sentences
- `analyze.text_stats` - all-caps / excessive punctuation / counts
- `analyze.sentiment_lexicon` - emotional / bias / us-vs-them counts
- `analyze.readability` - Flesch reading-ease
- `analyze.research_features` - research-grounded linguistic features (see RESEARCH-PAPER-KNOWLEDGE-BRAIN.md)

This modular skill-registry pattern keeps the analysis surface discoverable
and testable, and lets agents be reconfigured without touching the pipeline.

## Result Cache

A `ResultCache` (`scripts/utils/result-cache.ts`) optionally stores analysis
results keyed by a SHA-256 content hash of the article input with a TTL
(`features.cacheTtlMs`). When `features.caching` is on, repeated identical
analyses return `fromCache: true` without recomputing — useful for batch
ingestion of the same feed.

## Token & Context-Window Budget

A `TokenBudget` (`scripts/utils/token-budget.ts`) tracks cumulative LLM token
spend per analysis run. Prompts cap the body preview at 2000 characters. Once
`llm.maxTokensPerRun` is exhausted, remaining agents fall back to pattern-only
mode and the run still completes. Run totals are reported in
`result.tokenUsage`; per-call usage in `agent.metadata.llmTokensUsed`.

## Production Hardening

- **Metrics** (`scripts/utils/metrics.ts`, `scripts/metrics-server.ts`): counters,
  gauges, and histograms exposed in Prometheus text format at `/metrics`.
- **Rate limiter + circuit breaker** (`scripts/utils/rate-limiter.ts`): token-bucket
  LLM rate limiting and a closed/open/half-open circuit breaker protecting the LLM endpoint.
- **Language detection** (`scripts/utils/language-detector.ts`): stopword-ratio
  scoring for en/es/fr/de/it/pt; drives the multilingual sentiment lexicon.
- **Embeddings alignment** (`scripts/utils/embeddings.ts`, `analyze.semantic_alignment`):
  optional OpenAI embeddings for headline/body cosine similarity (lexical fallback).
- **Cache backends** (`scripts/utils/result-cache.ts`): memory or file backend,
  shareable across processes for batch ingestion.

