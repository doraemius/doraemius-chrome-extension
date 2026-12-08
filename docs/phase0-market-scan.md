# Phase 0 — Demand scan (2026-12-07)

**Method limit:** Chrome blocks extensions from scripting the Web Store, so no store pages were
read directly. The figures come from third-party trackers and blogs (snapshot dates vary). The
plan called for 20 one-star reviews read by hand; only ~6 raw reviews plus site-generated
complaint summaries were available → this is a **weak signal, Tier 0**.

## Market size (users / rating)
| Extension | Kind | Users | Rating | Source |
|---|---|---|---|---|
| Sider | AI sidebar | 5M–7.7M | 4.87–4.9 | [zplatform](https://zplatform.ai/best-ai-tools/ai-chrome-extensions/), [tooltivity](https://tooltivity.com/categories/ai-summarizer/browsers/chrome) |
| Monica | AI sidebar | 3M–3.7M | 4.8 | same |
| YouTube Summary w/ ChatGPT & Claude (Glasp) | AI | 2M | 4.25 | [chrome-stats](https://chrome-stats.com/keyword/ai_writing_summarization/summarize_website) |
| ChatGPT Summarize | AI | 100k | 4.17 | [chrome-stats](https://chrome-stats.com/d/cbgecfllfhmmnknmamkejadjmnmpfjmp) |
| Long tail of AI "summarize" tools | AI | 0.1k–80k | 1.5–4.96 | chrome-stats (300 results) |
| **Instant Data Scraper** | **no AI** (tables → CSV) | **1M** | **4.9** | [CWS listing](https://chromewebstore.google.com/detail/ofaokhiedipichpaobibbnahnkdoiiah) |
| Session Buddy | no AI (tabs) | 1M | 3.3 | [rabbitpair](https://www.rabbitpair.com/en/blog/10-best-tab-manager-chrome-extensions-2025) |
| MarkDownload | no AI (page → MD) | 70k | — | [CWS listing](https://chrome.google.com/webstore/detail/pcmpcfapbekmbjjkdalcgopdkipoggdi) |

## What users complain about
| Theme | Evidence | Strength |
|---|---|---|
| **Reliability** (fails, blank, breaks pages, endless output) | Main con on ChatGPT Summarize; 2026-12-04 reviews; removed "Summarize" | **Strongest** |
| Paywall / quota / API key | Aggregator summary of AI YouTube summarizers | Medium |
| Login friction | Same + one listing | Medium |
| Wrong / generic output | One listing | Weak |
| Privacy | Appears rarely in user reviews | **Weak in reviews** |

## Privacy: real, but researchers flag it, not reviewers
- UC Davis (USENIX Security 2025): AI assistants send full page content, sometimes form inputs; Merlin sent a Social Security number from an IRS form; Monica and Sider profiled users ([UC Davis](https://www.ucdavis.edu/news/uc-davis-study-reveals-alarming-browser-tracking-genai-assistants), [arXiv 2503.16586](https://arxiv.org/html/2503.16586v2)).
- UCL study: of 10 assistants only Perplexity showed no tracking ([UCL](https://www.ucl.ac.uk/engineering/news/ucl-study-exposes-privacy-risks-ai-powered-browser-assistants)).
- Incogni 2026: 52% of 442 AI extensions collect some user data ([Incogni](https://blog.incogni.com/chrome-extensions-privacy-2026/)).

## Verdict against the pre-registered kill rule
Rule: stop if privacy/cost/login/hallucination are not top complaints.
- Cost + login: **present** (medium). Privacy + hallucination: **weak** in reviews. Top complaint is
  **reliability**, which the rule did not list.
- → **Do not stop; re-aim the positioning.** Lead with *"works on every page, instantly, free, no
  sign-in, no quota"*; use privacy as the proof point and the launch-video hook (the UC Davis
  findings), not the headline.
- Non-AI utilities reach 1M users with 4.9 ratings (Instant Data Scraper) → a model is not required
  for scale. Tables → CSV should be prominent in v1.

## Plan changes
1. Listing headline: reliability + free/no-login first, privacy second.
2. Page Report: put "Tables → CSV" and "Copy as Markdown" up front (proven non-AI demand).
3. Reliability is a release gate: test the Page Report against a 50-page fixture set (news, docs,
   SPA, CJK, YouTube, PDF viewer) — no blank output, no page breakage.
4. Launch Short: "What your AI extension sends home" built on the UC Davis study.

## Still unverified
- Raw one-star review sample (20) — needs a human reading the store, or a store-review source the
  extension can read.
- Search volume per keyword (no source checked).
