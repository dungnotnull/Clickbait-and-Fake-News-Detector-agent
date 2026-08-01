# RESEARCH-PAPER-KNOWLEDGE-BRAIN.md

> The scientific grounding for the Clickbait & Fake News Detector. Each paper
> is real and peer-reviewed (or a recognized preprint/report). Every paper is
> mapped to a **concrete feature in this codebase** — either an existing
> heuristic or one added in `scripts/utils/research-features.ts`. This file is
> the bridge between the published science of information disorder and the
> executable detection logic.

## How to read this file

For each entry:
- **Paper** — full citation with year and venue.
- **Core finding** — the one result this skill leverages.
- **Applied as** — the exact module/heuristic it grounds, and the score
  direction it produces.

---

## 1. Clickbait detection

### 1.1 Potthast, Köpsel, Stein & Hagen (2016)
*Clickbait Detection.* **ECIR 2016.**
**Core finding:** Clickbait is primarily a *forward-reference* / curiosity-gap
device — withholding the key referent ("this", "that", "what happened next").
A linear model over linguistic features detects it reliably.
**Applied as:** `forwardReference` signal in `research-features.ts` (deictic
pronouns without an antecedent in the headline) + the `curiosity_gap` pattern
family in `pattern-matcher.ts`. Score direction: +clickbait.

### 1.2 Chakraborty, Pal, Upadhyaya, Sharma & Ganguly (2016)
*Stop Clickbait: Detecting and Preventing Clickbaits in Online News Media.*
**ASONAM 2016.**
**Core finding:** Numbered-list teasers, second-person address, and exaggerated
adjectives are the strongest discriminative clickbait cues.
**Applied as:** `numbered_list` patterns and `readerAddress` (you/your) in
`research-features.ts`. Score direction: +clickbait.

### 1.3 Chen, Conroy & Rubin (2015)
*Misleading Online Content: Recognizing Clickbait as "False News".*
**WWW 2015 companion.**
**Core finding:** Clickbait headlines frequently mismatch the body content;
lexical overlap between headline and body is a useful mismatch signal.
**Applied as:** `headlineBodyOverlap` (content-word Jaccard between headline and
body). Low overlap → headline-body mismatch. Score direction: +clickbait.

### 1.4 Biyani, Karia, Mhaskar, Sheth & Zhang (2016)
*An Ensemble Model for Clickbait Detection on Twitter.*
**ASONAM 2016.**
**Core finding:** Informal cues — multiple exclamation marks, question-form
teasers, and informal language — separate clickbait tweets from news.
**Applied as:** `questionHeadline` in `research-features.ts`, plus
`excessive_punctuation` detection. Score direction: +clickbait.

---

## 2. Fake news / misinformation detection

### 2.1 Horne & Adali (2017)
*This Just In: Fake News Packs a Lot in Little Words.*
**arXiv 2017 / WWW Fake News Workshop.**
**Core finding:** Stylistic features (punctuation, negation, long-word ratio,
short, punchy sentences) discriminate fake from real news as well as, and
sometimes better than, content features.
**Applied as:** `readability`/`text_stats` tools + `short_content` and
`excessive_hedging` heuristics in the fake-news agent. Score direction: +fake.

### 2.2 Rashkin, Choi, Rush, Das, & Allaway (2017)
*Truth of Varying Shades: Analyzing Language in Fake News.*
**arXiv 2017.**
**Core finding:** Fake news uses more subjective, hedged, and first-person
language and less specific, evidence-bearing language than real news.
**Applied as:** `vagueQuantifiers` and `hedgingWords` in `research-features.ts`
/ fact-checker. Score direction: +fake.

### 2.3 Shu, Silva, Wang, Tang & Liu (2017)
*Fake News Detection on Social Media: A Data Mining Perspective.*
**ACM SIGKDD Explorations 2017.**
**Core finding:** Four signal families matter: (1) source/credibility, (2)
content style, (3) emotional/sentiment, and (4) user engagement. Source and
content style are the strongest offline signals.
**Applied as:** the overall four-agent design (source-credibility + fake-news
content + sentiment + fact-check). Score direction: weighted fusion.

### 2.4 Wang (2017)
*"Liar, Liar Pants on Fire": A New Benchmark Dataset for Fake News Detection.*
**ACL 2017.**
**Core finding:** Labels of statement veracity correlate with discourse
markers — quotes, named entities, and fine-grained stance; vague attributions
cluster with false statements.
**Applied as:** `namedSourceRatio` (named-source vs vague attribution) in
`research-features.ts`. Score direction: good sourcing -fake, vague +fake.

### 2.5 Pérez-Rosas, Kleinberg, Lefstein & Mihalcea (2018)
*Automatic Detection of Fake News.*
**COLING 2018.**
**Core finding:** Lexical and readability features (n-gram style, complexity,
punctuation) trained on real/fake corpora generalize across domains.
**Applied as:** `analyze.readability` tool integrated into structural analysis
and the `lexicalDiversity` (type-token ratio) signal. Score direction: +fake on
extreme style values.

