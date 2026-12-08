#!/usr/bin/env node
// Builds dist/doraemius-<version>.zip for Chrome Web Store upload (runs checks first).
import { readFileSync, mkdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const { version } = JSON.parse(readFileSync('manifest.json', 'utf8'));
execFileSync('node', ['scripts/check-no-network.mjs', 'src'], { stdio: 'inherit' });
execFileSync('node', ['scripts/check-manifest.mjs'], { stdio: 'inherit' });
mkdirSync('dist', { recursive: true });
const out = `dist/doraemius-${version}.zip`;
rmSync(out, { force: true });
execFileSync('zip', ['-r', '-X', out, 'manifest.json', 'src', 'icons', 'LICENSE', '-x', '*.DS_Store', '-x', 'src/types.d.ts'], { stdio: 'inherit' });
console.log(`packaged ${out}`);
