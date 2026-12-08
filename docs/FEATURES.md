# Features and how each is verified

Version 0.8.2. **e2e** = a check in `e2e/run.mjs` (release record: `e2e/results.json`), **unit** = `test/core.test.mjs`,
**manual** = cannot be automated (see docs/TESTING.md).

## Starting a report
| Feature | Verified by |
|---|---|
| Toolbar icon or Alt+Shift+D opens the panel and analyzes the page | manual (automation cannot press them) |
| **Analyze** button in the panel; asks access for one site inside the click when needed | e2e (test build), manual (prompt) |
| Shipped build without the toolbar click: panel says "click the D icon", no crash | e2e |
| Chrome's own pages: explained, not analyzed | manual |

## Panel state follows the tab
| Feature | Verified by |
|---|---|
| Switching to a tab with no report clears the old report and says a new report is needed | e2e |
| Switching back to an analyzed tab shows its report again | e2e |
| Navigation in the analyzed tab clears the report; single-page-app address change re-reads it | e2e (SPA) |
| A pop-up opened by the watched page does not replace the report | e2e |
| Second panel open in another window does not break messages | e2e (planted control) |

## Toolbar badge
| Feature | Verified by |
|---|---|
| All-green report: green badge with ✓ | unit + e2e |
| Yellow report: grey badge, number of yellow findings in yellow | unit + e2e |
| Red report: grey badge, number of red findings in red (99+ cap, `!` if no count) | unit + e2e |
| Badge, signals title, Network title and AI info button refresh while Watch live adds findings | e2e |

## Page report
| Feature | Verified by |
|---|---|
| Scorecard: Trackers · Signals · AI · Third parties, coloured dots with counts | unit + e2e |
| Tables → CSV (formula cells neutralized) and Markdown | unit + e2e |
| Key sentences (word for word), keywords, outline with jump, reading stats (English + CJK) | unit + e2e |
| Dates, prices, contacts; links summary | unit |
| Known trackers (about 115 vendors), same-company CDN heuristic | unit + e2e |
| IPs embedded in CDN host names redacted everywhere | unit + e2e |
| Export: Copy MD, Save HTML (self-contained, no scripts), Save JSON | e2e |
| History: last 25 reports, local only | e2e |

## Network and AI
| Feature | Verified by |
|---|---|
| Hosts contacted, declared destinations (meta CSP, preconnect) | unit |
| **Watch live** while the panel is open | e2e |
| Direct calls to AI providers; AI chat widgets; AI sites' own chat calls (not "direct") | unit + e2e |
| About 80 AI sites recognized (chat apps worldwide, model routers, AI gateways; also a page on a general site) | unit |
| Unlisted AI chat: page calls itself AI and shows a chat box | unit + live check |
| Streamed replies through the site's own server (event-stream, slow small replies) | unit + e2e |
| Local engines by port (Ollama, LM Studio, Jan, KoboldCpp, llama.cpp/LocalAI, vLLM); Ollama-style paths on any host | unit + e2e |
| In-browser models: model files, cache, IndexedDB/OPFS names, storage size, large downloads | unit + e2e |
| MAIN-world probe: WebSocket, EventSource, Worker, WebRTC data channel, WebAssembly kind, WebGPU shader words, built-in AI `create` | e2e |
| **Watch AI from page load** (opt-in per site, document_start probe; turns off again) | e2e (with negative control) |
| Kind of AI with confidence: seen / likely / possible | unit + e2e |
| Chrome built-in AI availability | unit; manual (absent from Chrome for Testing) |
| **AI info** (on-device AI only): types the interview into the page chat and presses Send, or asks built-in AI | e2e (page chat); manual (built-in) |
| Server-side AI | cannot be seen; the report says so |

## Suspicious signals
| Feature | Verified by |
|---|---|
| Public page contacting your computer or home network (high); local AI engine (medium) | unit + e2e |
| Title names a different domain; password form to another site or over http; ad-redirect links and frames | unit + e2e |
| Pop-under markers, new tabs opened while watching, hidden third-party frames, wrapped downloads, meta refresh, mixed content, scripts without SRI, crypto wallet library (info) | unit (+ e2e for new tabs) |
| No high/medium findings on 17 mainstream site captures | manual (captures, docs/EVIDENCE.md) |

The **Tabs** report (duplicates, stale tabs, topic groups) was removed in 0.8.0 for the store's single-purpose
rule (docs/STORE.md). Old tab reports in History show a short note.
