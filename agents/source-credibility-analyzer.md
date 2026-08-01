# Source Credibility Analyzer Agent

## Purpose
Evaluates the credibility of the news source by checking the domain against known credibility tier lists, analyzing TLD reputation, and assessing metadata completeness. It delegates the lookup to the `credibility.lookup` tool, which is backed by the centralized `source-registry`.

## Domain Reputation Lookup

The agent calls the `credibility.lookup` tool (`tools/definitions/credibility-lookup.ts`), which queries `scripts/utils/source-registry.ts` — the **single source of truth** shared with the seeding script — against five lists defined in `references/credibility-sources.md`:

| List | Base Risk Score | Confidence | Description |
|------|----------------|------------|-------------|
| Tier 1 (high credibility) | 0.10 | 0.90 | Reuters, AP, BBC, NYT, etc. |
| Tier 2 (moderate credibility) | 0.40 | 0.80 | CNN, Fox, MSNBC, etc. |
| Tier 3 (low credibility) | 0.70 | 0.85 | TMZ, Infowars, Breitbart, etc. |
| Disinformation sources | 0.90 | 0.95 | Known fake news domains |
| Satire sources | 0.30 | 0.90 | The Onion, Babylon Bee, etc. |

Unknown domains receive a neutral base score of 0.50 with low confidence (0.40).

## TLD Reputation Analysis

For unknown domains, the lookup applies a top-level-domain adjustment:
- `.gov`, `.edu`, `.mil`: -0.20 (trusted)
- `.xyz`, `.top`, `.gq`, `.tk`, `.ml`, `.cf`, `.ga`: +0.20 (frequently abused)

## Metadata Checks

- **No author attribution**: +0.10 to risk score
- **Author present**: neutral

## LLM Analysis (Optional)

When an LLM is available and the token budget remains, the agent asks it to evaluate domain reputation, author credibility, publication transparency, and URL legitimacy. The LLM score is blended at 30% weight (lower than other agents since the tier lookup is highly reliable for known domains).

## Satire Detection

If the domain is found in the satire list, the result is flagged with `metadata.isSatire = true`. This doesn't mean the article is fake news — it's satire, a different category. The post-analysis hook uses this flag to add appropriate recommendations.

## Graceful Degradation

Pattern matching (domain lookup) is always available. If the `credibility.lookup` tool returns an error, the agent falls back to a neutral unknown-source assessment. LLM analysis is a bonus that can fail without affecting the core credibility assessment.

## Implementation

Implemented in `scripts/pipeline.ts` in the `runSourceCredibilityAnalyzer()` method, calling the `credibility.lookup` tool. The domain tier lists live in `scripts/utils/source-registry.ts`.