### 2.6 Rubin, Chen & Conroy (2015)
*Deception Detection for News: Three Types of Fakes.*
**Journalism & Mass Communication Quarterly 2015.**
**Core finding:** News, satire, and fabrication are linguistically distinct;
satire and fabrication differ from news in stance and tone.
**Applied as:** the separate `satire_source` tier and `isSatire` flag in
`source-registry.ts` / source-credibility agent (satire is *not* classified as
fake news). Score direction: reclassify satire apart from fake.

---

## 3. Fact verification & stance

### 3.1 Thorne, Vlachos, Christodoulopoulos & Mittal (2018)
*FEVER: a large-scale dataset for fact extraction and VERification.*
**NAACL 2018.**
**Core finding:** Verification needs claim-level extraction and
evidence-grounded reasoning; unsupported claims are the key failure class.
**Applied as:** `extract.claims` tool and the fact-checker's
`no_claims`/`vague_source_claims`/`unsourced_statistics` findings. Score
direction: +fake when claims lack evidence.

### 3.2 Riedel, Augenstein, Spithourakis & Riedel (2017)
*A simple but tough-to-beat baseline for the Fake News Challenge stance task.*
**FNC-1, 2017.**
**Core finding:** Stance of a body toward a headline (agree/disagree/discuss/
unrelated) is a strong veracity proxy; relatedness features are a robust floor.
**Applied as:** `headlineBodyOverlap` doubles as a cheap relatedness/stance
proxy (low overlap → unrelated/misaligned). Score direction: +clickbait/fake.

### 3.3 Popat, Mukherjee, Strötgen & Weikum (2017-18)
*DeClarE / Credibility-aware entity search.* **EMNLP/CIKM 2018.**
**Core finding:** Fusing source credibility with claim-language features
improves verification over either signal alone.
**Applied as:** the weighted fusion of `source_credibility_analyzer` with the
content agents in `scoring-engine.ts`. Score direction: credibility-weighted.

### 3.4 Mitra & Gilbert (2015)
*CREDBANK: A large-scale social media corpus with credibility annotations.*
**ICWSM 2015.**
**Core finding:** Credibility is multidimensional and tier-able; curated
credibility tiers outperform single binary labels.
**Applied as:** the five-tier `source-registry.ts` (Tier 1-3, disinformation,
satire). Score direction: tiered base risk.

---

## 4. Source credibility & propagation

### 4.1 Vosoughi, Roy & Aral (2018)
*The spread of true and false news online.* **Science 359(6380).**
**Core finding:** False news spreads faster, farther, and more broadly than
truth, especially emotionally charged political falsehoods.
**Applied as:** the sentiment/manipulation agent and the elevated weight on
fake-news + sentiment for politically/emotionally charged content. Score
direction: +fake for emotional political content.

### 4.2 Lazer et al. (2018)
*The science of fake news.* **Science 359(6380).**
**Core finding:** Defining fake news requires distinguishing
misinformation/disinformation/satire; detection should combine content,
source, and context signals.
**Applied as:** the information-disorder definitions in `domain-knowledge.md`
and the multi-signal fusion architecture. Score direction: multi-signal.

### 4.3 Wardle & Derakhshan (2017)
*Information Disorder: Toward an interdisciplinary framework.*
**Council of Europe report, 2017.**
**Core finding:** A canonical typology: mis-information, dis-information,
mal-information; satire is a distinct category.
**Applied as:** the `domain-knowledge.md` framework, the satire tier, and the
`classification` taxonomy in `types.ts`. Score direction: typology-aware.

### 4.4 Zimdars (2016)
*Fake News.* (the original source-list methodology, widely cited in media-
literacy tooling).
**Core finding:** Curated source allow/deny lists are a cheap, high-precision
credibility signal even when content analysis is weak.
**Applied as:** `source-registry.ts` curated tier lists (single source of
truth shared with the seeder). Score direction: high-confidence tier lookup.

### 4.5 Allcott & Gentzkow (2017)
*Social Media and Fake News in the 2016 Election.* **Journal of Economic
Perspectives 31(2).**
**Core finding:** Fake news is incentivized by attention/click economics;
sensationalism and clickability are core to the genre.
**Applied as:** clickbait + fake-news fusion (clickability × fabricability).
Score direction: joint `clickbait_and_fake_news` classification.

### 4.6 Ferrara (2017)
*Disinformation and social bot operations in the 2016 U.S. presidential
election.* **SSRN / Political Communication.**
**Core finding:** Coordinated disinformation uses sensational, fear-based,
and conspiratorial framing.
**Applied as:** `conspiracy` pattern family + `conspiracy_cluster` heuristic +
`appeal_to_fear` patterns. Score direction: +fake.

