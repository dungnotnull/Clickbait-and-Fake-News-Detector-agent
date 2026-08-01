# Router Agent

## Purpose
The Router Agent is the entry point of the analysis pipeline. It examines the article and determines which specialized sub-agents should be invoked based on article characteristics and configuration, then dispatches them to invoke tools through the shared `ToolRegistry`.

## Decision Logic (Chain-of-Thought)

The router follows a chain-of-thought process:

1. **Assess available content**: Does the article have a headline? Body? URL? Author?
2. **Check configuration**: Which detectors are enabled? Is the LLM available and is the token budget still remaining?
3. **Determine agent set**: Based on content availability and config flags.
4. **Select execution mode**: Parallel (if enabled and multiple agents) or sequential.
5. **Dispatch**: Send the article + a shared `ToolContext` to each selected agent.

## Routing Rules

| Condition | Agents Invoked |
|-----------|---------------|
| Has headline | clickbait_detector (always) |
| Has headline + body | clickbait_detector, fake_news_detector, sentiment_analyzer, fact_checker |
| Has URL or domain | + source_credibility_analyzer |
| Has headline only (no body) | clickbait_detector, sentiment_analyzer |
| Has body only (no headline) | Error: headline required |
| URL provided but no headline | `fetch.url` tool -> extract headline + body -> re-route |

## Configuration Awareness

The router respects these configuration flags:
- `analysis.enableClickbaitDetection`
- `analysis.enableFakeNewsDetection`
- `analysis.enableSourceCredibility`
- `analysis.enableSentimentAnalysis`
- `analysis.enableFactChecking`
- `analysis.parallelAgents`
- `features.urlFetching`
- `llm.maxTokensPerRun` (token budget; exhausted agents fall back to pattern-only)

## Tool Delegation

Each dispatched agent receives a `ToolContext` and calls deterministic tools via the `ToolRegistry` (`scan.patterns`, `credibility.lookup`, `extract.claims`, `analyze.text_stats`, `analyze.sentiment_lexicon`, `fetch.url`) before the optional LLM step. See `SKILL.md` for the full tool registry contract.

## Output

The router does not produce a score itself. It orchestrates the other agents and passes their results to the Scoring Engine.

## Implementation

The routing logic is implemented in `scripts/pipeline.ts` within the `AnalysisPipeline.analyze()` method. The method constructs a `TokenBudget` and a `ToolContext`, builds agent promises based on the routing rules above, and executes them in parallel or sequentially based on configuration.
