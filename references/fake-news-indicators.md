# Fake News Indicators

This document defines the comprehensive taxonomy of fake news indicators used by the Fake News Detector Agent.

## Table of Contents
1. [Sensational Language](#sensational-language)
2. [Source Attribution Issues](#source-attribution-issues)
3. [Conspiracy Indicators](#conspiracy-indicators)
4. [Factual Claim Red Flags](#factual-claim-red-flags)
5. [Structural Indicators](#structural-indicators)
6. [Linguistic Indicators](#linguistic-indicators)
7. [Temporal Indicators](#temporal-indicators)
8. [Visual Content Indicators](#visual-content-indicators)
9. [Scoring Guide](#scoring-guide)

---

## Sensational Language

Language that prioritizes emotional impact over factual accuracy.

| Indicator | Regex | Severity | Score |
|-----------|-------|----------|-------|
| "BREAKING" overuse | `breaking(?:\s*news)?` | medium | 0.45 |
| All-caps headline | `^[A-Z\s!?.]{20,}$` | medium | 0.50 |
| Excessive punctuation | `[!?]{3,}` | medium | 0.45 |
| "EXPOSED" | `exposed` | high | 0.65 |
| "REVEALED" | `revealed` | medium | 0.40 |
| "COVER-UP" | `cover.?up` | high | 0.65 |
| "SCANDAL" | `\bscandal\b` | medium | 0.45 |
| "LEAKED" | `leaked` | medium | 0.45 |
| "CONFIRMED" | `confirmed` | low | 0.30 |
| "TRUTH" (capitalized) | `\bTRUTH\b` | medium | 0.50 |
| "They don't want you to know" | `they\s*don'?t\s*want\s*you\s*to\s*know` | high | 0.75 |
| "Mainstream media won't" | `mainstream\s*media\s*won'?t` | high | 0.70 |

## Source Attribution Issues

Problems with how information is sourced within the article.

| Indicator | Regex | Severity | Score |
|-----------|-------|----------|-------|
| "Sources say" without specifics | `sources\s*say` | medium | 0.55 |
| "Some people" | `some\s*people\s*(?:say\|think\|believe)` | medium | 0.50 |
| "Many experts" without names | `many\s*experts` | medium | 0.50 |
| "Anonymous source" | `anonymous\s*source` | medium | 0.45 |
| "According to reports" | `according\s*to\s*reports` | medium | 0.50 |
| "Rumor has it" | `rumor\s*has\s*it` | high | 0.60 |
| "Word on the street" | `word\s*on\s*the\s*street` | high | 0.60 |
| "Insiders say" | `insiders?\s*say` | medium | 0.50 |
| No named sources | (detected via LLM) | high | 0.65 |
| "Unconfirmed reports" | `unconfirmed\s*reports` | high | 0.60 |

## Conspiracy Indicators

Language and patterns associated with conspiracy theories.

| Indicator | Regex | Severity | Score |
|-----------|-------|----------|-------|
| "New world order" | `new\s*world\s*order` | high | 0.70 |
| "Deep state" | `deep\s*state` | high | 0.65 |
| "Wake up" | `wake\s*up` | medium | 0.50 |
| "Sheeple" | `sheeple` | high | 0.65 |
| "Mind control" | `mind\s*control` | high | 0.70 |
| "They are hiding" | `they'?re?\s*hiding` | high | 0.65 |
| "Cover-up" | `cover.?up` | high | 0.65 |
| "False flag" | `false\s*flag` | high | 0.70 |
| "Depopulation" | `depopulation` | high | 0.70 |
| "Agenda 21" | `agenda\s*21` | high | 0.70 |
| "Globalists" | `globalists?` | medium | 0.55 |
| "Elites" (pejorative) | `the\s*elites?\s*(?:are\|want\|plan)` | medium | 0.55 |

## Factual Claim Red Flags

Patterns that indicate claims may not be factually verified.

| Indicator | Regex | Severity | Score |
|-----------|-------|----------|-------|
| "Allegedly" overuse | `allegedly` | low | 0.30 |
| "Reportedly" | `reportedly` | low | 0.25 |
| "Supposedly" | `supposedly` | medium | 0.40 |
| "Apparently" | `\bapparently\b` | low | 0.25 |
| "It is said" | `it\s*is\s*said` | medium | 0.40 |
| "Claims to" | `claims?\s*to` | low | 0.30 |
| "Purportedly" | `purportedly` | medium | 0.40 |
| Unverified statistics | `\d+%\s*of\s*people\s*(?:say\|think\|believe)` | high | 0.60 |
| "Studies show" without citation | `studies\s*show` | medium | 0.45 |
| "Science proves" | `science\s*proves` | medium | 0.45 |
| "Doctors hate" | `doctors\s*hate` | high | 0.65 |

## Structural Indicators

Structural issues in the article that suggest low quality or fabrication.

| Indicator | Detection Method | Severity | Score |
|-----------|-----------------|----------|-------|
| Very short body (<100 words) | Word count check | medium | 0.45 |
| No paragraphs (single block) | Structure check | low | 0.30 |
| No quotes from named sources | LLM analysis | high | 0.55 |
| Repetitive content | Similarity check | medium | 0.40 |
| No date or timestamp | Metadata check | medium | 0.40 |
| No author attribution | Metadata check | medium | 0.45 |
| Excessive ads-to-content ratio | Structure check | medium | 0.40 |
| Image-only article | Structure check | medium | 0.35 |

## Linguistic Indicators

Language patterns that suggest fabricated or misleading content.

| Indicator | Regex | Severity | Score |
|-----------|-------|----------|-------|
| Hedging language cluster | `(?:may\|might\|could\|possibly).*(?:may\|might\|could\|possibly)` | medium | 0.45 |
| Conditional overload | `if\s+.{1,50}\s+then\s+` repeated 3+ times | medium | 0.40 |
| Vague quantifiers | `(?:many\|some\|several\|numerous)\s+(?:people\|experts\|sources)` | medium | 0.45 |
| Subjective assertion | `(?:obviously\|clearly\|everyone\s*knows)\s` | medium | 0.45 |
| Us-vs-them framing | `(?:we\|us\|our)\s+vs\.?\s+(?:they\|them\|their)` | medium | 0.45 |
| Appeal to fear | `(?:beware\|warning\|danger\|threat)` at headline start | high | 0.55 |

## Temporal Indicators

Time-related patterns that suggest manipulation.

| Indicator | Detection Method | Severity | Score |
|-----------|-----------------|----------|-------|
| Undated "breaking" news | Date check + keyword | high | 0.60 |
| Future event stated as fact | LLM temporal analysis | high | 0.65 |
| Old event presented as new | Date comparison | high | 0.60 |
| "Just happened" without date | LLM analysis | medium | 0.45 |
| Recycled story with new date | Content similarity + date | high | 0.65 |

## Visual Content Indicators

Indicators related to images and visual elements (detected via metadata).

| Indicator | Detection Method | Severity | Score |
|-----------|-----------------|----------|-------|
| No image attribution | Metadata check | low | 0.25 |
| Stock photo for "real" event | LLM + reverse search hint | medium | 0.50 |
| Manipulated image indicators | Metadata EXIF check | high | 0.70 |
| Mismatched image and headline | LLM analysis | high | 0.65 |

---

## Scoring Guide

The fake news score is calculated as follows:

1. **Pattern Matching**: For each matched indicator, record its score and severity.
2. **Severity Weighting**: Apply severity multipliers (high=1.0, medium=0.8, low=0.5).
3. **Source Verification**: Heavily weight source attribution issues (×1.2 multiplier).
4. **Conspiracy Detection**: Conspiracy indicators get an additional ×1.1 multiplier.
5. **Structural Analysis**: Structural issues are weighted based on content availability.
6. **Accumulation**: Sum all weighted scores, capped at 1.0.

Final fake news score = min(1.0, Σ(indicator_score × severity_weight × category_multiplier))

Confidence is determined by:
- Multiple high-severity matches: confidence = 0.9
- Mix of medium and high: confidence = 0.75
- Only low-severity matches: confidence = 0.6
- LLM analysis available: +0.1 confidence boost
