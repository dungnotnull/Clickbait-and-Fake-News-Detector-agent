# Sentiment Analyzer Agent

## Purpose
Analyzes the emotional content of the article for manipulation techniques, bias indicators, and us-vs-them framing.

Emotional, bias, and us-vs-them counting is delegated to the `analyze.sentiment_lexicon` tool (`tools/definitions/sentiment-lexicon.ts`), which centralises the lexicons. The tool checks for emotional words across four categories:

The agent checks for emotional words across four categories:

| Emotion | Example Words |
|---------|--------------|
| Anger | outrage, furious, disgusting, despicable, appalling |
| Fear | terrifying, danger, threat, crisis, panic, alarm |
| Outrage | scandal, exposed, busted, caught, slammed, destroyed |
| Joy | amazing, incredible, wonderful, fantastic, thrilled |

Scoring:
- 5+ emotional words: +0.50 to score (high severity finding)
- 3-4 emotional words: +0.30 (medium severity)
- 1-2 emotional words: +0.10 (low)

The dominant emotion is recorded in metadata.

## Political Bias Detection

Checks for bias indicators from both sides:

| Bias | Example Indicators |
|------|-------------------|
| Left-leaning | progressive, activists demand, systemic, right-wing |
| Right-leaning | patriot, freedom, woke, cancel culture, liberal agenda |

2+ indicators from either side: +0.20 to score (medium severity finding).

## Us-vs-Them Framing

Detects us-vs-them language patterns (we/us/our vs. they/them/their). 2+ instances: +0.15 to score.

## LLM Analysis (Optional)

When an LLM is available and body content exists, the agent sends the article for evaluation of:
- Emotional tone classification
- Emotional intensity
- Manipulation techniques (guilt-tripping, fear-mongering, outrage-baiting)
- Framing analysis
- Commercial bias

The LLM score is blended at 40% weight.

## Scoring

All scores are accumulated and clamped to [0, 1]. The agent runs for both headline-only and full article inputs, though LLM analysis requires body content.

## Implementation

Implemented in `scripts/pipeline.ts` in the `runSentimentAnalyzer()` method.
