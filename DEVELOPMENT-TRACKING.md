# DEVELOPMENT-TRACKING.md

> Working memory log for the Clickbait & Fake News Detector upgrade.

## Context
Upgraded an existing (broken) multi-agent clickbait/fake-news skill to a
production-grade, open-source standard.

## State at handover
- Baseline did NOT compile (TS errors in config DeepPartial, analyze.getConfig,
  unused vars). Fixed.
- No SKILL.md, no tools/, no evals/, no tracking docs, ajv dep unused. All added.
- Source tier lists were duplicated in pipeline + seed. Centralised into
  `scripts/utils/source-registry.ts`.

## Key changes made
1. `config/index.ts`: introduced `DeepPartial`, clean env overrides, added
   `llm.maxTokensPerRun`; updated `config/default.json` + `config/schema.json`.
2. `scripts/utils/source-registry.ts` (new): single source of truth for domain
   tiers + TLD reputation; `lookupSource` / `detailedLookup` / stats.
3. `scripts/utils/token-budget.ts` (new): per-run token budget tracking.
4. `tools/` (new): `types.ts`, `registry.ts` (Ajv-validated), 7 tool
   definitions, `index.ts` factory. Wired into pipeline.
5. `scripts/pipeline.ts`: refactored agents to invoke tools via `ToolRegistry`,
   integrated `TokenBudget`, added `tokenUsage`/`confidenceInterval`/
   `toolsAvailable` to results.
6. `scripts/utils/schema-validator.ts`: integrated Ajv (+formats), reading
   errors from the compiled validator function (fixed `ajv.errors` bug).
7. `scripts/types.ts`: added `TokenUsage`, `ConfidenceInterval`, optional
   result fields.
8. `assets/schemas/analysis-result.json`: extended schema.
9. `evals/` (new): 10 test files + fixtures + labeled corpus = 75 tests.
10. `scripts/copy-assets.mjs` (new): build step copies JSON assets to `dist/`.
11. `scripts/seed.ts`: uses `source-registry` (removed duplication).
12. Docs: `SKILL.md`, `PROJECT-detail.md`,
    `PROJECT-DEVELOPMENT-PHASE-TRACKING.md`, updated `README`, `architecture.md`,
    agent docs.

## Pitfalls encountered & fixed
- PowerShell `Set-Content -Encoding utf8` writes a BOM; JSON.parse rejects it.
  Stripped BOM from all .ts/.json via a node pass.
- Ajv v8 stores validation errors on the compiled `ValidateFunction`, not on
  `ajv.errors` after calling a compiled validator. Fixed in both
  `tools/registry.ts` and `schema-validator.ts`.
- PowerShell double-quoted strings mangle backticks (escape char) and
  `${}`/`\a`. Authored doc-fix scripts as `.mjs` via single-quoted here-strings.

## Verification
- `npm run typecheck` -> 0 errors.
- `npm run build` -> compiles + copies assets; built CLI runs.
- `npm test` -> 75/75 pass (tsx).
- `npm run test:build` -> 75/75 pass (compiled).
- Grep for TODO/FIXME/stub/placeholder in source -> none.

## Run commands
```bash
npm install
npm run build
npm test
node dist/scripts/analyze.js --headline "You won't believe this!" --format text
```

## Second-pass upgrades (research + production hardening)
- Created `RESEARCH-PAPER-KNOWLEDGE-BRAIN.md` mapping 20+ peer-reviewed papers
  (Potthast 2016, Chakraborty 2016, Chen 2015, Biyani 2016, Horne & Adali 2017,
  Rashkin 2017, Shu 2017, Wang 2017, Perez-Rosas 2018, Rubin 2015, Thorne 2018,
  Riedel 2017, Popat 2018, Mitra 2015, Vosoughi 2018, Lazer 2018, Wardle 2017,
  Zimdars 2016, Allcott & Gentzkow 2017, Ferrara 2017, Tacchini 2017,
  Pennycook & Rand 2019, Bakir & McStay 2017, Jin 2014, Conroy 2015) to concrete
  code features.
- Added `scripts/utils/research-features.ts` + the `analyze.research_features`
  tool (8 research-grounded signals with axis + delta) wired into the clickbait
  and fake-news agents; named-source support can reduce fake-news risk.
- Wired the previously-unused `features.caching`/`cacheTtlMs` config via a new
  `scripts/utils/result-cache.ts` (SHA-256 content key, TTL, `fromCache` flag);
  extended `AnalysisResult` + the analysis-result JSON schema with `fromCache`.
- Tests grew from 75 -> 93 (added research-features + result-cache suites).

## Verification (second pass)
- `npm run typecheck` -> 0 errors
- `npm run build` -> compiles + copies assets
- `npm test` -> 93/93 pass (tsx)
- `npm run test:build` -> 93/93 pass (compiled)


## Third-pass upgrades (production hardening)
- Metrics & observability: `scripts/utils/metrics.ts` (counters/gauges/
  histograms + Prometheus text format) and `scripts/metrics-server.ts`
  serving /metrics and /healthz. Wired into pipeline, cache, and LLM client.
- LLM resilience: `scripts/utils/rate-limiter.ts` token-bucket rate limiter
  and closed/open/half-open circuit breaker, integrated into LlmClient
  (config: rateLimitPerMinute, circuitBreakerThreshold, circuitBreakerResetMs).
- Multilingual: `scripts/utils/language-detector.ts` (en/es/fr/de/it/pt
  stopword-ratio) + extended sentiment lexicons + detect.language tool;
  detected language drives the sentiment agent.
- Embeddings alignment: `scripts/utils/embeddings.ts` (OpenAI embeddings)
  + `analyze.semantic_alignment` tool (lexical-overlap fallback); wired into
  the fake-news agent behind llm.embeddingModel (default empty = off).
- Pluggable cache backend: memory + file backends (`features.cacheBackend`,
  `features.cacheDir`) via ResultCache.fromConfig, enabling cross-process
  shared caching for batch ingestion.
- Config expanded: llm.rateLimitPerMinute, circuitBreaker*,
  embeddingModel/embeddingDimensions, features.cacheBackend/cacheDir +
  CFND_* env overrides + .env.example.
- Tests grew 93 -> 124 (metrics, rate-limiter, language-detector,
  production-features suites).

## Verification (third pass)
- `npm run typecheck` -> 0 errors
- `npm run build` -> compiles + copies assets; metrics-server built
- `npm test` -> 124/124 pass (tsx)
- `npm run test:build` -> 124/124 pass (compiled)
- metrics-server smoke: GET /metrics -> HTTP 200
