# Testing

Three layers. Each catches a different kind of defect; none replaces another.

| Layer | Command | Runs | Catches |
|---|---|---|---|
| Static | `npm run lint`, `lint:docs`, `typecheck`, `check`, `deps`, `audit`, `runtime` | seconds | wrong API use, undefined names, async message listeners, the network APIs it knows, unless allow-marked, extra permission, stale generated probe, unlisted/banned dependency, known vulnerability, unsupported Node |
| Unit | `npm test` / `npm run coverage` | ~1 s (`npm test` prints the count) | detection rules, scoring, text tools, redaction, guards (each with planted cases) |
| End to end | `npm run e2e` | ~2 min (the last line prints the count) | the real extension in Chrome for Testing: real side panel, clicks in pages and panel, real downloads, clipboard, worker ↔ panel messages; not the toolbar click or permission prompts (see the end of this page) |

`npm run verify` = lint, doc lint, types, guards, dependency policy, unit with coverage gate (100 % of lines, branches and functions of `src/lib`; new code there must be run by a test).
CI (`.github/workflows/ci.yml`) runs `npm run verify`, `npm run audit` (advisories and signatures) and `npm run runtime`, then `e2e` if those pass, on every pull request and push to main;
`review.yml` runs the agentic review sign-off. Chrome for Testing comes from `npm run e2e:install` (built-in fetch, current Stable).

## How the end-to-end harness works
- `e2e/cdp.mjs`: tiny DevTools-protocol client (Node's built-in WebSocket; no Puppeteer). Picks a free port,
  closes Chrome properly, 20 s timeout per command so a stuck step fails with its name.
- `e2e/fixtures.mjs`: local web server used as Chrome's proxy, so fake sites (`www.dailynews-demo.com`,
  `api.mistral.ai`) resolve to it. Also a fake Ollama on port 11434. Nothing real is contacted.
  HSTS-preloaded hosts (e.g. `api.openai.com`) cannot be faked over http, so they are not used.
- `e2e/run.mjs`: two builds.
  - **test build**: adds `<all_urls>`, because our harness cannot click the toolbar icon.
  - **prod build**: the shipped manifest; checks the panel explains "click the D icon" instead of crashing.
- Output: PASS/FAIL per feature, and `e2e/out/results.json` (ignored by git; CI artifact). `e2e/results.json` is
  the **release record**, written only with `E2E_RECORD=1`. There are two: the committed one, made for and committed in the release
  pull request, and the one attached to the GitHub Release, which `release.yml` makes fresh from the tag.
  Each record has (extension version, commit, Chrome version, every check
  with its evidence). `E2E_DEBUG=1` prints per-step telemetry.

## Proving the tests can fail (controls)
- `PLANT=async-listener npm run e2e` rebuilds bug E1 in a throwaway copy: 10 checks went red in the last run (29/39, when the suite had 39 checks).
- Unit tests plant a beacon, an allow-marked WebSocket, and a host permission into the guards.
- Coverage gate: running the gate without `test/branches.test.mjs` exits 1 (the gate is at 100 %, so any untested branch fails it).
- Negative controls inside e2e: a model loaded before Analyze is **not** seen without "Watch from page load";
  NDJSON is never labelled (Chrome hides it); remote AI gets no AI info button.

## Ablation (does each rule have a test?)
`npm run ablate` switches off one guarded rule at a time in a throwaway copy; a unit test must fail each time.
Last result, details and the browser-level ablations: [ABLATION.md](ABLATION.md).

## Adding a test (TDD)
1. Pure logic → add a failing `test(...)` to `test/core.test.mjs`, then fix.
2. Browser behaviour → add a fixture page to `e2e/fixtures.mjs` and a `check('feature', ok, evidence)` to
   `e2e/run.mjs`; run it red first, then fix.
3. New detection → one planted positive **and** one negative (a page that must stay quiet).
4. A bug fixed → add its entry to `docs/EVIDENCE.md`.

## Not covered by automation (manual before each store release)
- Toolbar click and Alt+Shift+D on a real site (our harness cannot press them).
- Chrome's permission prompt for per-site access (the test build pre-grants it).
- Chrome's built-in AI (absent from Chrome for Testing).
- Real-world sites (fixtures copy their patterns; spot-check WebLLM, a Hugging Face Space, claude.ai, a news site).
