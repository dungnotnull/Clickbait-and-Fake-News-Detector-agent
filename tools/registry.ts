import Ajv, { type JSONSchemaType, type ValidateFunction } from 'ajv';
import type { AnyToolDefinition, ToolContext, ToolDefinition, ToolResult } from './types.js';
import { getLogger } from '../scripts/utils/logger.js';

const logger = getLogger();

/**
 * Skill-registry pattern: tools are registered once, resolved by name, and
 * executed with schema-validated parameters. Agents (and the pipeline) invoke
 * tools dynamically via {@link ToolRegistry.execute} instead of calling
 * helper functions directly, which keeps the analysis surface modular and
 * discoverable.
 */
export class ToolRegistry {
  private readonly tools = new Map<string, AnyToolDefinition>();
  private readonly ajv: Ajv;
  private readonly validators = new Map<string, ValidateFunction>();

  constructor() {
    this.ajv = new Ajv({ allErrors: true, strict: false, useDefaults: true });
  }

  register(tool: ToolDefinition): this {
    if (this.tools.has(tool.name)) {
      throw new Error(`Tool already registered: ${tool.name}`);
    }
    this.tools.set(tool.name, tool as AnyToolDefinition);
    this.validators.set(
      tool.name,
      this.ajv.compile(tool.parameters as unknown as JSONSchemaType<unknown>),
    );
    logger.debug('Tool registered', { tool: tool.name });
    return this;
  }

  registerAll(tools: ToolDefinition[]): this {
    for (const tool of tools) this.register(tool);
    return this;
  }

  has(name: string): boolean {
    return this.tools.has(name);
  }

  get(name: string): AnyToolDefinition {
    const tool = this.tools.get(name);
    if (!tool) throw new Error(`Unknown tool: ${name}`);
    return tool;
  }

  list(): Array<{ name: string; description: string }> {
    return Array.from(this.tools.values()).map((t) => ({ name: t.name, description: t.description }));
  }

  /**
   * Validate parameters against the tool's JSON schema without executing.
   * Returns a list of human-readable error messages (empty when valid).
   */
  validateParams(name: string, params: unknown): string[] {
    const validate = this.validators.get(name);
    if (!validate) return [];
    const ok = validate(params);
    if (ok) return [];
    return (validate.errors ?? []).map((e) => `${name}: ${e.instancePath || '(root)'} ${e.message ?? 'invalid'}`);
  }

  /**
   * Execute a registered tool by name. Parameters are schema-validated
   * first; validation failures are returned as a non-OK ToolResult.
   */
  async execute<T = unknown>(
    name: string,
    params: Record<string, unknown>,
    ctx: ToolContext,
  ): Promise<ToolResult<T>> {
    this.get(name);
    const errors = this.validateParams(name, params);
    if (errors.length > 0) {
      return { ok: false, error: errors.join('; ') };
    }
    const tool = this.get(name);
    try {
      const result = await tool.handler(params, ctx);
      return result as ToolResult<T>;
    } catch (error) {
      logger.error('Tool execution failed', { tool: name, error: (error as Error).message });
      return { ok: false, error: (error as Error).message };
    }
  }

  /** Synchronous variant for purely deterministic tools. */
  executeSync<T = unknown>(
    name: string,
    params: Record<string, unknown>,
    ctx: ToolContext,
  ): ToolResult<T> {
    this.get(name);
    const errors = this.validateParams(name, params);
    if (errors.length > 0) {
      return { ok: false, error: errors.join('; ') };
    }
    const tool = this.get(name);
    try {
      const result = tool.handler(params, ctx);
      if (result instanceof Promise) {
        throw new Error(`Tool ${name} is asynchronous; use execute() instead of executeSync()`);
      }
      return result as ToolResult<T>;
    } catch (error) {
      logger.error('Tool (sync) execution failed', { tool: name, error: (error as Error).message });
      return { ok: false, error: (error as Error).message };
    }
  }
}

/** A handler factory helper to build a successful ToolResult. */
export function ok<T>(data: T, tokensUsed?: number): ToolResult<T> {
  return tokensUsed !== undefined ? { ok: true, data, tokensUsed } : { ok: true, data };
}

/** A handler factory helper to build a failure ToolResult. */
export function err(error: string): ToolResult<never> {
  return { ok: false, error };
}
