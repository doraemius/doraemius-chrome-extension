# Doraemius Chrome Extension — Plan (2026-12-07)

**Status (2026-12-08): historical.** This is the original plan; v0.7.0 is built. Current state:
README, docs/FEATURES.md, docs/ARCHITECTURE.md, docs/DESIGN.md. Decisions below that changed since:
BYO-LLM endpoint and Chrome sync were dropped; AI info may call Chrome's built-in AI when the page itself
uses it (operator request, 2026-12-07), which departs from decision 2.

~~**Status:** plan only · nothing built · Tier 0 (no validated demand indicator yet).~~

## T0 — Aim
Publish a free, privacy-absolute Chrome extension under the **Doraemius** brand (operator decision 2026-12-07) that gives **structural "AI-like" features without any LLM call**:
artifact-style reports of pages/tabs/history, clustering, anomaly flags, and user-owned
automation (reminders + managed scripts). Win installs and ratings by being *the* extension
that provably sends nothing anywhere.

**Worth doing only if:** users searching for AI page tools will install one with no model in it.
**Cheapest falsifier (Phase 0, ≤1 h):** count Chrome Web Store listings + user counts for
"summarize page", "tab organizer", "page to markdown", "web clipper report" with and without
LLM; read 20 one-star reviews of top LLM extensions. If complaints are *not* about privacy,
cost, sign-in or hallucination, the positioning is wrong → stop.

## Decisions (operator, 2026-12-07)
| # | Decision |
|---|---|
| 1 | Brand: **Doraemius**. Listing links the @dofuai channel. Unverified: trademark search (name is close to a famous IP — check before Phase 3) |
| 2 | **No embedded models of any kind** — no LLM, no OCR (Tesseract.js excluded), no ML weights, no Chrome built-in AI. Only classical algorithms + optional BYO LLM endpoint |
| 3 | License: **Apache-2.0** (final, 2026-12-07; explicit patent grant). No GPL; LGPL deps avoided. CI license check on dependencies |
| 4 | **No user-script manager in v1** — no `userScripts` permission; recipes are declarative JSON steps (click/fill/extract) run by bundled code only |

## Principles → hard constraints
| Principle | Constraint (checked in CI) |
|---|---|
| Free | No paid tier at launch; no license server |
| No data collection | Zero `fetch`/XHR in code paths except user-configured BYO-LLM endpoint; no analytics SDK; CSP blocks all remote origins by default |
| Local only | `chrome.storage.local` + IndexedDB; export/import as JSON file; optional `chrome.storage.sync` only if user toggles it (it goes to Google — say so) |
| No embedded models | No model weights, no WASM inference, no OCR, no Chrome built-in AI |
| BYO LLM (optional) | User pastes own endpoint/key (OpenAI-compatible / Anthropic / local ollama); key stays in local storage; off by default; per-request preview of what is sent |
| Narrow permissions | `activeTab`, `storage`, `alarms`, `notifications`, `sidePanel`; `tabs`/`history` as **optional_permissions** requested at feature use |

