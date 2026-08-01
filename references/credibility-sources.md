# Credibility Sources Reference

This document provides reference data for the Source Credibility Agent, including known credible sources, known disreputable sources, and credibility assessment criteria.

## Table of Contents
1. [Tier 1: High-Credibility Sources](#tier-1-high-credibility-sources)
2. [Tier 2: Moderate-Credibility Sources](#tier-2-moderate-credibility-sources)
3. [Tier 3: Low-Credibility / Tabloid Sources](#tier-3-low-credibility--tabloid-sources)
4. [Known Disinformation Sources](#known-disinformation-sources)
5. [Satire Sources](#satire-sources)
6. [Credibility Assessment Criteria](#credibility-assessment-criteria)
7. [Domain Reputation Scoring](#domain-reputation-scoring)

---

## Tier 1: High-Credibility Sources

These sources have established editorial standards, fact-checking processes, and corrections policies.

| Domain | Notes |
|--------|-------|
| reuters.com | Global news agency, strict editorial standards |
| apnews.com | Associated Press, cooperative news agency |
| bbc.com | British public service broadcaster |
| bbc.co.uk | BBC UK domain |
| nytimes.com | The New York Times, established newspaper of record |
| washingtonpost.com | The Washington Post, major US newspaper |
| theguardian.com | UK-based, known for investigative journalism |
| nature.com | Scientific journal |
| science.org | Scientific journal (AAAS) |
| scientificamerican.com | Popular science publication |
| bloomberg.com | Financial news with strong editorial standards |
| npr.org | National Public Radio, non-profit |
| pbs.org | Public Broadcasting Service |
| theeconomist.com | The Economist news magazine |
| wsj.com | Wall Street Journal, financial focus |
| ft.com | Financial Times |
| aljazeera.com | Qatar-based, international coverage |
| nhk.or.jp | Japan's public broadcaster |
| abc.net.au | Australian public broadcaster |
| cbc.ca | Canadian public broadcaster |

## Tier 2: Moderate-Credibility Sources

These sources may have editorial standards but exhibit bias, sensationalism in some coverage, or mixed quality.

| Domain | Notes |
|--------|-------|
| cnn.com | Major US cable news, some sensationalism |
| foxnews.com | US cable news, known right-leaning bias |
| msnbc.com | US cable news, known left-leaning bias |
| nbcnews.com | Broadcast network news |
| cbsnews.com | Broadcast network news |
| usatoday.com | US newspaper, some tabloid-style content |
| newsweek.com | News magazine, mixed quality in recent years |
| time.com | News magazine |
| businessinsider.com | Business news, variable quality |
| techcrunch.com | Technology news |
| theverge.com | Technology news |
| wired.com | Technology magazine |
| politico.com | Political news, US-focused |
| thehill.com | Political news, US-focused |
| huffpost.com | News and opinion, left-leaning |
| dailymail.co.uk | UK tabloid, mixed credibility |
| express.co.uk | UK, sensationalist tendencies |

## Tier 3: Low-Credibility / Tabloid Sources

These sources are primarily tabloid, entertainment-focused, or known for sensationalism.

| Domain | Notes |
|--------|-------|
| tmz.com | Celebrity gossip |
| PerezHilton.com | Celebrity gossip |
| nationalenquirer.com | Tabloid, known for unsubstantiated claims |
| infowars.com | Conspiracy theories |
| breitbart.com | Far-right, sensationalist |
| dailycaller.com | Right-leaning, mixed fact-checking |
| thegatewaypundit.com | Far-right, poor fact-checking record |
| newsmax.com | Right-leaning news |
| oann.com | One America News, right-leaning |
| rt.com | Russia state-funded |
| sputniknews.com | Russia state-funded |
| presstv.com | Iran state-funded |

## Known Disinformation Sources

Domains with documented history of publishing fabricated content.

| Domain | Notes |
|--------|-------|
| yournews.com | Known fake news aggregator |
| 70news.com | Fake news site |
| 24newsflash.com | Fake news site |
| americannews.com | Fake news site |
| bukownnews.com | Fake news site |
| cnnnext.com | Fake news site impersonating CNN |
| truepundit.com | Fake news site |
| usadailynews.com | Fake news site |
| wtoenews.com | Fake news site |

## Satire Sources

These sources publish satirical content that is not intended to be factual. Articles from these sources should be flagged as satire, not fake news.

| Domain | Notes |
|--------|-------|
| theonion.com | Well-known satire site |
| babylonbee.com | Christian satire |
| clickhole.com | Clickbait satire |
| reducedshakespeare.com | Literary satire |
| waterfordwhispersnews.com | Irish satire |
| thebeaverton.com | Canadian satire |
| newsthump.com | UK satire |
| theshovel.com.au | Australian satire |
| betootaadvocate.com | Australian satire |

---

## Credibility Assessment Criteria

When evaluating a source not in the known lists, the following criteria are assessed:

### 1. Domain Age & History
- Established domains (5+ years) with consistent content: +0.2 credibility
- New domains (<1 year): -0.3 credibility
- Previously flagged domains: -0.5 credibility

### 2. Editorial Standards
- Has a corrections policy: +0.15
- Has an editorial standards page: +0.1
- Has named authors with bios: +0.1
- No author attribution: -0.2

### 3. Source Transparency
- "About us" page present: +0.1
- Contact information present: +0.1
- Physical address present: +0.05
- WHOIS privacy (no ownership info): -0.15

### 4. Content Quality Signals
- Consistent formatting/structure: +0.1
- Proper grammar and spelling: +0.05
- Frequent typos/errors: -0.15
- Professional design: +0.05
- Cluttered/ad-heavy design: -0.1

### 5. TLD Reputation
- .gov, .edu: +0.2 (highly trusted)
- .org: +0.05 (moderately trusted, but anyone can register)
- .com, .net: 0.0 (neutral)
- .xyz, .top, .gq, .tk, .ml: -0.2 (frequently abused TLDs)

### 6. URL Structure
- Clean, descriptive URLs: +0.05
- Excessive subdomains: -0.1
- URL impersonating legitimate source: -0.5
- Suspicious URL patterns (excessive hyphens, numbers): -0.1

---

## Domain Reputation Scoring

```
Credibility Score Calculation:
  base_score = 0.5 (neutral for unknown domains)

  Known tier 1 source:  base_score = 0.9
  Known tier 2 source:  base_score = 0.6
  Known tier 3 source:  base_score = 0.3
  Known disinformation: base_score = 0.1
  Known satire:         base_score = 0.2 (flagged as satire, not fake)

  final_score = clamp(0.0, 1.0, base_score + Σ(criteria_adjustments))

Risk Score (inverse of credibility):
  risk_score = 1.0 - final_score
```

The source credibility agent outputs both the credibility score and the risk score. The risk score is what feeds into the overall article risk calculation.
