# Contributing

Thanks for helping. The short version: **test first, keep the promises, keep it small.**

## Workflow
1. Open or pick an issue. For a detection change, say which site shows the problem (public pages only).
2. Branch from `main`.
3. **Red:** add a test that fails because of the bug or the missing feature.
   - Pure logic (scoring, detection rules, text): `test/core.test.mjs`, run `npm test`.
   - Anything in the browser (panel, worker, page reading, permissions): `e2e/run.mjs` plus a local
     fixture page in `e2e/fixtures.mjs`, run `npm run e2e`. The toolbar click, the keyboard shortcut, Chrome's permission prompt and built-in
     AI are not covered by our harness: check those by hand and say so (docs/TESTING.md, last section).
4. **Green:** smallest change that passes.
5. **Refactor**, then `npm run verify` (and `npm run e2e` when relevant). With `npm run hooks` on, verify runs
   before each commit and verify + ablation before each push. New rule or guard: add it to `npm run ablate`
   (docs/ABLATION.md).
6. Write the description with the **review footer** (docs/review/README.md), check it with
   `npm run review -- <file>`, then open the pull request. CI runs more than `npm run verify` does on your machine: its
   `verify` job also runs `npm run audit` and `npm run runtime`, and the `e2e` job follows if it passes (`ablate` is not in CI). The
   *Agentic review sign-off* check must be green. Those two jobs and the
   sign-off, plus one approving review by someone other than the person who made the most recent reviewable push, and a branch up to date with `main`, are required to merge. In this project the
   maintainer gives that approval.

## Quality bar
| Gate | Command | Fails when |
|---|---|---|
| Lint | `npm run lint` | ESLint (strict flat config), incl. no `async` onMessage listener |
| Doc lint | `npm run lint:docs` | broken link or anchor, unclosed code fence, missing or second H1, trailing space, tab, no final newline, uneven table, doc nothing links to |
| Types | `npm run typecheck` | TypeScript checks the JavaScript (`checkJs`) |
| Privacy guards | `npm run check` | a network API it knows, without an allow mark, extra permission, runtime dependency, stale probe build |
| Dependencies | `npm run deps`, `npm run audit` | package not on `deps-policy.json`, banned, runtime dependency, known vulnerability, bad signature |
| Runtime | `npm run runtime` | `.nvmrc` Node line is not LTS or within 90 days of end of life |
| Unit + coverage | `npm run coverage` | a test fails, or any line, branch or function in `src/lib` is not run by a test (gate is 100 %) |
| End to end | `npm run e2e` | any of the feature checks in `e2e/run.mjs` fails |
| Ablation | `npm run ablate` | switching off a guarded rule makes no test fail |

Coverage counts `src/lib` only. Browser-side files (`background.js`, `sidepanel.js`, `content/`) are
covered by the end-to-end checks, listed by feature in docs/FEATURES.md.

First-time contributors: GitHub asks the maintainer to approve the first workflow run of a fork's pull
request. If later checks do not start, look at the pull request page for a waiting approval. Releases: docs/RELEASE.md.

## Style
Plain modern JavaScript (ES modules), no build step, JSDoc types where TypeScript needs help.
Write UI text in plain words; say what the evidence shows, not more.