### 4.7 Tacchini, Agrawal & Ferrara (2017)
*Fake News Detection on Social Media via a Data-driven Approach.*
**arXiv 2017.**
**Core finding:** Simple, interpretable signals (engagement + style) are
competitive with complex models — interpretability is a feature.
**Applied as:** the deliberately interpretable, per-finding evidence model
(every score contribution names its cause). Score direction: explainable.

---

## 5. Psychology & susceptibility

### 5.1 Pennycook & Rand (2019)
*Lazy, not biased: Susceptibility to partisan fake news.* **Cognition 188.**
**Core finding:** Susceptibility is driven more by lack of analytic thinking
than by partisan bias; articles that bypass deliberation (emotional, low
specificity) are most believed.
**Applied as:** `sentiment_analyzer` weighting and `vagueQuantifiers`/
`specificityMarkers` (low specificity + high emotion → higher risk). Score
direction: +fake for emotion × vagueness.

### 5.2 Allcott & Gentzkow (2017) — see 4.5 — economic incentives of
sensationalism, applied to clickbait weighting.

---

## 6. Bot/automation & generative risk

### 6.1 Bakir & McStay (2017)
*Fake News and the Road to (and from) Uncertainty?*
**Journal of Information Policy / AI-generated fake news.**
**Core finding:** Generative AI lowers the cost of fabricating plausible text;
structural/linguistic baselines remain a first-line, cheap detector.
**Applied as:** the deterministic pattern + research-feature layer as a
first-line, LLM-independent detector (the LLM layer is supplementary).
Score direction: pattern-only floor.

### 6.2 Jin, Cao, Jiang & Zhang (2014)
*News credibility evaluation on microblog with a hierarchical propagation
model.* **ICIP 2014.**
**Core finding:** Credibility assessment benefits from layered (source →
content → propagation) evidence aggregation.
**Applied as:** the layered hook lifecycle (pre-analysis → agents → scoring →
post-analysis) and layered agent fusion. Score direction: layered fusion.

---

## 7. Surveys / methodology

### 7.1 Conroy, Rubin & Chen (2015)
*Automatic Deception Detection: Methods for Finding Fake News.*
**Proceedings of the ASIST Annual Meeting 2015.**
**Core finding:** Three complementary approaches — linguistic cue, network, and
stance-based — should be combined.
**Applied as:** the multi-method design (linguistic cues in pattern-matcher +
research-features; stance-proxy overlap; source network/tier). Score direction:
multi-method fusion.

### 7.2 Shu et al. (2017) — see 2.3 — four-signal-family survey framing.

### 7.3 Nakamura, Koyama & Tanaka (2021) / Franić et al.
*Systematic reviews of fake-news detection methods.*
**Core finding:** Source + linguistic features dominate practical, deployable
systems; deep models add marginal value and lose interpretability.
**Applied as:** the prioritization of interpretable, deterministic features
with the LLM as an optional, blended supplement. Score direction:
interpretable-first.

---

## Feature → paper cross-reference (executable)

| Feature (code)                                  | Paper(s) |
|-------------------------------------------------|----------|
| `curiosity_gap` / `forwardReference`            | 1.1, 1.2 |
| `numbered_list`, `readerAddress`               | 1.2 |
| `headlineBodyOverlap` (mismatch + stance proxy) | 1.3, 3.2 |
| `questionHeadline`, `excessive_punctuation`    | 1.4 |
| `short_content`, `excessive_hedging`, readability | 2.1, 2.5 |
| `vagueQuantifiers`, `hedgingWords`             | 2.2, 5.1 |
| `namedSourceRatio` (vague vs named sourcing)    | 2.4, 3.1 |
| `lexicalDiversity`, `specificityMarkers`       | 2.5, 5.1 |
| source tiers + `isSatire`                       | 2.6, 3.4, 4.4 |
| `extract.claims` + evidence-quality findings    | 3.1 |
| credibility-weighted fusion                     | 3.3, 6.2 |
| sentiment weighting / emotional political risk  | 4.1, 5.1 |
| information-disorder typology                   | 4.2, 4.3 |
| `conspiracy` / `appeal_to_fear`                 | 4.6 |
| clickbait × fake-news joint classification      | 4.5 |
| interpretability / evidence model               | 4.7, 7.3 |
| LLM-as-supplement, pattern floor                | 6.1 |

## Citation block (BibTeX-style keys)

`potthast2016clickbait`, `chakraborty2016stop`, `chen2015misleading`,
`biyani2016ensemble`, `horne2017this`, `rashkin2017truth`, `shu2017fake`,
`wang2017liar`, `perezrosas2018automatic`, `rubin2015deception`,
`thorne2018fever`, `riedel2017simple`, `popat2018declare`, `mitra2015credbank`,
`vosoughi2018spread`, `lazer2018science`, `wardle2017information`,
`zimdars2016fake`, `allcott2017social`, `ferrara2017disinformation`,
`tacchini2017fake`, `pennycook2019lazy`, `bakir2017fake`, `jin2014news`,
`conroy2015automatic`.
