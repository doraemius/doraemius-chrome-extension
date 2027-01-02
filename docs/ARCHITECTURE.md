# Architecture

Plain JavaScript Manifest V3 extension. No build step (one generated file), no runtime dependencies,
no server. Every report is computed inside the user's browser.

## The pieces

```text
 toolbar click / Alt+Shift+D                         side panel (sidepanel.html/.js)
          │  (Chrome grants activeTab here only)          │ buttons: Analyze · History
          ▼                                               │ Watch live · Watch from page load
 ┌───────────────────────┐   'exec' messages     ┌───────┴──────────────┐
 │ background.js         │◀──────────────────────│ panel asks the worker │
 │ service worker        │──────────────────────▶│ to run page code      │
 │ runs page functions,  │ 'snapshot' message    └───────┬──────────────┘
 │ keeps snapshot in     │                               │ pure functions
 │ storage.session       │                               ▼
 └─────────┬─────────────┘                    src/lib/*  (report, score, network,
           │ chrome.scripting.executeScript    signals, trackers, text, render)
           ▼
 page tab: content/snapshot.js (isolated world)  ·  content/ai-probe.js (page's MAIN world)
```

## Why the worker reads the page
Chrome grants `activeTab` only to a toolbar click or a keyboard command, never to a side-panel button.
So the **service worker** does every page read: on the click it opens the panel synchronously, runs
`takeSnapshot` in the tab, stores the result under `snap:<tabId>` in `chrome.storage.session`, and messages
the panel. Panel buttons later ask the worker with `{type:'exec', fn, tabId, args}`. For a site the user
has already analyzed, the panel button asks for that one site's optional host permission inside the click.

## Files
| Path | Role | Tested by |
|---|---|---|
| `src/background.js` | click/command handler, `exec` dispatcher (`FUNCS`), badge, clears snapshot on navigation | e2e; toolbar click and shortcut need a manual check |
| `src/sidepanel.{html,js,css}` | UI, Watch live polling, tab tools, history, exports, SPA re-read | e2e |
| `src/content/snapshot.js` | functions **serialized into the page**: `takeSnapshot`, `collectRequests`, `scrollToHeading`, `askPageAi`, `askBuiltInAi` | e2e; `askBuiltInAi` with Chrome's real built-in AI needs a manual check |
| `src/content/ai-probe.js` | MAIN-world probe: wraps WebSocket, EventSource, Worker, WebRTC data channels, WebAssembly, WebGPU, built-in AI `create` | e2e |
| `src/content/ai-probe-auto.js` | **generated** by `scripts/build-probe.mjs`: the probe as a document_start script for "Watch AI from page load" | guard `--check` |
| `src/lib/report.js` | snapshot → page report | unit |
| `src/lib/network.js` | AI providers/sites/paths, local engines, model files, `classifyAi` (seen/likely/possible) | unit |
| `src/lib/signals.js` | suspicious signals (title/domain, password forms, ad redirects, local network…) | unit |
| `src/lib/trackers.js` | tracker list and matcher, `sameOwner` heuristic | unit |
| `src/lib/score.js` | traffic-light scorecard | unit |
| `src/lib/badge.js` | toolbar badge from the scorecard (green ✓ / grey with yellow or red number) | unit + e2e |
| `src/lib/text.js` | sentences, keywords, extractive summary, readability (English + CJK) | unit |
| `src/lib/render.js`, `report-css.js`, `format.js` | HTML/Markdown/CSV/JSON output, IP redaction | unit |
| `scripts/check-no-network.mjs`, `check-manifest.mjs` | privacy guards (see PROMISES) | unit (planted cases) |
| `e2e/` | Chrome for Testing harness, local fixture sites | itself (planted-defect control) |
| `scripts/check-deps.mjs` + `deps-policy.json` | dependency allowlist / ban list | unit |
| `scripts/check-review.mjs` | agentic review sign-off from the PR footer | unit |
| `scripts/check-runtime.mjs`, `check-advisories.mjs`, `cve-diff.mjs` | Node LTS window; advisories in the lockfile; which ones a PR fixes | unit |
| `scripts/check-workflows.mjs` | blocked trigger and hidden failures in `.github/workflows/` | unit |
| `scripts/check-release.mjs` | versions match, release note exists and is linked | unit |
| `scripts/render-icons.mjs`, `fit-store-image.mjs`, `e2e/shots.mjs` | icons and 1280x800 screenshots, drawn by Chrome | manual look |
| `scripts/build-review-kit.mjs` + `store-kit/` | store submission kit, packed-build smoke test, kit-vs-manifest check | unit + smoke |
| `scripts/crx.mjs` | signing key for Verified CRX uploads (outside the repo); CRX3 signed-by-our-key check | unit + throwaway-key run |
| `scripts/backup-crx-key.sh` | encrypted backup of the Keychain signing key (AES-256, PBKDF2; plaintext never on disk) | throwaway-key dry run + maintainer run |
| `scripts/install-cft.mjs` | Chrome for Testing download with built-in fetch | e2e (CI) |
| `.github/workflows/` | `ci.yml` (verify, e2e), `review.yml` (sign-off), `security.yml` (daily), `cve-label.yml`, `release.yml` | unit: `check-workflows.mjs` looks for common mistakes in the text. On GitHub: each workflow has succeeded at least once, but no real `cve-fix` label or `cve` issue has been made yet (2027-01-02); those steps were replayed locally (described in #19) |

## Panel state rules
- Panel shows the active tab's stored snapshot (`snap:<tabId>`); on tab switch with none, it clears and says
  a new report is needed. Navigation of the reported tab clears it; SPA address changes re-read it.
- Tabs opened by the watched page (`openerTabId`) do not replace the report.
- The badge is per tab, set when a page report is shown.

## Delivery pipeline
```text
pull request ──▶ ci.yml: job verify (npm run verify, then audit, then runtime) ──▶ job e2e (Chrome for Testing)
             └─▶ review.yml: Agentic review sign-off (PR footer vs changed files)
daily ─────────▶ security.yml: npm audit + Node LTS window
                 both fine ──▶ green, no issue
                 either says "patch needed" ──▶ red run + new `cve` issue, or a comment on the open one
                 neither says so, but one could not run ──▶ red run, no issue
tag vX.Y.Z ────▶ release.yml: version check, verify, audit, e2e ──▶ store ZIP + GitHub Release (store upload is manual)
Dependabot PR ─▶ cve-label.yml: advisories removed, none added? ──▶ label `cve-fix` + comment (docs/review/CVE.md)
```
Branch protection requires `verify`, `e2e`, `Agentic review sign-off` (docs/review/README.md).

## Data flow of one report
1. `takeSnapshot` reads visible text, headings, tables, links, scripts, Resource Timing entries
   (URL, type, status, content type, size, timing; never bodies or headers), cache keys, IndexedDB/OPFS names.
2. `aiProbe` (MAIN world) adds what it has seen since it was installed.
3. `buildPageReport` → `analyzeTrackers`, `analyzeNetwork`, `analyzeSignals`, `scorePage`, text tools.
4. `renderReport` → panel HTML; exports reuse the same report object.

## Limits that shape the design (verified in e2e, see EVIDENCE)
- Server-side AI is invisible to any client-side tool.
- Cross-origin responses hide content type (NDJSON never visible), so streaming is also judged by timing.
- MAIN-world wrappers only see what happens after they are installed; "Watch from page load" exists for that.
- Page scripts can detect and evade the probe; findings are evidence, not proof of absence.
