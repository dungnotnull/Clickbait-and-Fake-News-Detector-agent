import type { LogLevel, LogFormat } from '../../config/index.js';

const LEVEL_PRIORITY: Record<LogLevel, number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
};

export interface LogEntry {
  timestamp: string;
  level: LogLevel;
  message: string;
  context?: Record<string, unknown>;
  agent?: string;
  durationMs?: number;
}

export class Logger {
  private readonly minLevel: number;
  private readonly format: LogFormat;

  constructor(level: LogLevel = 'info', format: LogFormat = 'json') {
    this.minLevel = LEVEL_PRIORITY[level];
    this.format = format;
  }

  private output(entry: LogEntry): void {
    if (LEVEL_PRIORITY[entry.level] < this.minLevel) {
      return;
    }

    if (this.format === 'json') {
      const output: Record<string, unknown> = {
        timestamp: entry.timestamp,
        level: entry.level,
        message: entry.message,
      };
      if (entry.agent) output.agent = entry.agent;
      if (entry.context) output.context = entry.context;
      if (entry.durationMs !== undefined) output.durationMs = entry.durationMs;
      console.error(JSON.stringify(output));
    } else {
      const parts: string[] = [`[${entry.timestamp}] [${entry.level.toUpperCase()}]`];
      if (entry.agent) parts.push(`[${entry.agent}]`);
      parts.push(entry.message);
      if (entry.context) parts.push(JSON.stringify(entry.context));
      if (entry.durationMs !== undefined) parts.push(`(${entry.durationMs}ms)`);
      console.error(parts.join(' '));
    }
  }

  debug(message: string, context?: Record<string, unknown>, agent?: string): void {
    this.output({
      timestamp: new Date().toISOString(),
      level: 'debug',
      message,
      context,
      agent,
    });
  }

  info(message: string, context?: Record<string, unknown>, agent?: string): void {
    this.output({
      timestamp: new Date().toISOString(),
      level: 'info',
      message,
      context,
      agent,
    });
  }

  warn(message: string, context?: Record<string, unknown>, agent?: string): void {
    this.output({
      timestamp: new Date().toISOString(),
      level: 'warn',
      message,
      context,
      agent,
    });
  }

  error(message: string, context?: Record<string, unknown>, agent?: string): void {
    this.output({
      timestamp: new Date().toISOString(),
      level: 'error',
      message,
      context,
      agent,
    });
  }

  timed<T>(label: string, fn: () => Promise<T>, agent?: string): Promise<T> {
    const start = Date.now();
    this.debug(`Started: ${label}`, undefined, agent);
    return fn().then((result) => {
      const durationMs = Date.now() - start;
      this.debug(`Completed: ${label}`, { durationMs }, agent);
      return result;
    }).catch((err) => {
      const durationMs = Date.now() - start;
      this.error(`Failed: ${label}`, { durationMs, error: err.message }, agent);
      throw err;
    });
  }
}

let defaultLogger: Logger | null = null;

export function getLogger(level?: LogLevel, format?: LogFormat): Logger {
  if (!defaultLogger || (level && format)) {
    defaultLogger = new Logger(level ?? 'info', format ?? 'json');
  }
  return defaultLogger;
}

export function resetLogger(): void {
  defaultLogger = null;
}
