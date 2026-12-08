# Doraemius — Page & Tab Reports (Chrome extension)

Structured, AI-style reports about the page you're on and the tabs you have open.
**No model, no server, no account, no data collection.** Everything runs in your browser.

## Features (v0.7)
Full list with how each is verified: [docs/FEATURES.md](docs/FEATURES.md).

- **Analyze** (toolbar icon or Alt+Shift+D): traffic-light scorecard (Trackers · Signals · AI · Third parties),
  tables → CSV / Markdown, key sentences (word for word from the page), keywords, outline, reading stats
  (English and CJK), dates/prices/contacts, links, **Privacy** (known trackers; the badge shows the count).
- **Network**: hosts the page contacted, **Watch live** while the panel is open, declared destinations (meta CSP,
  preconnect). Reads the browser's request log, never contents.
- **AI detection**, each with a confidence level (seen / likely / possible):
  - direct calls to AI providers and AI chat widgets
  - AI sites' own chat calls
  - models running in the browser (downloads, cache, database and file storage, WebAssembly runtimes, GPU shaders)
  - Chrome's built-in AI
  - local engines (Ollama, LM Studio and others)
  - clues that AI is hidden (streamed replies through the site's own server, Ollama-style addresses under another
    name, large unlabelled downloads, workers, WebSockets).

  AI that runs only on the site's servers cannot be seen.
- **AI info**: for on-device AI only, asks the model about its trainer, system prompt, RAG, customization and
  censorship. Answers are self-reported.
- **Suspicious signals**: facts that often go with scams, aggressive ads and clone sites:
  - a public page contacting your computer or home network
  - a title naming a different domain
  - password forms that send to another site or over http
  - pop-under markers, new tabs opened from the page while watching
  - hidden third-party frames, click-redirect ad frames and links, wrapped downloads
  - meta-refresh redirects, mixed content, scripts without SRI

  Checked against captures of 9 shady and 17 mainstream sites: no high or medium findings on the mainstream ones.
- **Tabs**: topic groups, duplicates (close in one click), stale tabs, Chrome tab groups. Needs the optional
  `tabs` permission.
- **Toolbar badge**: green ✓ when the report is all green; otherwise grey with the number of findings in
  yellow or red. The panel follows the active tab: switching tabs shows that tab's report or says a new one is needed.
- **Export** as one self-contained HTML file or JSON. History keeps your last 25 reports locally.

## Privacy guarantees
- `npm run check` fails on any network API (`fetch`, XHR, opening a WebSocket/EventSource/WebRTC connection,
  `sendBeacon`, remote scripts/CSS/images, `eval`) in `src/`, on permissions beyond the v1 set, and on any runtime npm
  dependency (development tools only). It runs in CI on every pull request.
- Extension CSP: `connect-src 'none'`.
- Permissions:
  - required: `activeTab`, `scripting`, `storage`, `sidePanel`
  - optional: `tabs`, and host access asked for one site at a time
- Privacy policy: https://doraemius.github.io/doraemius-chrome-extension/privacy

## Develop
```sh
npm ci                 # development tools only; the extension itself has no dependencies
npm run verify         # lint + type-check + privacy guards + unit tests with coverage gate
npm run e2e:install    # once: download Chrome for Testing
npm run e2e            # real extension, real side panel, local test sites (about 2 minutes)
npm run package        # dist/doraemius-<version>.zip for the Chrome Web Store
```
Load for testing: `chrome://extensions` → Developer mode → **Load unpacked** → this folder.

Docs: [Architecture](docs/ARCHITECTURE.md) · [Promises](docs/PROMISES.md) · [Testing](docs/TESTING.md) ·
[Evidence log](docs/EVIDENCE.md) · [Security TODO](docs/TODO-security.md) · [Contributing](CONTRIBUTING.md) ·
[Features](docs/FEATURES.md) · [Design](docs/DESIGN.md) · [Reviews](docs/review/README.md) · [CVE](docs/review/CVE.md) ·
[Agents](AGENTS.md) · [Donate](DONATE.md)

## Licence
Apache-2.0. The tracker list in `src/lib/trackers.js` is written for this project.
