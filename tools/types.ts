import type { AppConfig } from '../config/index.js';
import type { LlmClient } from '../scripts/utils/llm-client.js';
import type { TextProcessor } from '../scripts/utils/text-processor.js';
import type { PatternMatcher } from '../scripts/utils/pattern-matcher.js';
import type { TokenBudget } from '../scripts/utils/token-budget.js';
import type { Logger } from '../scripts/utils/logger.js';

/**
 * Shared execution context passed to every tool handler. Tools are pure,
 * side-effect-light functions that operate on their parameters plus this
 * context, which gives them access to the configured utilities they need.
 */
export interface ToolContext {
  config: AppConfig;
  textProcessor: TextProcessor;
  patternMatcher: PatternMatcher;
  llmClient: LlmClient;
  tokenBudget: TokenBudget;
  logger: Logger;
}

/** Minimal JSON-Schema-like parameter descriptor used for validation/docs. */
export type JsonSchema = {
  type: 'object' | 'string' | 'number' | 'integer' | 'boolean' | 'array';
  description?: string;
  required?: string[];
  properties?: Record<string, JsonSchema>;
  items?: JsonSchema;
  enum?: unknown[];
  minimum?: number;
  maximum?: number;
  minLength?: number;
  maxLength?: number;
  additionalProperties?: boolean;
  default?: unknown;
};

export interface ToolResultOk<T> {
  ok: true;
  data: T;
  tokensUsed?: number;
}

export interface ToolResultErr {
  ok: false;
  error: string;
}

export type ToolResult<T> = ToolResultOk<T> | ToolResultErr;

export interface ToolDefinition<TParams = Record<string, unknown>, TOutput = unknown> {
  /** Unique, dotted tool identifier (e.g. "credibility.lookup"). */
  name: string;
  /** Human-readable summary of what the tool does. */
  description: string;
  /** JSON-schema describing the tool's input parameters. */
  parameters: JsonSchema;
  /** Handler executed when the tool is invoked. */
  handler: (params: TParams, ctx: ToolContext) => Promise<ToolResult<TOutput>> | ToolResult<TOutput>;
}

/**
 * Tool type with the broadest parameter/output types. Used by the registry
 * and the DEFAULT_TOOLS array so concrete typed tools remain assignable.
 */
export type AnyToolDefinition = ToolDefinition<any, any>;

/** Resolve the inferred parameter type of a tool definition. */
export type ToolParams<T extends ToolDefinition> = T extends ToolDefinition<infer P> ? P : never;
export type ToolOutput<T extends ToolDefinition> = T extends ToolDefinition<unknown, infer O> ? O : never;
