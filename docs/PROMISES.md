# Promises

What the extension promises users, and the mechanism that keeps each promise. A promise with no
mechanism is a wish; add the mechanism or drop the promise.

| # | Promise | Enforced by | Planted control |
|---|---|---|---|
| P1 | Nothing leaves the browser: no fetch, XHR, beacon, WebSocket, EventSource, WebRTC, remote script/CSS/image | `scripts/check-no-network.mjs` (STRICT rules cannot be waived) + extension CSP `connect-src 'none'` | unit tests plant a beacon and an allow-marked WebSocket; both fail |
| P2 | No permission beyond `activeTab, scripting, storage, sidePanel`; site access only optional, one site at a time, asked inside a click (the `tabs` permission was dropped in 0.8.0) | `scripts/check-manifest.mjs` | unit test plants a host permission; fails |
| P3 | No runtime dependency, no remote code, no `eval` | `check-manifest.mjs`, lint (`no-eval`, `no-new-func`), CSP `script-src 'self'` | unit tests |
| P4 | No account, no analytics, no data collection | P1 + P3; nothing to send it with | — |
| P5 | Reports stay local: last 25 in `storage.local`, current page in `storage.session` | code review; privacy policy | e2e History check |
| P6 | Exports redact IPs embedded in CDN host names | `redactEmbeddedIp` in all output paths | unit + e2e |
| P7 | AI info asks **on-device** AI only (the question never goes to a remote AI) | `aiInfoButton` shows only for in-browser / built-in / local kinds | unit test (remote → no button) |
| P8 | Claims match evidence: each AI finding says seen / likely / possible | `classifyAi` | unit + e2e |
| P10 | No runtime dependency ever; development tools only from the allowlist, with no known vulnerability | `scripts/check-deps.mjs`, `npm audit` in CI and daily | unit test plants unlisted, banned and runtime packages |
| P9 | Mainstream sites show no high/medium suspicious signals | tuned on 17 mainstream captures | re-check on new captures |

Changing any row needs a pull request that updates this file and `docs/privacy.md` together
(`CODEOWNERS` routes these files to the maintainer).
