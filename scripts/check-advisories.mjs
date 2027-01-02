#!/usr/bin/env node
// Lists the advisories in an `npm audit --json` result, one per line, for the daily watch (security.yml).
// Exit: 0 none · 3 at least one (patch needed) · anything else: the audit did not run. npm itself exits 1 for both
// an advisory and an unreachable registry, so its exit code cannot decide whether to open an issue.
// Usage: node scripts/check-advisories.mjs audit.json
import { readFileSync } from 'node:fs';
import { advisories } from './cve-diff.mjs';

/** @returns {string[]} advisories of severity low or higher, like `npm audit --audit-level=low` */
export function advisoryLines(audit) {
  advisories(audit); // throws when the audit did not run
  const lines = new Set();
  for (const v of Object.values(audit.vulnerabilities)) {
    for (const via of v.via) if (typeof via === 'object' && via.severity !== 'info') lines.add(`${via.name} (${via.severity}): ${via.title} ${via.url}`);
  }
  return [...lines].sort();
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const lines = advisoryLines(JSON.parse(readFileSync(process.argv[2], 'utf8')));
  console.log(lines.join('\n') || 'no known vulnerabilities');
  process.exitCode = lines.length ? 3 : 0;
}
