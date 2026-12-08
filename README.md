# Doraemius — Page & Tab Reports (Chrome extension)

Structured, AI-style reports about the page you're on and the tabs you have open.
**No model, no server, no account, no data collection.** Everything runs in your browser.

## v0.1 features
- **Page Report** (click the toolbar icon): tables → CSV / Markdown, key sentences (taken word-for-word
  from the page), keywords, outline with jump links, reading stats (English and CJK), dates/prices/contacts,
  link stats, and a **Privacy** section listing known trackers on the page (badge shows the count).
- **Copy page as Markdown.**
- **Tab Report** (asks for the optional `tabs` permission): topic groups, duplicates (one click to close),
  tabs not opened in 7+ days, make a Chrome tab group.
- **Export** any report as one self-contained HTML file or JSON. Recent reports are kept in local storage only.

## Privacy guarantees (enforced in CI)
- `npm run check` fails on any network API (`fetch`, XHR, WebSocket, `sendBeacon`, remote scripts/CSS/images,
  `eval`) in `src/`, on any permission beyond `activeTab`, `scripting`, `storage`, `sidePanel` (+ optional `tabs`),
  and on any npm dependency.
- Extension CSP: `connect-src 'none'`.
- Privacy policy: https://doraemius.github.io/doraemius-chrome-extension/privacy

## Develop
```sh
npm test          # unit tests (node --test), zero dependencies
npm run check     # no-network + manifest/permission guard
npm run package   # dist/doraemius-<version>.zip for the Chrome Web Store
```
Load for testing: `chrome://extensions` → Developer mode → **Load unpacked** → this folder.

## Licence
Apache-2.0. The tracker list in `src/lib/trackers.js` is written for this project.
