# Architecture

Plain JavaScript Manifest V3 extension. No build step (one generated file), no runtime dependencies,
no server. Every report is computed inside the user's browser.

## The pieces

```text
 toolbar click / Alt+Shift+D                         side panel (sidepanel.html/.js)
          │  (Chrome grants activeTab here only)          │ buttons: Analyze · Tabs · History
          ▼                                               │ Watch live · Watch from page load
 ┌───────────────────────┐   'exec' messages     ┌───────┴──────────────┐
 │ background.js         │◀──────────────────────│ panel asks the worker │
 │ service worker        │──────────────────────▶│ to run page code      │
 │ runs page functions,  │ 'snapshot' message    └───────┬──────────────┘
 │ keeps snapshot in     │                               │ pure functions
 │ storage.session       │                               ▼
 └─────────┬─────────────┘                    src/lib/*  (report, score, network,
           │ chrome.scripting.executeScript    signals, trackers, text, tabs, render)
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
| `src/background.js` | click/command handler, `exec` dispatcher (`FUNCS`), badge, clears snapshot on navigation | e2e |
| `src/sidepanel.{html,js,css}` | UI, Watch live polling, tab tools, history, exports, SPA re-read | e2e |
| `src/content/snapshot.js` | functions **serialized into the page**: `takeSnapshot`, `collectRequests`, `scrollToHeading`, `askPageAi`, `askBuiltInAi` | e2e |
| `src/content/ai-probe.js` | MAIN-world probe: wraps WebSocket, EventSource, Worker, WebRTC data channels, WebAssembly, WebGPU, built-in AI `create` | e2e |
| `src/content/ai-probe-auto.js` | **generated** by `scripts/build-probe.mjs`: the probe as a document_start script for "Watch AI from page load" | guard `--check` |
| `src/lib/report.js` | snapshot → page report; tab list → tab report | unit |
| `src/lib/network.js` | AI providers/sites/paths, local engines, model files, `classifyAi` (seen/likely/possible) | unit |
| `src/lib/signals.js` | suspicious signals (title/domain, password forms, ad redirects, local network…) | unit |
| `src/lib/trackers.js` | tracker list and matcher, `sameOwner` heuristic | unit |
| `src/lib/score.js` | traffic-light scorecard | unit |
| `src/lib/text.js` | sentences, keywords, extractive summary, readability (English + CJK) | unit |
| `src/lib/tabs.js` | duplicate/stale tabs, topic clusters | unit |
| `src/lib/render.js`, `report-css.js`, `format.js` | HTML/Markdown/CSV/JSON output, IP redaction | unit |
| `scripts/check-no-network.mjs`, `check-manifest.mjs` | privacy guards (see PROMISES) | unit (planted cases) |
| `e2e/` | Chrome for Testing harness, local fixture sites | itself (planted-defect control) |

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
