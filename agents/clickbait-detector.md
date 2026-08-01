# Clickbait Detector Agent

## Purpose
Analyzes article headlines for clickbait techniques using a dual approach: fast rule-based pattern matching and optional deep LLM-based analysis.

Uses the scan.patterns tool (`tools/definitions/pattern-scan.ts`) backed by the pattern database defined in `references/clickbait-patterns.md` and implemented in scripts/utils/pattern-matcher.ts. All-caps and excessive-punctuation heuristics run via the `analyze.text_stats` tool. The agent checks for:

Uses the pattern database defined in `references/clickbait-patterns.md` and implemented in `scripts/utils/pattern-matcher.ts`. The agent checks for:

- **Curiosity gaps**: Phrases that withhold key information ("You won't believe...", "What happened next...")
- **Emotional amplification**: Extreme emotional language ("SHOCKING", "OUTRAGEOUS", "BOMBSHELL")
- **Numbered list hooks**: Listicle format ("10 things...", "5 reasons...")
- **Question teasers**: Questions with withheld answers
- **Exaggeration**: Overstated significance ("best ever", "changed everything")
- **Urgency/FOMO**: Artificial time pressure ("before it's too late", "going viral")
- **Vague references**: Vague pronouns instead of specifics ("this man", "this celebrity")
- **All-caps detection**: Headlines predominantly in uppercase
- **Excessive punctuation**: Multiple exclamation marks or question marks

## LLM Analysis (Deep, Optional)

When an LLM provider is configured, the agent sends the headline and body to the LLM with a specialized prompt (from `references/prompt-templates.md`) that asks it to evaluate:

- Curiosity gap exploitation
- Emotional manipulation techniques
- Headline-body alignment (does the body deliver on the headline's promise?)
- Exaggeration relative to actual content

## Scoring

- Pattern score is calculated from matched patterns with severity weighting
- LLM score is blended with pattern score (40% LLM, 60% pattern when LLM is available)
- Density factor increases score when many patterns match in a short headline
- Final score is clamped to [0, 1]
- Confidence is based on number of matches: 3+ = 0.9, 2 = 0.75, 1 = 0.6

## Graceful Degradation

If the LLM call fails, the agent returns pattern-only results with a warning log. The analysis continues with reduced confidence.

## Implementation

Implemented in `scripts/pipeline.ts` in the `runClickbaitDetector()` method.
