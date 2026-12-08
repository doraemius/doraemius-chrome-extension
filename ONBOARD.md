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
6. Agents also: [AGENTS.md](AGENTS.md).

## 6. Your first change
Branch → failing test → fix → `npm run verify` (+ `npm run e2e` if it touches the browser) → pull request with
the review footer filled in. CI runs `verify`, `e2e` and the **Agentic review sign-off**; all three must be green.
See [CONTRIBUTING.md](CONTRIBUTING.md).

## Command reference
| Command | Does |
|---|---|
| `npm run verify` | lint, types, guards, dependency policy, release consistency, unit tests + coverage |
| `npm test` | unit tests only (fast) |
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
