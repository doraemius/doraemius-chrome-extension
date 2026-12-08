#!/usr/bin/env node
// Dependency gate: no runtime dependencies; every dev dependency must be on the allowlist in
// deps-policy.json with a reason; banned packages fail even if listed. See docs/review/DEPENDENCY.md.
import { readFileSync } from 'node:fs';

/** @returns {string[]} problems */
export function checkDeps(pkg, policy) {
  const problems = [];
  for (const k of ['dependencies', 'optionalDependencies', 'peerDependencies', 'bundleDependencies']) {
    for (const name of Object.keys(pkg[k] || {})) problems.push(`${name}: runtime dependency (${k}) not allowed`);
  }
  for (const name of Object.keys(pkg.devDependencies || {})) {
    if (policy.banned[name]) problems.push(`${name}: banned (${policy.banned[name]})`);
    else if (!policy.dev[name]) problems.push(`${name}: not in deps-policy.json; add it with a reason after a dependency review`);
  }
  return problems;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const problems = checkDeps(JSON.parse(readFileSync('package.json', 'utf8')), JSON.parse(readFileSync('deps-policy.json', 'utf8')));
  if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
  console.log('dependency policy check passed');
}
