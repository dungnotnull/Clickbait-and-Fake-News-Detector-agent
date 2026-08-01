# Fact Checker Agent

## Purpose
Extracts factual claims from the article body, evaluates their verifiability, and checks for evidence quality issues.

The agent uses the extract.claims tool (`tools/definitions/claim-extractor.ts`), which wraps TextProcessor.extractClaims() to identify sentences containing factual claims by looking for:

The agent uses `TextProcessor.extractClaims()` to identify sentences containing factual claims by looking for:
- Attribution verbs: said, stated, claimed, reported, announced, declared, confirmed
- Evidence phrases: according to, based on, data shows, study found
- Statistics: "N% of people...", "$X billion"
- Quantitative changes: "increased by N", "rose N%"

## Vague Sourcing Detection

Checks extracted claims for vague source patterns:
- "sources said"
- "according to reports/sources"
- "it is said"
- "rumor"

Claims with vague sourcing add +0.15 per claim to the score (high severity).

## Unsourced Statistics Detection

Identifies claims containing statistics like "N% of people/voters/Americans" without clear sourcing. Each adds +0.10 (medium severity).

## Poor Source Ratio

If more than 50% of claims rely on vague sourcing, an additional +0.15 is added (high severity finding).

## Excessive Hedging Detection

Counts hedging words (allegedly, reportedly, supposedly, apparently, purportedly, presumably). 3+ instances: +0.10 (medium severity).

## No Claims Detection

If no verifiable claims are found in the body, the article is flagged with a medium severity finding and receives a base score of 0.30.

## LLM Analysis (Optional)

When an LLM is available, the agent sends the article for:
- Claim extraction and classification
- Verifiability assessment
- Evidence quality evaluation
- Misleading statistics identification
- Out-of-context quote detection

The LLM score is blended at 40% weight.

## Implementation

Implemented in `scripts/pipeline.ts` in the `runFactChecker()` method. Claim extraction is in `scripts/utils/text-processor.ts`.
