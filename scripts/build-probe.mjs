#!/usr/bin/env node
// Generates src/content/ai-probe-auto.js (a classic script registered at document_start for sites the user
// opts in) from the single source src/content/ai-probe.js. `--check` fails if the generated file is stale.
import { readFileSync, writeFileSync } from 'node:fs';
const src = readFileSync('src/content/ai-probe.js', 'utf8');
const body = src.slice(src.indexOf('export function aiProbe')).replace('export function aiProbe', 'function aiProbe');
const out = `// GENERATED from ai-probe.js by scripts/build-probe.mjs. Do not edit.\n// Registered (opt-in, per site) to run in the page world at document_start, so AI activity from page load is counted.\n(() => {\n${body}\naiProbe();\n})();\n`;
if (process.argv.includes('--check')) {
  let cur = ''; try { cur = readFileSync('src/content/ai-probe-auto.js', 'utf8'); } catch {}
  if (cur !== out) { console.error('ai-probe-auto.js is stale: run node scripts/build-probe.mjs'); process.exit(1); }
  console.log('probe build check passed');
} else { writeFileSync('src/content/ai-probe-auto.js', out); console.log('wrote src/content/ai-probe-auto.js'); }
