---
title: Doraemius Chrome Extension — Privacy Policy
---

# Privacy Policy

**Effective:** 2026-12-08 (updated: on-device data disclosure) · **Publisher:** Doraemius

## Summary
The Doraemius Chrome extension **reads and stores data only on your device. It sends nothing to Doraemius or to
anyone else, and it does not sell or share user data.** Everything it creates stays in your browser.

## Data the extension handles (on your device only)
These match the disclosures on the Chrome Web Store listing:

| Type | What, and when | Where it stays |
|---|---|---|
| **Website content** | Text, links, forms, scripts and other parts of the page you analyze, after you click the toolbar icon or press the shortcut | your browser; the latest reading per tab until the browser closes |
| **Web history** | Saved reports: page address, title and time of the pages you analyzed (your last 25) | your browser, until you delete them |
| **User activity** | The page's network requests (addresses, types, timing; not their contents), while you analyze or press Watch live | your browser, inside the report |

The extension does not ask for or look for personal, health, financial or login information, messages or
location. Such information can appear inside a page you analyze; it is treated like the rest of the page
content and stays on your device.

## What the extension stores, and where
- **Saved reports** (your last 25) are stored **locally** with `chrome.storage.local`. "Delete all saved
  reports" in the History view removes them.
- **The latest page reading for each open tab** is kept in `chrome.storage.session`, which Chrome clears when
  the browser closes.
- Nothing is sent to Doraemius. Doraemius runs no servers for this extension and has no analytics, telemetry,
  crash reporting, ads or tracking of any kind. The extension's own code cannot open network connections
  (its content security policy sets `connect-src 'none'`).
- Exports (HTML, JSON, CSV, Markdown) are files you save yourself. IP addresses that some content networks
  embed in host names are removed from reports.

## Features that act on the page
- **Analyze** reads the page you are on, after you click the toolbar icon or press the shortcut.
  To see built-in browser AI and in-browser models, it adds small counters to the page's own JavaScript
  (for example around WebSocket, WebAssembly and WebGPU). They count use and record host names, never
  message contents. They stay until the page is reloaded.
- **Watch AI from page load** (off by default, per site): adds the same counters before the site's own code
  runs, on every visit to that site, until you turn it off with the same button.
- **AI info** is shown only when the AI appears to run on your device (in your browser, Chrome's built-in AI,
  or a local AI engine). For Chrome's built-in AI, the extension asks it a fixed list of questions on your
  device. For an AI inside a page, it types the same questions into that page's chat box and sends them.
  That page then handles the text like any message you type. Answers come from the model itself and may be wrong.

## Permissions
- Always: `activeTab` (read the page you click on), `scripting`, `storage`, `sidePanel`.
- Optional, asked when you use the feature: access to **one site at a time**
  (to re-analyze after the page changes, or for Watch AI from page load). You can remove these in Chrome's
  extension settings. Everything they expose is processed locally.

## Limited Use
The use of information received through Chrome APIs adheres to the Chrome Web Store User
Data Policy, including the Limited Use requirements.

## Children
The extension sends no personal information about anyone, including children, off the device.

## Changes
Changes to this policy are published in this repository with a new effective date.

## Contact
Open an issue: <https://github.com/doraemius/doraemius-chrome-extension/issues>
