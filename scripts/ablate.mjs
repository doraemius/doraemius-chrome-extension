#!/usr/bin/env node
// Ablation: switch off one rule at a time in a throwaway copy of the repo and check that a test notices.
// A rule whose removal no test notices is unguarded: it can break silently. See docs/ABLATION.md.
// Usage: npm run ablate            all ablations (unit tests; ~1 s each)
//        npm run ablate -- <id>    one ablation
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** Name of the unit test that keeps ABLATIONS in step with the code; not evidence that a rule is guarded. */
const BOOKKEEPING = 'ablation list still matches the code';

/** Each ablation removes one rule. `find` must occur exactly once in `file`. */
export const ABLATIONS = [
  { id: 'chat-box-required', file: 'src/lib/network.js', why: 'unlisted AI chat needs a chat box, not just the word AI',
    find: "if (!placeholders.some(p => COMPOSER.test(String(p).trim()))) return null;", replace: '' },
  { id: 'ai-self-description', file: 'src/lib/network.js', why: 'unlisted AI chat needs the page to call itself AI',
    find: "if (!AI_SELF.test(`${title} ${metaDesc}`)) return null;", replace: '' },
  { id: 'path-entries', file: 'src/lib/network.js', why: '"host/path" AI-site entries match only that page',
    find: "return host === p.slice(0, i) && (path === base || path.startsWith(base + '/'));", replace: "return host === p.slice(0, i);" },
  { id: 'own-api-not-direct', file: 'src/lib/network.js', why: "an AI site's own API is not a direct third-party call",
    find: 'const sameSite = pageHost && siteOf(h) === siteOf(pageHost);', replace: 'const sameSite = false;' },
  { id: 'badge-count-floor', file: 'src/lib/score.js', why: 'a yellow/red AI row always shows a number',
    find: "count: level === 'green' ? found : Math.max(found, kinds.length, n.aiSite ? 1 : 0, 1) });", replace: 'count: found });' },
  { id: 'ip-redaction', file: 'src/lib/format.js', why: 'IP addresses embedded in host names are removed from reports',
    find: 'export function redactEmbeddedIp(s) {', replace: 'export function redactEmbeddedIp(s) {\n  return s;' },
  { id: 'placeholder-evidence', file: 'scripts/check-review.mjs', why: 'template <...> text cannot sign off a review',
    find: "if (/<[^>]*>/.test(row.evidence)) {", replace: 'if (false) {' },
  { id: 'dependabot-scope', file: 'scripts/check-review.mjs', why: 'the Dependabot exception covers version files only',
    find: 'files.every(f => BOT_FILES.test(f))', replace: 'true' },
  { id: 'crx-key-check', file: 'scripts/crx.mjs', why: 'a CRX is accepted only if signed by our key',
    find: 'return buf.subarray(12, 12 + len).includes(keyDer);', replace: 'return true;' },
  { id: 'key-outside-repo', file: 'scripts/crx.mjs', why: 'the signing key may not live inside the repository',
    find: "if (!rel.startsWith('..') && !isAbsolute(rel)) return", replace: 'if (false) return' },
  { id: 'keychain-asks', file: 'scripts/crx.mjs', why: 'the Keychain copy of the key asks for Touch ID or a password on every read',
    find: '-l "Doraemius CWS signing key" -T "" -w', replace: '-l "Doraemius CWS signing key" -w' },
  { id: 'doc-orphans', file: 'scripts/check-docs.mjs', why: 'every doc is linked from another doc',
    find: "if (!ROOTS.test(path) && !linked.has(path)) problems.push", replace: 'if (false) problems.push' },
  { id: 'doc-anchors', file: 'scripts/check-docs.mjs', why: 'a link to #section must find that heading',
    find: "if (hash && file && !anchors[file].has(hash)) problems.push", replace: 'if (false) problems.push' },
  { id: 'permission-budget', file: 'scripts/check-manifest.mjs', why: 'no optional permission beyond the budget',
    find: 'if (!ALLOWED_OPTIONAL.has(p)) errs.push', replace: 'if (false) errs.push' },
  { id: 'workflow-trigger', file: '.github/workflows/cve-label.yml', why: 'no workflow uses pull_request_target, which GitHub blocks',
    find: '  pull_request:\n', replace: '  pull_request_target:\n' },
  { id: 'audit-must-answer', file: 'scripts/cve-diff.mjs', why: 'an audit that did not run is an error, not "no vulnerabilities"',
    find: 'if (!valid || audit.error) throw', replace: 'if (!valid) return new Set(); if (false) throw' },
  { id: 'cve-fix-adds-none', file: 'scripts/cve-diff.mjs', why: 'a pull request that adds an advisory is not a CVE fix',
    find: 'if (added.length) console.error', replace: 'if (false) console.error' },
  { id: 'watch-exit-code', file: 'scripts/check-advisories.mjs', why: 'the daily watch is told that a patch is needed',
    find: 'process.exitCode = lines.length ? 3 : 0;', replace: 'process.exitCode = 0;' },
  { id: 'watch-opens-issue', file: '.github/workflows/security.yml', why: 'exit code 3 from the audit opens the cve issue',
    find: "if: steps.audit.outputs.code == '3'", replace: "if: steps.audit.outputs.code == '1'" },
  { id: 'hidden-failure', file: 'scripts/check-workflows.mjs', why: 'a workflow line may not end in || true unless something checks the result',
    find: "&& !runs(line.match(/# checked-by: (\\S+)/)?.[1])) problems.push", replace: '&& false) problems.push' },
  { id: 'audit-exit-code', file: '.github/workflows/cve-label.yml', why: 'a failed comparison piped to tee fails the step',
    find: '    shell: bash\n', replace: '    shell: sh\n' },
];

