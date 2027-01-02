# Onboarding (humans and agents)

From a fresh machine to a verified change in about 15 minutes. Every step has a **readiness check**: do not go on
until it passes.

## 1. Tools
| Need | Version | Check |
|---|---|---|
| Node.js | the LTS line in `.nvmrc` (currently 26) | `node -v` starts with `v26` |
| npm | comes with Node | `npm -v` |
| git, unzip | any recent | `git --version && unzip -v \| head -1` |
| Google Chrome | to try the extension yourself | `chrome://version` |

With a version manager: `nvm install && nvm use` (reads `.nvmrc`).

## 2. Get the code and tools
```sh
git clone https://github.com/doraemius/doraemius-chrome-extension.git
cd doraemius-chrome-extension
npm ci --ignore-scripts      # development tools only (deps-policy.json); the extension ships with none
npm run hooks                # once: checks run on your machine before each commit and push (below)
```
Ready when: `npm run verify` ends without errors (lint, types, privacy guards, dependency policy, unit tests
and coverage).

## 3. End-to-end tests
```sh
npm run e2e:install          # downloads Chrome for Testing (about 150 MB) with built-in fetch
npm run e2e                  # about 2 minutes; local fake sites only, nothing real is contacted
```
Ready when: the last line is `N/N passed` (details in `e2e/out/results.json`). Extra detail: `E2E_DEBUG=1 npm run e2e`.
Regular Chrome cannot load an unpacked extension from the command line; the tests need Chrome for Testing.

## 4. Try it by hand
`chrome://extensions` → **Developer mode** → **Load unpacked** → this folder. Pin the **D** icon, open any
site, click it. Ready when: the side panel shows a scorecard and the badge shows ✓ or a number.

## 5. Read before changing anything
1. [docs/PROMISES.md](docs/PROMISES.md): what must never break, and what enforces it.
2. [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): where code lives and why pages are read by the service worker.
3. [docs/FEATURES.md](docs/FEATURES.md) and [docs/DESIGN.md](docs/DESIGN.md): what exists and the UI rules.
4. [docs/TESTING.md](docs/TESTING.md): which test layer to use.
5. [docs/review/README.md](docs/review/README.md): reviews your pull request needs and the review footer.
6. [docs/WORKFLOW.md](docs/WORKFLOW.md): who does what, from idea to store.
7. Agents also: [AGENTS.md](AGENTS.md).

## 6. Your first change
Branch → failing test → fix → `npm run verify` (+ `npm run e2e` if it touches the browser) → write the pull
request description and check it with `npm run review -- <file>` → open the pull request. CI runs `verify`,
`e2e` and the **Agentic review sign-off**; all three must be green, and a maintainer approves.
The whole path, with who does what: [docs/WORKFLOW.md](docs/WORKFLOW.md). Details: [CONTRIBUTING.md](CONTRIBUTING.md).

## 7. Reviews your pull request needs
Every pull request from a person or agent ends with a **review footer**: one row per review that your changed files require. The
*Agentic review sign-off* check reads it and stays red until every required row is `done` with evidence, or `omitted` with a reason where allowed.
Dependabot pull requests have their own rule (same page as the table below).

Which reviews your files need, and the exceptions for Dependabot and `cve-fix`: the table in
[docs/review/README.md](docs/review/README.md#which-reviews-a-change-needs).

Each review has a short checklist in [docs/review/](docs/review/README.md): open it, go
through each item, then write what you ran and the numbers as evidence. The check cannot see whether you did. `test`, `privacy` and `cve` can never be marked `omitted`. Template text in `<...>`
never counts. Example row (made-up numbers): `| test | done | new test X red then green; unit 94/94; e2e 44/44 |`.

Then a maintainer approves and merges ([the two approval rules](docs/review/README.md#which-reviews-a-change-needs)).
Check the footer on your machine first: `npm run review -- <your-description.md>` (it does not know about `cve-fix`; see
[CVE.md](docs/review/CVE.md)).

## What runs where
| Check | Your machine | GitHub (required to merge) |
|---|---|---|
| lint, doc lint, types, privacy guards, dependency policy, unit tests + coverage (`verify`, ~3 s) | before each commit (hook) | yes |
| ablation: each guarded rule still caught by a test (`ablate`, ~15 s) | before each push (hook) | no: a unit test only checks that each ablation still finds its line |
| end to end in Chrome (`e2e`, ~2 min) | run it yourself for browser changes | yes |
| review footer (`review`) | `npm run review -- <description.md>` | yes |
| human approval | — | yes |

Hooks can be skipped with `--no-verify`, and a fresh clone has none until `npm run hooks` (npm install scripts are
off for safety, so hooks are never installed silently). GitHub is the gate that cannot be skipped.

## Command reference
| Command | Does |
|---|---|
| `npm run verify` | lint, doc lint, types, guards, dependency policy, release consistency, unit tests + coverage |
| `npm test` | unit tests only (fast) |
| `npm run lint:docs` | doc lint for every Markdown file |
| `npm run hooks` | turn on the pre-commit and pre-push checks |
| `npm run review -- <file>` | check the review footer before you push (without the `cve-fix` and Dependabot exceptions) |
| `npm run ablate` | switch off each guarded rule; a test must notice ([docs/ABLATION.md](docs/ABLATION.md)) |
| `npm run kit` / `npm run crx-key` | store upload kit (+ signed CRX when the key exists) / create the signing key once (`-- --keychain` on a Mac: Touch ID or password on every use) |
| `npm run e2e` / `npm run shots` | end-to-end; `shots` also rewrites `store-assets/screenshots/` |
| `npm run audit` / `npm run runtime` | known vulnerabilities and signatures / Node support window |
| `npm run icons` | re-render `icons/` from `store-assets/src/icon.svg` |
| `npm run package` | build `dist/doraemius-<version>.zip` |

## Troubleshooting
| Symptom | Cause / fix |
|---|---|
| `Chrome for Testing not found` | run `npm run e2e:install`, or set `CFT=/path/to/chrome` |
| e2e hangs or attaches to an old browser | leftover test browsers: `pkill -f dor-e2e-` |
| `ai-probe-auto.js is stale` | you edited `ai-probe.js`: `node scripts/build-probe.mjs` |
| `not in deps-policy.json` | you added a package: read docs/review/DEPENDENCY.md first |
| Panel says "click the D icon" | expected on the shipped build until you click the toolbar icon on that page |
