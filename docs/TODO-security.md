# TODO: web-embedded AI attacks to detect or address

Layered list of attacks on AI in and around the browser, and what Doraemius does about each.
Doraemius is a **detector**: it can show the conditions that make these attacks possible on a page;
it cannot see what a remote model does with them.

**Status key:** ✅ done · 🟡 partial · ⬜ to do · ⛔ out of scope (explain why)
`[x]` = shipped and covered by a test; `[ ]` = not yet.

Source: maintainer's research notes (2026-12-07). The papers below were cited there and are **not yet
read or verified by us**: Evtimov et al. 2025, *WASP* (arXiv 2504.18575); Johnson, Pham & Le 2025,
*indirect prompt injection via the HTML accessibility tree* (arXiv 2507.14799); Mudryi, Chaklosh & Wójcik
2025, *The Hidden Dangers of Browsing AI Agents* (arXiv 2505.13076); OWASP Top 10 for LLM / agentic apps.

## Layer 1: what the page is running (inventory)
- [x] ✅ **Remote AI calls**: direct provider APIs, chat widgets, AI sites' own endpoints.
- [x] ✅ **In-browser models** (WebGPU / WebAssembly runtimes, model downloads, cache, OPFS, IndexedDB).
- [x] ✅ **Chrome built-in AI** (Prompt API) availability and use.
- [x] ✅ **Local engines** on the user's machine (Ollama, LM Studio, llama.cpp, …) contacted by a public page.
- [x] 🟡 **Hidden AI ("shadow AI" in the page)**: proxied streams, renamed Ollama paths, workers, sockets.
  Limit: server-side AI is invisible.
- [ ] ⬜ **AI browser extensions active in the page**: today only a count of extension frames/scripts
  (`extensionsInPage`); name the known AI assistants' injected UI.

## Layer 2: injection surface (untrusted content an AI would read)
- [ ] ⬜ **Indirect prompt injection (IPI / cross-domain prompt injection)**: flag instruction-like text
  ("ignore previous instructions", "you are now…", "as an AI assistant…") in page text.
- [ ] ⬜ **Hidden-to-humans text**: instruction text in `display:none`, zero-size, off-screen, same-colour,
  `aria-label`, `alt`, `title`, `<meta>`, HTML comments: shown to a model, not to a person.
- [ ] ⬜ **Accessibility-tree payloads**: compare the accessible name tree with the visible text; report
  large differences.
- [ ] ⬜ **Instructions in images / ALT / OCR-able text**: ⛔ OCR needs a model; flag only suspicious alt text.
- [ ] ⬜ **Compositional / split payloads** across frames or tabs: report the same instruction fragments
  appearing in several frames of one page. Cross-tab: ⛔ unless the user runs the Tabs report.

## Layer 3: exfiltration channels (the "lethal trifecta": private data + untrusted content + a way out)
- [x] 🟡 **Outbound channels**: hosts contacted, Watch live, WebSocket / EventSource / WebRTC counts.
- [ ] ⬜ **Markdown-image / URL-parameter exfiltration**: flag image or link URLs built with long
  query strings after an AI reply streams in (zero-click leak pattern).
- [ ] ⬜ **Trifecta score**: one line per page when all three are present (logged-in signals + injectable
  content + open outbound channel).
- [x] ✅ **Page contacting the local network** (high) / a local AI engine (medium).

## Layer 4: privilege and identity (confused deputy, excessive agency)
- [x] ✅ **Our own least privilege**: no host access by default, optional `tabs`, per-site access (P2).
- [ ] ⬜ **Over-privileged AI extensions**: list installed extensions with `<all_urls>`, `cookies`,
  `scripting` and AI features. Needs the `management` permission: ⛔ unless offered as a separate opt-in.
- [ ] ⬜ **Cross-origin authority (SOP erosion)**: warn when an AI agent/extension UI is active on a page while
  bank / mail / SaaS tabs are open (Tabs report knows the tab list, not the agent's reach).
- [ ] ⛔ **Non-human identity / agent attribution**: server-side IAM; nothing to observe in a page.

## Layer 5: persistence
- [ ] ⬜ **Memory poisoning**: ⛔ for remote agent memory; for in-browser AI, report large or changing
  IndexedDB / OPFS stores tied to the AI runtime between two Analyze runs.
- [ ] ⬜ **Cache pre-seeding**: model files placed in Cache Storage before use (partly seen today via
  cached model URLs; add "appeared before any download was seen").

## Layer 6: the detector itself
- [x] ✅ **Page cannot make Doraemius send data**: no network APIs at all (P1).
- [x] 🟡 **Page cannot steer the report**: page text is escaped in output; a page can still evade the
  MAIN-world probe (detect wrappers, run code before it).
- [ ] ⬜ **AI info sends text into the page's AI**: the reply is self-reported and may itself be an injection;
  render it as plain text only and say so (today: shown on the page, not in the panel, except built-in AI).
- [ ] ⬜ **Adversarial fixtures**: one e2e fixture per item above, each with a quiet negative control.
