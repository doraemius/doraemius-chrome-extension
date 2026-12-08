# Instructions for coding agents (and humans in a hurry)

New here? [ONBOARD.md](ONBOARD.md) gets you to a passing `npm run verify` and `npm run e2e`.

Read these first, in order: [docs/PROMISES.md](docs/PROMISES.md) (what must never break),
[docs/FEATURES.md](docs/FEATURES.md) (what exists and how it is verified), [docs/DESIGN.md](docs/DESIGN.md) (UI rules),
[docs/review/README.md](docs/review/README.md) (reviews and sign-off),
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) (where things live), [docs/TESTING.md](docs/TESTING.md)
(how to prove a change), [docs/WORKFLOW.md](docs/WORKFLOW.md) (who does what).
Records: [EVIDENCE](docs/EVIDENCE.md) (what was found) · [ADJUDICATION](docs/ADJUDICATION.md) (what was decided)
· [PROVENANCE](docs/PROVENANCE.md) (where things come from) · [ABLATION](docs/ABLATION.md) (which rules are guarded).

## Rules
1. **Test first.** Write a failing test in `test/core.test.mjs` (pure logic) or a check in `e2e/run.mjs`
   (browser behaviour), watch it fail, then change the code. Say in the PR which test failed before.
2. **`npm run verify` must be green** before every commit; run `npm run e2e` for anything that touches the
   panel, the worker, content scripts or the manifest.
3. **Never add** a network call, a runtime dependency, remote code, `eval`, or a permission. The guards in
   `scripts/` will fail; do not weaken them, and do not use `// no-network-check: allow` to get around them.
4. **Content functions are serialized** (`src/content/*.js` run via `chrome.scripting.executeScript`): no
   imports or outer variables inside them; no `chrome.*` there (lint enforces).
5. **`onMessage` listeners are never `async`** (lint enforces; see docs/EVIDENCE.md, bug E1).
6. **A new detection needs a positive and a negative control**, and the claim it makes in the UI must match
   what the evidence can prove (`seen` / `likely` / `possible`).
7. **Edit `src/content/ai-probe.js`, never `ai-probe-auto.js`**; regenerate with `node scripts/build-probe.mjs`.
8. **Record what you learn**: a bug found, a limit of Chrome, a rejected approach → `docs/EVIDENCE.md`.
9. **Fill the review footer** in the pull request (docs/review/README.md): run each required checklist,
   write real evidence; `incomplete`/`failing` when true. The *Agentic review sign-off* check enforces it.
10. **Dependencies**: none at runtime; development tools only via docs/review/DEPENDENCY.md and `deps-policy.json`.
11. **CVE patches**: docs/review/CVE.md; label `cve-fix` only when the change just patches a vulnerability.
12. **Releases** follow docs/RELEASE.md; store rules are in docs/STORE.md. Never commit `e2e/results.json`
    except in a release pull request.
13. **Never merge or approve.** Open the pull request; the maintainer approves and merges. Ask before changing
    repository or account settings.
14. **New rule or guard → ablation entry** in `scripts/ablate.mjs`; `npm run ablate -- <id>` must say `caught`.
15. **Decisions** the evidence does not settle go to the maintainer, then to docs/ADJUDICATION.md.
16. **Sources**: a list, number or claim taken from somewhere gets its origin in docs/PROVENANCE.md.
17. Run `npm run hooks` once; check the footer with `npm run review -- <file>` before opening the pull request.
18. Do not commit page captures (HAR/MHTML), cookies, or anything from a real person's browsing.
