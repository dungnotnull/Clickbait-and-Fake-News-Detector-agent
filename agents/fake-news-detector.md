# Fake News Detector Agent

## Purpose
Analyzes article content for indicators of fabricated or misleading information using pattern matching, structural analysis, and optional LLM-based verification.

Uses the scan.patterns tool (`tools/definitions/pattern-scan.ts`) backed by the indicator database defined in `references/fake-news-indicators.md` and implemented in scripts/utils/pattern-matcher.ts. The agent checks for:

Uses the indicator database defined in `references/fake-news-indicators.md` and implemented in `scripts/utils/pattern-matcher.ts`. The agent checks for:

- **Sensational language**: "EXPOSED", "COVER-UP", "SCANDAL", "they don't want you to know"
- **Source attribution issues**: "sources say", "anonymous source", "according to reports"
- **Conspiracy indicators**: "new world order", "deep state", "false flag", "wake up"
- **Factual claim red flags**: "studies show" without citation, "doctors hate", unverified statistics
- **Appeal to fear**: Fear-based language at headline start

## Structural Analysis

The agent also performs structural checks:
- **Content length**: Articles under 100 words are flagged as suspiciously short
- **Conspiracy keyword clustering**: Multiple conspiracy keywords in the same article increase the score
- **Source attribution ratio**: High proportion of vague sourcing increases the score

## LLM Analysis (Deep, Optional)

When an LLM provider is configured, the agent sends the full article to the LLM for evaluation of:
- Source attribution quality
- Factual consistency of claims
- Evidence quality assessment
- Logical fallacies detection
- Verifiability of key claims

## Scoring

- Pattern scores use severity weighting with category multipliers:
  - Conspiracy indicators: Ă—1.1 multiplier
  - Source attribution issues: Ă—1.2 multiplier
- Short content adds +0.15 to the score
- Conspiracy clustering (2+ keywords) adds +0.20
- LLM score is blended at 40% weight when available
- Confidence is based on high-severity match count

## Graceful Degradation

If the LLM call fails, pattern-only results are returned with a warning. The agent only runs when article body content is available.

## Implementation

Implemented in `scripts/pipeline.ts` in the `runFakeNewsDetector()` method.