Policy facts verified: Limited Use restricts data to the disclosed single purpose and requires
a privacy policy if any user data is handled ([Limited Use](https://developer.chrome.com/docs/webstore/program-policies/limited-use), [Program Policies](https://developer.chrome.com/docs/webstore/program-policies/policies));
MV3 bans remotely hosted code except via documented APIs incl. User Scripts
([MV3 requirements](https://developer.chrome.com/docs/webstore/program-policies/mv3-requirements), [Improve security](https://developer.chrome.com/docs/extensions/develop/migrate/improve-security)).
Checked 2026-12-07:
- **Registration fee:** one-time $5, paid at sign-up, only some countries/regions allowed ([register](https://developer.chrome.com/docs/webstore/register), [2010 announcement](https://blog.chromium.org/2010/08/security-improvements-and-registration.html)). Not confirmed for Dec 2026; the sign-up page shows the current fee. Operator registers the developer account as **Doraemius**.
- **Review time:** usually a few days, sometimes a few weeks; contact support after 3 weeks pending. Sensitive permissions mean manual review ([review process](https://developer.chrome.com/docs/webstore/review-process)). Apr 2026 backlog notice: some submissions took 3+ weeks ([PSA](https://groups.google.com/a/chromium.org/g/chromium-extensions/c/VJ6DcpEn51Y)). → Phase 3 plan allows 3 weeks; keep v1 to `activeTab`/`storage`/`alarms`/`notifications`/`sidePanel`; privacy-policy URL must be live before submitting.
- **Trademark (USPTO search, 2026-12-07):** "doraemius" → **no results**. Control "doraemon" → 6 results: five DORAEMON marks dead/cancelled; one live — **DORAEMON GADGET CAT FROM THE FUTURE**, serial 86508894 (classes 016, 018, 020, 025, 028, 030, 041; Shogakukan-Shueisha Productions) ([USPTO search](https://tmsearch.uspto.gov/)). No live mark in class 009/042 (software). A Chinese court invalidated a look-alike character mark ([ANN](https://www.animenewsnetwork.com/news/2018-05-04/chinese-court-declares-trademark-invalid-for-similarity-to-doraemon/.131198)). Remaining risk: a look-alike/IP complaint → no blue robot-cat look, Tofu/Bubby art only. Not legal advice; USPTO only (no JP/EU/CN search).
(User Scripts API notes kept for a post-v1 revisit.)

## Changes after Phase 0 (2026-12-07) — see docs/phase0-market-scan.md
- **Positioning:** headline = "Works on every page, instantly. Free, no sign-in, no limits." Privacy is the proof point and launch hook, not the headline (users complain mostly about reliability, paywalls and login; privacy shows up mainly in research).
- **Page Report order:** Tables → CSV and Copy as Markdown first (proven non-AI demand: Instant Data Scraper 1M users, 4.9).
- **Reliability release gate:** Page Report must run on a 50-page fixture set (news, docs, SPA, CJK, YouTube, PDF viewer) with no blank output and no page breakage.
- **New: Privacy section in Page Report (tracker detection).**
  - v1: on click (`activeTab`), list known analytics/ad/session-replay scripts and beacons on the page (script `src`, resources loaded so far, inline signatures such as `gtag(`/`fbq(`), plus the count of other third-party hosts. Badge shows the tracker count for that tab after the report runs.
  - v1.1 (opt-in): automatic per-page badge. Needs optional host access to all sites → separate permission prompt, longer review.
  - Tracker list: **written by us (Apache-2.0)**. Do not bundle Disconnect or DuckDuckGo Tracker Radar lists — both CC BY-NC-SA ([Disconnect](https://disconnect.me/lists/basicfilter), [Tracker Radar fork](https://github.com/mainzelM/tracker-radar)); EasyPrivacy licence unverified.
  - Report only, no blocking (blocking = a different single purpose; leave it to uBlock/Privacy Badger).
- **v1 permissions:** `activeTab`, `scripting`, `storage`, `sidePanel`; `tabs` optional (Tab Report). `alarms`/`notifications` arrive with v1.1.
- **Code:** zero runtime dependencies, no build step, plain ES modules; tests with `node --test`.

## Feature set (no model)
### A. Structural reports ("artifact"-style, side panel → export HTML/MD)
- **Page report:** heading outline, readability (Flesch / CJK char-based), word & reading time,
  link map (internal/external/dead-on-click), tables extracted to CSV, images/alt-text audit,
  extractive summary (TextRank / TF-IDF top sentences), keyword cloud (YAKE/RAKE).
- **Tab/session report:** open tabs clustered by domain + TF-IDF title similarity, duplicates,
  stale tabs, memory-heavy candidates; one-click "save cluster as report".
- **Research report:** user selects N tabs → merged outline, shared keywords, quote board with
  source URLs, comparison table (from extracted `<table>`/spec lists).
- **History digest (opt-in `history`):** time-of-day heatmap, top domains, focus vs drift.
- Reports are self-contained single HTML files (charts inline SVG) — the "artifact" feel.

### B. Clustering & anomaly detection
- Clustering: TF-IDF + cosine + agglomerative / k-means; MinHash/SimHash for near-duplicates.
- Anomaly: z-score / IQR / EWMA on user-chosen numeric selectors (price, stock, score);
  page-diff watcher (structural DOM diff + text diff) with threshold; "new item in list" detector.
- Explainable output only: every flag shows the rule, the value and the baseline.

### C. Workflows
- **Reminders:** time (`alarms`) or condition ("price < X", "element appears", "page changed").
- **Recipes (no-code):** record click/fill/extract steps → replay on matching URL; export JSON.
- ~~Managed scripts~~ — deferred past v1 (decision 4).
- **Detection→action:** anomaly/diff fires → notification, highlight, append to report, or run recipe.

### D. Other frequently asked "AI" features doable without an LLM
Readability/reader mode · page → clean Markdown · table/list extractor to CSV · regex/entity
extraction (emails, dates, prices, phones — local, highlighted) · fuzzy search across saved pages
(MiniSearch-style local index) · form autofill templates · tab grouping by rule · language
detection (trigram) · cookie/tracker list per page · reading-time & focus timer ·
screenshot (no OCR — decision 2) · spell/grammar — leave to BYO LLM.

## Reusables in this repo (scouted)
| Source | Reuse |
|---|---|
| `ai-post-radar/PLAN.md` Lane 1 + `rubrics/radar-rubric-v1.json` | Deterministic heuristic signals (parallelism, list structure, CTA tail) → an opt-in "AI-written likelihood" structural badge, framed as radar not detector |
| `trending-intel/05-clustering-cross-sector.md` | c-TF-IDF top-terms per cluster; entity-set + velocity metadata pattern (drop embeddings/HDBSCAN → TF-IDF + agglomerative) |
| `trending-intel/06-digestion-summarization.md` | Digest layout for reports |
| `game-meta-intelligence/analysis-technical.md` | Anomaly/trend methods to port to JS |
| `youtube-doraemius/episode-ai-data-retention` + `reports/idea-eval-2026-11-18-local-assistant` | Privacy narrative; "rule-based script beats model" alternative already argued → launch video |
| `scripts/measurement-gate.py`, `measurement-validity.md` | Gate pattern for CI "no network" check |
| `doraemius-brand/` | Tofu/Bubby icon & promo tiles |

## Growth (downloads + ratings)
- Listing first line: "AI-style reports, zero data leaves your browser, no account, no model."
- Network-zero proof: open-source repo + CI badge + a "Network log" tab showing 0 requests.
- Launch with a Doraemius / @dofuai Short ("I audited 10 AI extensions' network traffic") → links listing.
- In-product rating ask only after 3rd successful report export, once, dismissible forever.
- Localize listing EN / zh-TW / ja (channel audience).
- No install telemetry: measure only via Web Store dashboard numbers.

## Phases, metrics, kills
| Phase | Deliverable | Terminal metric | Kill |
|---|---|---|---|
| 0 Probe (≤1 h) | Market scan + 20 reviews read | — | Privacy/cost not in top complaints → stop |
| 1 MVP (≤2 wk) | Page report + tab clusters + export; CI no-network test | Self-use 1 wk | Reports not used by operator twice/week → rethink |
| 2 Workflows | Reminders, diff watcher, recipes | — | — |
| 3 Publish | Listing, privacy policy (states "collects nothing"), video | Installs @30d, avg rating | <100 installs @30d with video → park |
| 4 BYO LLM | BYO endpoint (user scripts reconsidered only after v1 ratings) | rating ≥4.5 held | — |

Do-nothing baseline: existing free extensions (reader modes, tab managers) already cover pieces;
the differentiator is the combination + provable zero network.

## Review Focus (uncovered inputs)
1. CJK pages (tokenization for TF-IDF/readability) — use `Intl.Segmenter`.
2. SPA / infinite-scroll pages (diff watcher false positives).
3. 200+ open tabs (clustering latency budget <500 ms).
4. Pages with no `<h*>` structure (outline empty case).
5. BYO key accidentally exported in JSON backup — strip secrets from export.

## Publisher account (2026-12-07)
- Registered as **Doraemius**, declared **non-trader** (EEA). Switch to trader if the extension ever earns money (paid tier, affiliate links) or Doraemius becomes a business ([trader disclosure](https://developer.chrome.com/docs/webstore/program-policies/trader-disclosure)).
- 2-Step Verification is required to publish ([2SV policy](https://developer.chrome.com/docs/webstore/program-policies/two-step-verification)).
- Contact email must be verified and is shown on listings ([set up account](https://developer.chrome.com/docs/webstore/set-up-account)) → use a dedicated Doraemius address, not a personal one.
- Privacy policy LIVE: https://doraemius.github.io/doraemius-chrome-extension/privacy (Pages from `main` `/docs`).
- Publisher login: the Doraemius Gmail account (2FA on; address kept out of public docs). Public contact email: a separate contact-only Gmail, so the login address is not on listings.
- Code + Pages: public repo `github.com/doraemius/doraemius-chrome-extension` (Apache-2.0); privacy policy at `/privacy`, support = GitHub Issues.
- Agent access: a dedicated Chrome profile signed in as Doraemius + Claude in Chrome allowed on the developer dashboard; reading status only, never submit/publish/delete without operator confirmation; no passwords shared with the agent.

## Open items
- Closed: USPTO search (see above). Optional: JPO/EUIPO search before any paid tier.
