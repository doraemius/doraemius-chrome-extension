#!/usr/bin/env node
// Agentic review sign-off. Reads the pull request description's review footer (see docs/review/README.md),
// works out which reviews the changed files require, and fails unless every required review is
// `done` with evidence, or `omitted` with a reason (test and privacy reviews can never be omitted).
//
// CI: node scripts/check-review.mjs --body-file <file> --files-file <file> [--cve-fix]
import { readFileSync, appendFileSync } from 'node:fs';

/** Which paths trigger which review. Order matters only for readability. */
/** @type {[RegExp, string[]][]} */
const RULES = [
  [/^(manifest\.json|src\/background\.js|src\/content\/)/, ['arch', 'feature', 'privacy', 'test']],
  [/^src\/.*\.(css|html)$|^src\/lib\/(render|report-css|badge)\.js$|^store-assets\/|^icons\//, ['design', 'feature', 'test']],
  [/^src\//, ['feature', 'test']],
  [/^scripts\/check-|^docs\/(privacy|PROMISES)\.md$/, ['privacy', 'test']],
  [/^(package(-lock)?\.json|\.nvmrc|deps-policy\.json)$/, ['dependency', 'test']],
  [/^(e2e|test)\//, ['test']],
  [/^\.github\/|^scripts\//, ['arch', 'test']],
];
const NEVER_OMIT = new Set(['test', 'privacy', 'cve']);

/** Bots whose version-bump pull requests are reviewed by the required CI checks instead of a footer. */
const DEPENDENCY_BOTS = new Set(['dependabot[bot]']);
/** Files such a pull request may touch; anything else needs the normal footer. */
const BOT_FILES = /^(package\.json|package-lock\.json|\.github\/workflows\/[^/]+\.ya?ml)$/;

/**
 * @param {string[]} files changed paths
 * @param {{cveFix?: boolean}} [opts] cveFix: a pull request that only patches a known vulnerability
 * @returns {string[]} sorted review names
 */
export function requiredReviews(files, { cveFix = false } = {}) {
  const need = new Set(cveFix ? ['cve'] : ['docs']);
  for (const f of files) for (const [re, reviews] of RULES) if (re.test(f)) { reviews.forEach(r => need.add(r)); break; }
  if (cveFix) for (const r of [...need]) if (!['cve', 'dependency', 'test'].includes(r)) need.delete(r);
  return [...need].sort();
}

/** @param {string} body */
export function parseFooter(body) {
  const i = body.indexOf('<!-- agentic-review -->');
  if (i < 0) return null;
  const rows = new Map();
  for (const line of body.slice(i).split('\n')) {
    const cells = line.split('|').slice(1, -1).map(c => c.trim());
    if (cells.length < 3 || /^-+$/.test(cells[0]) || /^review$/i.test(cells[0])) continue;
    rows.set(cells[0].toLowerCase(), { status: cells[1].toLowerCase(), evidence: cells[2] });
  }
  return rows;
}

/**
 * @param {string} body pull request description
 * @param {string[]} files changed paths
 * @param {{cveFix?: boolean, author?: string}} [opts] author: pull request author login
 */
export function checkReview(body, files, opts = {}) {
  const required = requiredReviews(files, opts);
  if (DEPENDENCY_BOTS.has(opts.author || '') && files.length && files.every(f => BOT_FILES.test(f))) {
    return { signedOff: true, required, problems: [], note: 'automated dependency update: version files only; verified by the required checks (verify, e2e). Docs not required.' };
  }
  const rows = parseFooter(body || '');
  if (!rows) return { signedOff: false, required, problems: ['no review footer (<!-- agentic-review --> table) in the description'] };
  const problems = [];
  for (const r of required) {
    const row = rows.get(r);
    if (!row) { problems.push(`${r}: missing`); continue; }
    if (/<[^>]*>/.test(row.evidence)) { problems.push(`${r}: placeholder evidence (replace the <...> text)`); continue; }
    if (row.status === 'done') { if (!row.evidence) problems.push(`${r}: done without evidence`); }
    else if (row.status === 'omitted') {
      if (NEVER_OMIT.has(r)) problems.push(`${r}: cannot be omitted`);
      else if (!row.evidence) problems.push(`${r}: omitted without a reason`);
    } else problems.push(`${r}: ${row.status || 'no status'}`);
  }
  return { signedOff: problems.length === 0, required, problems };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const arg = n => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
  const body = readFileSync(arg('--body-file'), 'utf8');
  const files = readFileSync(arg('--files-file'), 'utf8').split('\n').filter(Boolean);
  const res = checkReview(body, files, { cveFix: process.argv.includes('--cve-fix'), author: arg('--author') || '' });
  const report = [`### Agentic review sign-off: ${res.signedOff ? 'SIGNED OFF' : 'NOT SIGNED OFF'}`, '',
    res.note ? `Signed off as an ${res.note}` : `Required for these changes: ${res.required.join(', ')}`, '', ...res.problems.map(p => `- ${p}`)].join('\n');
  console.log(report);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, report + '\n');
  process.exit(res.signedOff ? 0 : 1);
}
