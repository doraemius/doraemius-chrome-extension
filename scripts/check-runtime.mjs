#!/usr/bin/env node
// Runtime version gate: the Node major in .nvmrc must be an LTS line that is not end-of-life and has more
// than 90 days of support left. Source: https://github.com/nodejs/Release (schedule.json).
// Used by .github/workflows/security.yml (daily). See docs/review/CVE.md.
// Exit: 0 supported · 3 patch needed · anything else: the schedule could not be read.
import { readFileSync } from 'node:fs';

const SCHEDULE = 'https://raw.githubusercontent.com/nodejs/Release/main/schedule.json';

/** @returns {string[]} problems */
export function checkRuntime(major, schedule, today = new Date()) {
  const line = schedule?.[`v${major}`];
  // A file that is not the schedule must not read as "unsupported" or "supported".
  const bad = d => typeof d !== 'string' || Number.isNaN(new Date(d).getTime());
  if (!Object.keys(schedule || {}).some(k => /^v\d/.test(k)) || (line && (bad(line.end) || (line.lts && bad(line.lts))))) throw new Error('release schedule: unexpected content');
  if (!line) return [`Node ${major}: not in the release schedule`];
  const problems = [];
  if (!line.lts || new Date(line.lts) > today) problems.push(`Node ${major}: not an LTS line yet`);
  const daysLeft = (new Date(line.end).getTime() - today.getTime()) / 864e5;
  if (daysLeft <= 0) problems.push(`Node ${major}: end of life since ${line.end}`);
  else if (daysLeft < 90) problems.push(`Node ${major}: end of life on ${line.end} (${Math.round(daysLeft)} days); move .nvmrc to the current LTS`);
  return problems;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const major = readFileSync('.nvmrc', 'utf8').trim().replace(/^v/, '').split('.')[0];
  const res = await fetch(SCHEDULE);
  if (!res.ok) throw new Error(`release schedule: HTTP ${res.status}`);
  const problems = checkRuntime(major, await res.json());
  if (problems.length) { console.error(problems.join('\n')); process.exit(3); }
  console.log(`runtime check passed: Node ${major} is a supported LTS line`);
}
