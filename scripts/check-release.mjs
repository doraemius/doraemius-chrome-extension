#!/usr/bin/env node
// Release consistency: manifest.json and package.json versions match, docs/releases/v<version>.md exists, and
// the README's Releases table links it. Runs in `npm run check`; release.yml also checks the git tag.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

/** @param {string} root  @param {{manifest?: any, pkg?: any}} [override] for tests  @returns {string[]} */
export function checkRelease(root, override = {}) {
  const read = f => JSON.parse(readFileSync(join(root, f), 'utf8'));
  const m = override.manifest || read('manifest.json');
  const p = override.pkg || read('package.json');
  const errs = [];
  if (m.version !== p.version) errs.push(`manifest.json version ${m.version} ≠ package.json version ${p.version}`);
  const note = `docs/releases/v${m.version}.md`;
  if (!existsSync(join(root, note))) errs.push(`${note}: missing (one release note per version)`);
  else if (!readFileSync(join(root, 'README.md'), 'utf8').includes(`(${note})`)) errs.push(`README.md Releases table does not link ${note}`);
  return errs;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const errs = checkRelease('.');
  const tag = process.argv[2];
  if (tag && tag !== `v${JSON.parse(readFileSync('manifest.json', 'utf8')).version}`) errs.push(`tag ${tag} does not match manifest version`);
  if (errs.length) { console.error(errs.join('\n')); process.exit(1); }
  console.log('release check passed');
}
