# Domain Knowledge Base

Foundational domain knowledge for clickbait and fake news detection, used for RAG/agent grounding.

## Table of Contents
1. [Definitions](#definitions)
2. [Clickbait Taxonomy](#clickbait-taxonomy)
3. [Fake News Typology](#fake-news-typology)
4. [Psychology of Clickbait](#psychology-of-clickbait)
5. [Information Disorder Framework](#information-disorder-framework)
6. [Verification Principles](#verification-principles)
7. [Known Manipulation Techniques](#known-manipulation-techniques)
8. [Contextual Red Flags](#contextual-red-flags)

---

## Definitions

**Clickbait**: Content whose main purpose is to attract attention and encourage visitors to click on a link to a particular web page, typically using sensationalized headlines that overpromise or misrepresent the actual content.

**Fake News**: Deliberately fabricated information presented as news, with the intent to deceive, manipulate public opinion, or generate revenue through clicks.

**Misinformation**: False or inaccurate information that is spread, regardless of intent to deceive (the spreader may believe it is true).

**Disinformation**: False information that is deliberately created and spread to deceive or cause harm.

**Satire**: Content that uses humor, irony, or exaggeration to expose and criticize people's stupidity or vices, not intended to be taken as factual.

**Native Advertising**: Paid content that mimics the editorial content of the platform it appears on, potentially blurring the line between news and advertising.

---

## Clickbait Taxonomy

Clickbait can be categorized along several dimensions:

### By Technique
1. **Curiosity Gap**: Withholding information to create an information gap that compels clicking
2. **Emotional Provocation**: Using extreme emotional language to override rational evaluation
3. **Promise of Completeness**: Suggesting the article contains comprehensive information ("everything you need to know")
4. **Social Validation**: Implying the content is widely shared or discussed ("going viral", "trending")
5. **Urgency Creation**: Manufacturing time pressure ("before it's removed", "limited time")
6. **Personal Relevance**: Implying the content directly affects the reader ("this affects you")

### By Domain
1. **Entertainment clickbait**: Celebrity gossip, pop culture
2. **Political clickbait**: Outrage-driven political content
3. **Health clickbait**: Miracle cures, health scares ("this food causes cancer")
4. **Financial clickbait**: Get-rich-quick schemes, investment tips
5. **Technology clickbait**: Gadget hype, tech rumors
6. **Lifestyle clickbait**: Life hacks, relationship advice

### By Severity
1. **Mild**: Slightly exaggerated but content delivers on promise
2. **Moderate**: Headline significantly overstates content significance
3. **Severe**: Headline completely misrepresents content
4. **Fabricated**: Headline has no connection to content whatsoever

---

## Fake News Typology

Following the First Draft / Wardle classification of information disorder:

### Type 1: Misinformation (False but not created to harm)
- Inaccurate reporting due to journalistic error
- Unverified rumors spread as fact
- Misinterpretation of data
- Satire mistaken for real news

### Type 2: Disinformation (False and deliberately created to harm)
- Fabricated content (completely made up)
- Manipulated content (real information manipulated to deceive)
- Imposter content (genuine sources impersonated)
- False context (real information in false context)

### Type 3: Malinformation (Genuine but shared to cause harm)
- Leaked information
- Harassment and hate speech
- Doxxing
- Reputation damage through true but private information

### By Motivation
1. **Financial**: Fake news for ad revenue (click farms, content mills)
2. **Political**: Fake news to influence elections or policy
3. **Ideological**: Fake news to promote a worldview
4. **Mischief**: Fake news for trolling or chaos
5. **State-sponsored**: Fake news as information warfare

---

## Psychology of Clickbait

Understanding the psychological mechanisms helps in detection:

### Cognitive Biases Exploited
1. **Curiosity Gap (Loewenstein's theory)**: People feel discomfort when aware of an information gap and are motivated to close it. Clickbait headlines deliberately create this gap.
2. **Negativity Bias**: Negative information attracts more attention than positive. Headlines emphasizing threat, outrage, or scandal exploit this.
3. **Social Proof**: Headlines implying everyone is talking about something exploit the desire to not miss out.
3. **Loss Aversion**: "Don't miss..." headlines frame the click as avoiding a loss rather than gaining information.
4. **Anchoring Effect**: The first piece of information (headline) shapes interpretation of subsequent content.
5. **Confirmation Bias**: Headlines that confirm existing beliefs are more likely to be clicked and shared without verification.

### Emotional Triggers
1. **Outrage**: Anger-inducing content is shared 2-3x more than neutral content
2. **Fear**: Threat-based headlines trigger the amygdala before rational evaluation
3. **Awe**: Surprising or novel information triggers sharing behavior
4. **Anxiety**: Uncertainty-creating headlines compel information-seeking behavior
5. **Schadenfreude**: Taking pleasure in others' misfortune drives engagement

---

## Information Disorder Framework

Based on Wardle & Derakhshan (2017) "Information Disorder":

### Elements of a problematic information item
1. **Agent**: Who created the message? (creators, agents, amplifiers)
2. **Message**: What type of content? (format, frame, content type)
3. **Context**: Where was it published? (platform, timing, social context)

### Assessment Questions
- Who is the agent and what are their motivations?
- What techniques were used to create and disseminate the message?
- What is the broader context (political, social, economic)?
- Who is the target audience?
- What is the intended effect?
- What is the actual effect?

---

## Verification Principles

Based on journalism verification standards (Kovach & Rosenstiel):

1. **Source Verification**: Can the source of the claim be identified and contacted?
2. **Evidence Verification**: Is there documentary evidence supporting the claim?
3. **Cross-Reference**: Do multiple independent sources confirm the claim?
4. **Contextual Verification**: Is the claim accurate in its broader context?
5. **Logical Verification**: Is the claim internally consistent and logically sound?
6. **Temporal Verification**: Does the timing of the claim make sense?
7. **Motivation Assessment**: What would the source gain from the claim being true or false?

### Red Flags for Verification
- Single anonymous source for major claims
- No verifiable evidence provided
- Claims that cannot be falsified
- Emotional language replacing factual language
- Urgency that discourages verification
- Claims that confirm existing biases without challenge

---

## Known Manipulation Techniques

### Content Manipulation
1. **Quote mining**: Extracting quotes out of context
2. **Video manipulation**: Selective editing, deepfakes, cheapfakes
3. **Image manipulation**: Photoshop, misleading captions, wrong context
4. **Data manipulation**: Cherry-picked statistics, misleading charts, false comparisons
5. **Headline-body mismatch**: Headline makes claims the body doesn't support

### Distribution Manipulation
1. **Coordinated inauthentic behavior**: Networks of accounts amplifying content
2. **Astroturfing**: Fake grassroots movements
3. **Hashtag hijacking**: Injecting content into trending conversations
4. **Search optimization**: Gaming search algorithms to surface content
5. **Platform hopping**: Moving content across platforms to evade moderation

### Narrative Manipulation
1. **False equivalence**: Presenting unequal sides as equal
2. **Whataboutism**: Deflecting criticism by pointing to others' faults
3. **Gish gallop**: Overwhelming with many weak arguments
4. **Sealioning**: Demanding endless evidence while feigning sincerity
5. **Concern trolling**: Feigning concern to undermine from within

---

## Contextual Red Flags

Situational factors that increase the likelihood of fake news:

### Temporal Red Flags
- Breaking news about major events within minutes (before verification possible)
- "Exclusive" revelations timed to elections or major events
- Content that exploits a current crisis or tragedy
- Historical events suddenly "revealed" with new "evidence"

### Source Context Red Flags
- New or previously unknown source making major claims
- Source with history of retractions or corrections
- Source funded by opaque entities
- Source that exclusively publishes one political viewpoint
- Source that never publishes corrections

### Content Context Red Flags
- Article confirms a viral rumor without adding new information
- Article uses language from a known disinformation campaign
- Article has similar structure to known fake news templates
- Article appears on multiple low-credibility sites simultaneously
- Article has no unique reporting, only aggregates from other sources
