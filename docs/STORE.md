# Chrome Web Store readiness

Checked 2026-12-08 against Google's publisher docs (sources at the end). **✅** met and enforced or
prepared in this repo · **🟡** partly, or prepared but not submitted · **⬜** to do · **👤** only the
publisher account owner can do it.

## Package
- ✅ Manifest V3; no remote code, no `eval`, no obfuscation; code is submitted as written (no bundler,
  no minifier). One generated file, `src/content/ai-probe-auto.js`, is readable and has its source next to it.
  Enforced: `npm run check` (no-network, CSP, probe staleness).
- ✅ 128×128 icon with 16 px transparent padding, plus 16/32/48 (`icons/`, `npm run icons`). Enforced:
  `checkStore` in `scripts/check-manifest.mjs` (icon present, referenced files exist with exact case,
  name ≤ 75 and description ≤ 132 characters).
- ✅ Package contains only `manifest.json`, `src/`, `icons/`, `LICENSE` (`npm run package`).
- 🟡 Test the packed ZIP, not only the folder, before each upload (manual: unzip, Load unpacked, click the icon).

## Listing
- ✅ Name: *Doraemius — Web & AI Security Checker*. Description (132): from `manifest.json`.
- ✅ Screenshots 1280×800 (`store-assets/screenshots/`, `npm run shots`): trackers, hidden AI, scam signals,
  AI info. Store assets show no real third-party site, model or vendor names except as plain report evidence
  on demo pages.
- ⬜ Small promo tile 440×280 (optional; items without one are shown after items with one). Marquee 1400×560
  only needed to be featured.
- ⬜ Detailed description: first sentence says what it does; mention **at most five** brands or products;
  no keyword repetition (a word under 5 times); no testimonials; no "best", "#1" or award claims.
  Draft below.
- ✅ Support: GitHub issues (issue forms) and SECURITY.md.
- 🟡 Category: likely *Privacy & Security*. Google says it does not feature anti-virus tools; the listing
  should describe a **page checker**, not anti-virus or protection, and must not mimic browser warnings.

## Single purpose (risk)
Google requires one narrow purpose. Proposed statement:
> *Shows what the current web page does: which companies track you, what AI it runs, and scam warning signs.*

- ✅ Page report, trackers, AI detection, signals, exports all serve that purpose.
- 🟡 **Tabs** (duplicates, stale tabs, topic groups) is a different purpose. Options: remove it, move it to a
  separate extension, or present it only as "check all open tabs" and accept the review risk. **Maintainer decision.**

## Privacy tab (dashboard fields)
| Field | Answer to give |
|---|---|
| Single purpose | statement above |
| `activeTab` | Read the page the user asks to check, only after a click on the icon or the shortcut. |
| `scripting` | Run the page check inside that page (read text, tables, request log); nothing is changed. |
| `storage` | Keep the current report and the last 25 reports on this device. |
| `sidePanel` | Show the report beside the page. |
| optional `tabs` | Tabs report: titles and addresses of open tabs, processed on this device. Asked when used. |
| optional host access (`https://*/*`, `http://*/*`) | Re-check a page after it changes, and the opt-in "Watch AI from page load", for **one site at a time**, asked inside the click. Expect a longer review for this. |
| Remote code | **No, I am not using remote code.** |
| Data collected | **None.** Certify Limited Use compliance. |
| Privacy policy URL | <https://doraemius.github.io/doraemius-chrome-extension/privacy> (contains the Limited Use statement) |

- ✅ Privacy policy says local-only storage, every permission, and the AI info behaviour; matches the code
  (PROMISES P1–P10).
- ✅ AI info discloses in the UI (button tooltip and status) that its questions go to the page's chat.

## Account (👤)
- 👤 2-Step Verification on the publisher Google account (required to publish).
- 👤 Publisher email that receives mail (rejections, warnings and policy changes arrive by email).
- 👤 Trader / non-trader declaration; verified publisher site (optional "Official URL").
- 👤 One-time registration fee (check the current amount in the dashboard).

## Review expectations
- Every upload is reviewed; usually days, up to weeks. New developer + new item + broad optional host
  permissions all lengthen it. Promo images are reviewed within a week.
- Rejection does not change the live listing; warnings give 7–30 days to fix; one appeal per decision.

## Listing description draft
> Doraemius checks the page you are on and shows, in plain words:
> • which companies track you (analytics, ad networks, fingerprinting) and every outside site the page contacts
> • what AI the page uses: calls to AI services, AI hidden behind the site, models running in your browser,
>   or an AI engine on your own computer, each marked seen / likely / possible
> • warning signs common on scam and clone pages: a title naming another site, password forms that send
>   elsewhere, pop-under tabs, ad redirects
> Export a report as HTML, JSON or Markdown. Free, open source, no account.
> Nothing leaves your browser: no servers, no analytics, no remote code.

## Sources (read 2026-12-08)
Program policies <https://developer.chrome.com/docs/webstore/program-policies/policies> ·
Limited Use <https://developer.chrome.com/docs/webstore/program-policies/limited-use> ·
User data FAQ <https://developer.chrome.com/docs/webstore/program-policies/user-data-faq> ·
Privacy tab <https://developer.chrome.com/docs/webstore/cws-dashboard-privacy> ·
Listing <https://developer.chrome.com/docs/webstore/cws-dashboard-listing> ·
Images <https://developer.chrome.com/docs/webstore/images> ·
Review process <https://developer.chrome.com/docs/webstore/review-process> ·
MV3 requirements <https://developer.chrome.com/docs/webstore/program-policies/mv3-requirements> ·
Spam FAQ <https://developer.chrome.com/docs/webstore/program-policies/spam-faq> ·
Quality guidelines FAQ <https://developer.chrome.com/docs/webstore/program-policies/quality-guidelines-faq> ·
Troubleshooting <https://developer.chrome.com/docs/webstore/troubleshooting> ·
Remote hosted code <https://developer.chrome.com/docs/extensions/develop/migrate/remote-hosted-code>.
Name and description length limits: Chrome manifest docs (not re-read in this pass).