function copyRepo() {
  const dir = mkdtempSync(join(tmpdir(), 'dor-ablate-'));
  for (const f of execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' }).split('\n').filter(Boolean)) cpSync(f, join(dir, f), { recursive: true });
  symlinkSync(join(process.cwd(), 'node_modules'), join(dir, 'node_modules'));
  return dir;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const only = process.argv[2];
  const list = only ? ABLATIONS.filter(a => a.id === only) : ABLATIONS;
  if (!list.length) { console.error(`unknown ablation ${only}; ids: ${ABLATIONS.map(a => a.id).join(', ')}`); process.exit(2); }
  // Baseline: the untouched copy must pass, or every "caught" below means nothing.
  const base = copyRepo();
  const ok = spawnSync('node', ['--test', 'test/'], { cwd: base, encoding: 'utf8' });
  rmSync(base, { recursive: true, force: true });
  if (ok.status !== 0) { console.error('baseline: unit tests fail on the untouched copy; fix that first'); process.exit(2); }
  console.log('baseline: untouched copy passes');
  let unguarded = 0;
  for (const a of list) {
    const dir = copyRepo();
    const path = join(dir, a.file);
    const src = readFileSync(path, 'utf8');
    if (src.split(a.find).length !== 2) { console.log(`STALE   ${a.id}: the rule's code was not found once in ${a.file}; update ABLATIONS`); unguarded++; rmSync(dir, { recursive: true, force: true }); continue; }
    writeFileSync(path, src.replace(a.find, a.replace));
    const r = spawnSync('node', ['--test', '--test-reporter=tap', 'test/'], { cwd: dir, encoding: 'utf8' });
    // The bookkeeping test below fails whenever any rule's line is changed, so it proves nothing about the rule.
    const failed = [...(r.stdout || '').matchAll(/^not ok \d+ - (.+)$/gm)].map(m => m[1]).filter(t => !t.startsWith(BOOKKEEPING));
    if (r.status !== 0 && failed.length) console.log(`caught  ${a.id}: ${failed.length} test(s) failed, e.g. "${failed[0].slice(0, 90)}"`);
    else { console.log(`MISSED  ${a.id}: no test failed with "${a.why}" switched off`); unguarded++; }
    rmSync(dir, { recursive: true, force: true });
  }
  console.log(`${list.length - unguarded}/${list.length} ablations caught`);
  process.exit(unguarded ? 1 : 0);
}
