# Notes for the reviewer

Doraemius reads the current page **only after a click on its icon** (or Alt+Shift+D) and shows a report in the
side panel. It makes no network requests (extension CSP `connect-src 'none'`), has no remote code, and stores
reports only in `chrome.storage`. Source: https://github.com/doraemius/doraemius-chrome-extension

## Five-minute test
1. Open any news site. Click the **D** icon. The side panel shows a scorecard (Trackers, Signals, AI, Third
   parties); the toolbar badge shows ✓ (all green) or a number. Open **Privacy** to see the trackers found.
2. In the panel press **Watch live while this panel is open**, then use the page: new requests are counted.
3. Open a page that uses an AI chat. The **AI** row explains what kind of AI was seen and how sure it is.
4. Pages running an AI model in the browser (for example a WebLLM demo) show **AI info**; pressing it types a
   fixed list of questions into that page's own chat box, like a user message. Nothing is sent by the extension.
5. Navigate the same tab to another page and press **Analyze** in the panel: Chrome asks for access to that one
   site (optional host permission). Declining keeps everything working with the icon click.
6. **History** lists saved reports; **Save HTML / Save JSON / Copy MD** export the current one.

## Code map
`src/background.js` (runs page checks on click) · `src/sidepanel.*` (UI) · `src/content/snapshot.js` (functions
injected into the page) · `src/content/ai-probe.js` (counts AI-related browser API use; generated copy
`ai-probe-auto.js` is the same function wrapped for "Watch AI from page load") · `src/lib/` (pure analysis).
No minification or bundling; the submitted files are the source.
