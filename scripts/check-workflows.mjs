#!/usr/bin/env node
// Finds ways a GitHub workflow can fail without anyone noticing (docs/EVIDENCE.md E20-E22). Text rules, not a YAML
// parser: it catches the forms listed here and no others, and it also flags a quoted `|` (write it another way). Run on the real workflows by the unit tests.
// A deliberate `|| true` needs `# checked-by: <script>` on the same line, and the workflow must run that script.
// pull_request_target is not used in this repository: GitHub's default policy blocks it on public ones.

/** @param {string} src workflow text @returns {string[]} problems */
export function checkWorkflow(src) {
  const problems = [];
  const pipefail = /^defaults:\n {2}run:\n {4}shell: bash$/m.test(src);
  const runs = name => src.split('\n').some(l => l.replace(/(^|\s)#.*$/, '').includes(`node scripts/${name}`));
  for (const line of src.split('\n')) {
    if (/^\s*#/.test(line)) continue;
    if (/\bpull_request_target\b/.test(line)) problems.push(`pull_request_target is not used here (blocked by GitHub's default policy): ${line.trim()}`);
    if (!pipefail && /[^|]\|\s*[^|\s]/.test(line)) problems.push(`pipe without "shell: bash" loses the exit code: ${line.trim()}`);
    if (/\|\|\s*(true|:)(?![\w-])/.test(line) && !runs(line.match(/# checked-by: (\S+)/)?.[1])) problems.push(`hides a failure: ${line.trim()}`);
    const shell = line.match(/^\s*(?:- )?shell:\s*(.*?)\s*$/)?.[1];
    if (shell !== undefined && shell !== 'bash') problems.push(`only "shell: bash" keeps pipefail: ${line.trim()}`);
    if (/continue-on-error:\s*true/.test(line)) problems.push(`continue-on-error hides a failure: ${line.trim()}`);
  }
  return problems;
}
