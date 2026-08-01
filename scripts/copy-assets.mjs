#!/usr/bin/env node
/**
 * Build post-step: copies the non-TS static assets (configuration and JSON
 * schemas) into the compiled `dist/` tree so the built package is runnable
 * without the TypeScript source tree.
 */
import { cpSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const targets = [
  ['config/default.json', 'dist/config/default.json'],
  ['config/schema.json', 'dist/config/schema.json'],
];

for (const [src, dest] of targets) {
  const srcPath = resolve(root, src);
  const destPath = resolve(root, dest);
  if (!existsSync(srcPath)) {
    throw new Error(`copy-assets: source not found: ${srcPath}`);
  }
  mkdirSync(dirname(destPath), { recursive: true });
  cpSync(srcPath, destPath);
  console.log(`copied ${src} -> ${dest}`);
}

// Copy the entire JSON schema directory.
mkdirSync(resolve(root, 'dist/assets/schemas'), { recursive: true });
cpSync(resolve(root, 'assets/schemas'), resolve(root, 'dist/assets/schemas'), { recursive: true });
console.log('copied assets/schemas -> dist/assets/schemas');
