#!/usr/bin/env node

import { createServer } from 'node:http';
import { getMetrics } from './utils/metrics.js';
import { getLogger } from './utils/logger.js';

const logger = getLogger('info', 'json');

interface MetricsServerArgs {
  port: number;
  host: string;
}

function parseArgs(argv: string[]): MetricsServerArgs {
  const args: MetricsServerArgs = { port: 9100, host: '127.0.0.1' };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i]!;
    const next = argv[i + 1];
    if ((a === '--port' || a === '-p') && next) { args.port = Number(next); i++; }
    else if ((a === '--host') && next) { args.host = next; i++; }
  }
  return args;
}

function main(): void {
  const { port, host } = parseArgs(process.argv);
  const metrics = getMetrics();

  const server = createServer((req, res) => {
    if (req.url === '/metrics' || req.url === '/') {
      res.writeHead(200, { 'Content-Type': 'text/plain; version=0.0.4; charset=utf-8' });
      res.end(metrics.formatPrometheus());
      return;
    }
    if (req.url === '/healthz') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'ok' }));
      return;
    }
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('not found\n');
  });

  server.listen(port, host, () => {
    logger.info('Metrics server listening', { port, host, endpoint: `/metrics` });
    console.log(`Metrics server listening on http://${host}:${port}/metrics`);
    console.log('Press Ctrl+C to stop.');
  });

  const shutdown = (sig: string): void => {
    logger.info('Shutting down metrics server', { signal: sig });
    server.close(() => process.exit(0));
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main();
