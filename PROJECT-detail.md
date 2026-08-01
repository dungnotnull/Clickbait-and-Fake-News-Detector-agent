# PROJECT-detail.md — Clickbait & Fake News Detector

## 1. Mission

Deliver a **production-grade, open-source skill** that detects clickbait
headlines and fake-news articles in news content. The skill must be:

- **Deterministic-first**: a full, accurate rule-based core that runs offline
  with no LLM, so it works in CI, air-gapped, and zero-cost environments.
- **LLM-augmented**: deepens analysis when an OpenAI/Anthropic key is provided,
  with graceful fallback when calls fail or the token budget is exhausted.
- **Bulletproof**: strict TypeScript, no stubs/placeholders, real tests,
  validated I/O schemas, structured logging, and graceful degradation.

## 2. Scope

In scope:
- Headline + body analysis for clickbait and fake-news signals.
- Source credibility tiering (known domains + TLD heuristics).
- Sentiment / manipulation / bias detection.
- Factual-claim extraction and evidence-quality scoring.
- Weighted multi-agent scoring with risk classification + confidence intervals.
- CLI (URL/text/file input) and programmatic API.
- A tool registry agents invoke dynamically, with JSON-schema validation.
- Lifecycle hooks, type-safe config, evals/corpus, and full docs.

Out of scope (per task instructions):
- Git operations/flows.
- Actual model pulling or model training.
- Infrastructure provisioning.

## 3. Architecture summary

- **Router** (`scripts/pipeline.ts`) dispatches 5 agents based on content +
  config + token budget, in parallel or sequentially.
- **Agents** each run deterministic **tools** via the `ToolRegistry` then an
  optional LLM step; results blend pattern + LLM scores.
- **Scoring Engine** combines weighted, confidence-adjusted agent scores into
  an overall score, risk level, and classification.
- **Hooks** (pre/post/error) manage lifecycle, evidence aggregation, and safe
  degraded results.
- **Tool Registry** (`tools/`) centralises deterministic capabilities with Ajv
  parameter validation.
- **Config** (`config/`) is type-safe, env-overridable, and schema-validated.
- **Source registry** (`scripts/utils/source-registry.ts`) is the single source
  of truth for domain tiers (shared with the seeder).

## 4. Quality gates

- `npm run typecheck` — strict TS, zero errors.
- `npm test` — 75 tests pass (tsx).
- `npm run test:build` — 75 tests pass (compiled `dist/`).
- `npm run build` — compiles + copies static assets into `dist/`.
- No `TODO`/`FIXME`/stub/placeholder code (verified by grep).

## 5. Key design decisions

- **Dual detection mode**: pattern-only as a floor, LLM as a bonus — never a hard
  dependency.
- **Token budget**: per-run `maxTokensPerRun` prevents runaway cost; exhausted
  agents degrade to pattern-only transparently.
- **Centralised lexicons & source lists**: one source of truth, no duplication
  between pipeline and seeder.
- **Skill-registry tools**: agents invoke schema-validated tools instead of
  helpers, for modularity and testability.
- **Graceful degradation everywhere**: tool failures, LLM failures, URL fetch
  failures, and validation errors all produce a safe, explainable result rather
  than crashing.
