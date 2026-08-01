# Clickbait Pattern Taxonomy

This document defines the comprehensive taxonomy of clickbait patterns used by the Clickbait Detector Agent. Each pattern includes a regex, category, severity, and score.

## Table of Contents
1. [Curiosity Gap Patterns](#curiosity-gap-patterns)
2. [Emotional Amplification](#emotional-amplification)
3. [Numbered List Hooks](#numbered-list-hooks)
4. [Question Teasers](#question-teasers)
5. [Exaggeration & Hyperbole](#exaggeration--hyperbole)
6. [Withheld Information](#withheld-information)
7. [Urgency & FOMO](#urgency--fomo)
8. [Vague Reference Patterns](#vague-reference-patterns)
9. [Before/After Patterns](#beforeafter-patterns)
10. [Scoring Guide](#scoring-guide)

---

## Curiosity Gap Patterns

Curiosity gap headlines deliberately withhold key information to force a click. The reader cannot satisfy their curiosity without clicking through.

| Pattern | Regex | Severity | Score |
|---------|-------|----------|-------|
| "You won't believe" | `you\s*won'?t\s*believe` | high | 0.85 |
| "What happened next" | `what\s*happened\s*next` | high | 0.80 |
| "This is what" | `this\s*is\s*what` | medium | 0.65 |
| "The reason why" | `the\s*reason\s*why` | medium | 0.60 |
| "What this means" | `what\s*this\s*means` | medium | 0.60 |
| "Here's why" | `here'?s\s*why` | medium | 0.55 |
| "What you need to know" | `what\s*you\s*need\s*to\s*know` | medium | 0.50 |
| "This one" | `this\s*one\s*(thing\|trick\|reason)` | medium | 0.60 |
| "Is not what you think" | `is\s*not\s*what\s*you\s*think` | high | 0.75 |
| "Will shock you" | `will\s*shock\s*you` | high | 0.80 |

## Emotional Amplification

Headlines that use extreme emotional language to provoke outrage, fear, or excitement disproportionate to the actual content.

| Pattern | Regex | Severity | Score |
|---------|-------|----------|-------|
| All caps words (3+ chars) | `\b[A-Z]{3,}\b` | medium | 0.55 |
| "SHOCKING" | `shocking` | high | 0.75 |
| "OUTRAGEOUS" | `outrageous` | high | 0.75 |
| "BOMBSHELL" | `bombshell` | high | 0.75 |
| "HORRIFYING" | `horrifying` | high | 0.75 |
| "DESTROYED" | `destroy(?:ed\|s)` | high | 0.70 |
| "MELTDOWN" | `meltdown` | high | 0.70 |
| "EPIC" | `\bepic\b` | medium | 0.50 |
| "INSANE" | `\binsane\b` | medium | 0.55 |
| "BRUTAL" | `\bbrutal\b` | medium | 0.50 |
| "STUNNING" | `\bstunning\b` | medium | 0.55 |
| "UNBELIEVABLE" | `unbelievable` | high | 0.70 |
| "MIND-BLOWING" | `mind.?blowing` | high | 0.70 |
| Excessive exclamation | `!{2,}` | medium | 0.50 |

## Numbered List Hooks

Listicle-style headlines that use specific numbers to create a sense of completeness and entice clicking.

| Pattern | Regex | Severity | Score |
|---------|-------|----------|-------|
| "N things" | `\d+\s+things` | medium | 0.55 |
| "N reasons" | `\d+\s+reasons` | medium | 0.55 |
| "N ways" | `\d+\s+ways` | medium | 0.50 |
| "N signs" | `\d+\s+signs` | medium | 0.55 |
| "N secrets" | `\d+\s+secrets` | high | 0.65 |
| "N mistakes" | `\d+\s+mistakes` | medium | 0.50 |
| "N facts" | `\d+\s+facts` | medium | 0.50 |
| "N photos" | `\d+\s+(?:photos\|pictures\|images)` | medium | 0.45 |
| "Top N" | `top\s+\d+` | low | 0.35 |

## Question Teasers

Headlines posed as questions where the answer is deliberately withheld. The question format creates an information gap.

| Pattern | Regex | Severity | Score |
|---------|-------|----------|-------|
| "Could this" | `could\s*this` | medium | 0.55 |
| "Is this" | `is\s*this` | medium | 0.50 |
| "Why did" | `why\s*did` | medium | 0.50 |
| "Did you know" | `did\s*you\s*know` | medium | 0.50 |
| "Can you" | `can\s*you` | low | 0.35 |
| "What if" | `what\s*if` | medium | 0.50 |
| "Guess what" | `guess\s*what` | medium | 0.55 |
| Question mark at end | `\?\s*$` | low | 0.30 |

## Exaggeration & Hyperbole

Language that overstates the significance or impact of the content.

| Pattern | Regex | Severity | Score |
|---------|-------|----------|-------|
| "Everyone is" | `everyone\s*(?:is\|was\|will\s*be)` | medium | 0.55 |
| "Nobody" | `\bnobody\b` | medium | 0.50 |
| "Always" | `\balways\b` | medium | 0.45 |
| "Never" | `\bnever\b` | medium | 0.45 |
| "Best ever" | `best\s*ever` | medium | 0.55 |
| "Worst ever" | `worst\s*ever` | medium | 0.55 |
| "Of all time" | `of\s*all\s*time` | medium | 0.50 |
| "Game changer" | `game.?changer` | medium | 0.50 |
| "Changed everything" | `chang(?:ed\|es)\s*everything` | high | 0.65 |
| "Breaks the internet" | `broke?\s*the\s*internet` | high | 0.70 |

## Withheld Information

Patterns that explicitly state the most important information is inside, requiring a click.

| Pattern | Regex | Severity | Score |
|---------|-------|----------|-------|
| "Find out" | `find\s*out` | medium | 0.55 |
| "Read more" | `read\s*more` | low | 0.35 |
| "Click here" | `click\s*here` | medium | 0.50 |
| "See the" | `see\s*the` | low | 0.30 |
| "Watch this" | `watch\s*this` | medium | 0.45 |
| "Details inside" | `details\s*inside` | medium | 0.50 |
| "Full story" | `full\s*story` | low | 0.35 |

## Urgency & FOMO

Headlines that create artificial urgency or fear of missing out.

| Pattern | Regex | Severity | Score |
|---------|-------|----------|-------|
| "Before it's too late" | `before\s*it'?s?\s*too\s*late` | high | 0.70 |
| "Going viral" | `going\s*viral` | medium | 0.55 |
| "Trending now" | `trending\s*now` | medium | 0.50 |
| "Act fast" | `act\s*fast` | high | 0.65 |
| "Limited time" | `limited\s*time` | medium | 0.50 |
| "Don't miss" | `don'?t\s*miss` | medium | 0.55 |
| "Hurry" | `\bhurry\b` | medium | 0.50 |
| "Just revealed" | `just\s*reveal(?:ed\|s)` | medium | 0.55 |

## Vague Reference Patterns

Using vague pronouns or references instead of specific subjects to create curiosity.

| Pattern | Regex | Severity | Score |
|---------|-------|----------|-------|
| "This man" | `this\s*(?:man\|woman\|person\|guy\|girl)` | medium | 0.55 |
| "This celebrity" | `this\s*(?:celebrity\|star\|actor\|actress)` | medium | 0.55 |
| "This city" | `this\s*(?:city\|town\|country\|place)` | low | 0.40 |
| "They didn't expect" | `they\s*didn'?t\s*expect` | medium | 0.55 |
| "Nobody expected" | `nobody\s*expected` | medium | 0.55 |
| "One simple" | `one\s*simple` | medium | 0.50 |

## Before/After Patterns

Transformation narratives that promise dramatic before/after results.

| Pattern | Regex | Severity | Score |
|---------|-------|----------|-------|
| "Before and after" | `before\s*and\s*after` | low | 0.35 |
| "Then vs now" | `then\s*vs\.?\s*now` | low | 0.35 |
| "Transformation" | `transformation` | low | 0.30 |
| "You'll never guess" | `you'?ll?\s*never\s*guess` | high | 0.75 |

---

## Scoring Guide

The clickbait score is calculated as follows:

1. **Pattern Matching**: For each matched pattern, record its score and severity.
2. **Severity Weighting**: Apply severity multipliers:
   - high = 1.0
   - medium = 0.8
   - low = 0.5
3. **Accumulation**: Sum all weighted scores, capped at 1.0.
4. **Density Factor**: If multiple patterns match in a short headline, increase the score proportionally.
5. **Position Factor**: Patterns at the beginning of the headline carry slightly more weight.

Final clickbait score = min(1.0, Σ(pattern_score × severity_weight) × density_factor)

The confidence is based on the number and consistency of matches:
- 3+ matching patterns: confidence = 0.9
- 2 matching patterns: confidence = 0.75
- 1 matching pattern: confidence = 0.6
- 0 matching patterns: confidence = 0.5 (neutral, rely on LLM)
