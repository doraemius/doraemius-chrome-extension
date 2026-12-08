#!/usr/bin/env node
// Doc lint for every Markdown file in the repository (no dependencies).
// Rules: broken relative link · missing anchor · unclosed code fence · no H1 · more than one H1 ·
// trailing whitespace · no final newline · tab character · orphan doc (nothing links to it) ·
// table column count. Usage: npm run lint:docs
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';

/** Files GitHub or agents open directly, so nothing has to link to them. */
const ROOTS = /^(README\.md|AGENTS\.md|CONTRIBUTING\.md|SECURITY\.md|CODE_OF_CONDUCT\.md|docs\/index\.md|\.github\/.*)$/;
/** GitHub templates become pull request and issue bodies: no H1 there. */
const NO_TITLE = /^\.github\//;

/** GitHub's heading anchor: lower case, punctuation dropped, spaces to hyphens. */
export function slug(heading) {
  return heading.trim().toLowerCase().replace(/`/g, '').replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-');
}

/** Lines outside fenced code and front matter, with their numbers; plus whether a fence was left open. */
function prose(text) {
  const out = []; let fence = null; let front = text.startsWith('---\n');
  text.split('\n').forEach((line, i) => {
    if (front) { if (i > 0 && line === '---') front = false; return; }
    const f = line.match(/^\s*(```|~~~)/);
    if (f) { fence = fence === null ? f[1] : (f[1] === fence ? null : fence); return; }
    if (fence === null) out.push({ line, n: i + 1 });
  });
  return { lines: out, open: fence !== null };
}

const cells = line => line.replace(/`[^`]*`/g, 'C').replace(/\\\|/g, 'P').replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|').length;

/** @param {Record<string, string>} files path -> content  @returns {string[]} problems */
export function lintDocs(files) {
  const problems = [];
  const anchors = {}; const linked = new Set();
  for (const [path, text] of Object.entries(files)) {
    const { lines } = prose(text);
    const seen = {};
    anchors[path] = new Set(lines.filter(l => /^#{1,6}\s/.test(l.line)).map(l => {
      const s = slug(l.line.replace(/^#+\s*/, '')); const k = seen[s] = (seen[s] ?? -1) + 1; return k ? `${s}-${k}` : s;
    }));
  }
  for (const [path, text] of Object.entries(files)) {
    const at = n => `${path}:${n}`;
    const { lines, open } = prose(text);
    if (open) problems.push(`${path}: unclosed code fence`);
    const h1 = lines.filter(l => /^#\s/.test(l.line));
    if (!h1.length && !NO_TITLE.test(path)) problems.push(`${path}: no H1 (start with "# Title")`);
    if (h1.length > 1) problems.push(`${at(h1[1].n)}: more than one H1`);
    if (text.length && !text.endsWith('\n')) problems.push(`${path}: no final newline`);
    text.split('\n').forEach((line, i) => {
      if (/[ \t]+$/.test(line)) problems.push(`${at(i + 1)}: trailing whitespace`);
      if (line.includes('\t')) problems.push(`${at(i + 1)}: tab character`);
    });
    let width = 0;
    for (const { line, n } of lines) {
      if (/^\s*\|/.test(line)) {
        if (!width) width = cells(line);
        else if (!/^\s*\|[\s:|-]+\|\s*$/.test(line) && cells(line) !== width) problems.push(`${at(n)}: table column count ${cells(line)}, header has ${width}`);
      } else width = 0;
      for (const m of line.replace(/`[^`]*`/g, '').matchAll(/\]\(([^)\s]+)\)/g)) {
        const [target, hash] = m[1].split('#');
        if (/^[a-z]+:/i.test(target)) continue;
        const dest = target ? normalize(join(dirname(path), target)).replace(/\/$/, '') : path;
        const file = files[dest] !== undefined ? dest : files[`${dest}.md`] !== undefined ? `${dest}.md` : null;
        if (target && !file && !(/** @type {any} */ (files).__exists?.(dest))) { problems.push(`${at(n)}: broken link ${m[1]}`); continue; }
        if (file && file !== path) linked.add(file);
        if (hash && file && !anchors[file].has(hash)) problems.push(`${at(n)}: missing anchor #${hash} in ${file}`);
      }
    }
  }
  for (const path of Object.keys(files)) if (!ROOTS.test(path) && !linked.has(path)) problems.push(`${path}: orphan doc (no other doc links to it)`);
  return problems;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const paths = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '*.md'], { encoding: 'utf8' }).split('\n').filter(Boolean);
  /** @type {any} */
  const files = Object.fromEntries(paths.map(p => [p, readFileSync(p, 'utf8')]));
  const all = new Set(execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' }).split('\n').map(p => normalize(p)));
  Object.defineProperty(files, '__exists', { value: p => all.has(p) || [...all].some(f => f.startsWith(p + '/')), enumerable: false });
  const problems = lintDocs(files);
  if (problems.length) { console.error(problems.join('\n')); console.error(`doc lint: ${problems.length} problem(s) in ${paths.length} files`); process.exit(1); }
  console.log(`doc lint passed (${paths.length} Markdown files)`);
}
