# Evidence log

Bugs found, controls run, limits measured, approaches rejected. Newest first. Reusable lessons go here
so nobody has to rediscover them.

## Verification runs
| Date | Extension | What | Result |
|---|---|---|---|
| 2026-12-08 | 0.8.2 | `npm run ablate` (baseline + 13 ablations) | 13/13 caught, each by its intended test. Two instrument faults found on the way: 0/11 (test output misread) and a vacuous "all caught" (the list-staleness test failed on every ablation); both fixed, see ABLATION.md |
| 2026-12-08 | 0.8.2 | `npm run lint:docs` first run | 6 problems: 4 orphan docs (fixed by links), 2 linter false alarms (folder link, PR template H1; rules narrowed) |
| 2026-12-08 | 0.8.2 | `npm run kit` with a throwaway signing key | CRX3 signed and checked against the key; key inside the repo refused |
| 2026-12-08 | 0.8.2 | `npm run e2e`, three runs after the view-state fix | 44/44 each (before the fix: History check red 3/3) |
| 2026-12-08 | 0.8.2 | packed store ZIP on real sites | 8 AI/news sites as expected; 2 bugs found (E14, E15) |
| 2026-12-08 | 0.7.1 | `npm run e2e` (+ SHOTS) on Chrome for Testing 158, twice | 45/45 both |
| 2026-12-08 | 0.7.0 | `npm run e2e` on Chrome for Testing 158 | 43/43 |
| 2026-12-08 | 0.7.0 | `npm run verify` + `npm run audit` | 82 unit tests; 0 vulnerabilities; 18 packages with verified attestations |
| 2026-12-08 | 0.7.0 | review sign-off on the untouched PR template | not signed off (3 incomplete), as expected |
| 2026-12-08 | 0.8.2+ | `npm run coverage` after the branch tests | 109 tests; 100 % lines, branches, functions of `src/lib` |
| 2026-12-08 | 0.8.2+ | coverage control: gate without `test/branches.test.mjs` | exit 1, as expected |
| 2026-12-08 | 0.8.2+ | `npm run ablate` | 13/13 caught |
| 2026-12-08 | 0.8.2+ | Keychain probe: item with no trusted app vs default item, read by `security` | no-trust read blocked until the user answered a Touch ID dialog; default item read silently (so `-T ""` is required) |
| 2026-12-08 | 0.8.2+ | 2048-bit key (1624 base64 chars) through `security -i` and back | identical, parses |
| 2026-12-08 | 0.8.2+ | `REQUIRE_CRX=1 npm run kit` with the Keychain key | one Touch ID prompt; CRX3 header carries the printed public key (fp 6cdbe8b0…); no temp key left |
| 2026-12-08 | 0.8.2+ | `npm run ablate` | 14/14 caught |
| 2026-12-08 | 0.8.2+ | `npm run shots` (store images) viewed at 640×400, the store's display size | panel text readable; found and fixed: old version 0.8.1 in shots, a hover state left by the suite's mouse, the chat box hiding shot 4's answer at page zoom 1.6; small tile redrawn without sentences |
| 2026-12-08 | 0.8.2+ | `scripts/backup-crx-key.sh` (pipeline dry run with a throwaway key; then the maintainer's real run) | throwaway: decrypt + fingerprint OK; real: printed OK, 1248-byte `.enc` on the backup share |
| 2026-12-07 | 0.6.2 | `npm run e2e`, two consecutive runs | 39/39 both; no stray browsers |
| 2026-12-07 | 0.6.2 | planted control `PLANT=async-listener` | 29/39 (10 red, as expected) |
| 2026-12-07 | 0.6.2 | `npm run verify` | lint 0, types 0, guards pass, 73 unit tests, coverage 98.8 % lines / 82 % branches |
| 2026-12-07 | 0.6.2 | coverage gate control (lines=100) | exit 1, as expected |

Per-check results: of a published release, the `results.json` attached to it on GitHub; of its release pull request,
`e2e/results.json`; of the latest run on your machine, `e2e/out/results.json`;
of a CI run, its `e2e-results` artifact.

## Bugs found by the end-to-end harness (all fixed in 0.6.2)
- **E1 Async panel listener.** `chrome.runtime.onMessage.addListener(async …)` returns a promise, which Chrome
  treats as a reply. With a second panel open, it answered the worker's `exec` messages with nothing, so
  Watch live, outline jumps and AI info stopped. Fix: sync listener calling an async helper. Guard: lint rule
  + unit test + planted e2e control.
- **E2 Pop-up replaced the report.** A tab opened by the watched page became active; the panel cleared the
  report and lost the "new tab opened" finding. Fix: ignore tabs whose `openerTabId` is the watched tab, and
  only react to navigation of the reported tab.
- **E3 NDJSON never visible.** Chrome's Resource Timing hides that content type, even same-origin in this
  test; `event-stream` is visible. Fix: Ollama-style `/api/chat` also matched by slow small streaming.
- **E4 AI info pressed Enter instead of Send.** Distance measured corner to corner, so a Send button next
  to a tall chat box looked 506 px away. Fix: gap between the two boxes.

## Bugs found while making screenshots (fixed in 0.7.1, each with a failing e2e check first)
- **E5** Signals section title and badge kept old counts when Watch live added a finding.
- **E6** AI info button and Network title not refreshed when Watch live found on-device AI.
- **E7** "1 hosts", "1 medium signals".
- **E8** (harness) Save HTML read while still downloading → wait for a stable size.
- **E9** (packaging) No icon in the package; the store rejects that. Added icons and a manifest check.
- **E10** (process) PR template placeholders counted as review evidence; checker now rejects `<...>`.
- **E11** (process) Committed e2e results rewritten by every run → conflicts in contributor PRs; now `e2e/out/`.

## Found on GitHub (0.8.1)
- **E12** First CI run: Chrome would not start on ubuntu-latest; stderr was never read. Now drained into the
  error; `--no-sandbox` on Linux CI (cause not confirmed: Chrome's own message was never seen).
- **E13** Dependabot PRs (#2–#4) failed the review sign-off: a bot cannot write the footer. Exception for
  `dependabot[bot]` changing only `package.json`, the lockfile or workflow files.

## Found with the packed store ZIP on real sites (0.8.2)
- **E14** OpenRouter's own site reported as "calls OpenRouter directly" (site = provider on the same domain).
- **E15** Yellow AI row with count 0 → badge `!` on DeepSeek, AI missing from Qwen's badge number.
- **E16** CI: History replaced by a background page read (race). New e2e check reproduced it 3/3; fixed by view state.
- **E17** General AI-chat rule (self-description + chat box): +chatbot.app; controls clean (Verge AI, Wikipedia LLM, zendesk.com).
- **E18** CI `verify` failed: the kit script imported Chrome for Testing at load time, so a unit test needed
  Chrome (CI's verify job has none; local hooks passed because Chrome is installed here). Reproduced with an
  empty `HOME` (94/95), fixed by loading Chrome only when signing (95/95). Local hooks cannot replace CI.
- **E19** Pushing coverage to 100 % branches found three crashes and one dead rule, each confirmed on the old code first:
  a malformed affiliate link (`http://[bad?ref_id=1`; `a.href` returns such text unresolved) or a malformed script
  `src` threw in `analyzeSignals`; an unparsable page URL threw in `analyzeNetwork`; and the AI row's
  "your messages go to it" note could never show, because the AI-looking-endpoint rule always overwrote it.
Method: the kit ZIP with `<all_urls>` added (our harness cannot click the toolbar icon), Analyze in the real side panel.

## Found in the Actions history (2027-01-01 and 2027-01-02)
- **E20** `CVE label` did not start: all 23 runs from 2026-12-08 to 2026-12-30 ended in `startup_failure`, and two
  more while #18 was open. First success: #16, 2027-01-02. GitHub blocks `pull_request_target`
  on public repositories by default (https://gh.io/securely-using-pull_request_target). Now `pull_request` with
  explicit `permissions:`, which GitHub documents for Dependabot pull requests.
- **E21** `Security watch` stayed green with 4 open minimatch advisories: the default shell has no `pipefail`, so
  `npm audit | tee` hid the failure and no `cve` issue was opened (run 53155217849 lists them and is green). #18 fixed it with `shell: bash`; since #19 the watch
  has no such pipe and decides from its own exit codes (E22).
- **E22** Left over from E20 and E21. `npm audit` exits 1 for an advisory and for an unreachable registry (reproduced with
  a dead registry). So `cve-diff` read a failed head audit as "all advisories fixed", and the daily watch would have
  opened a false issue. Now an audit without a usable result is an error, and only exit code 3 opens an issue.
  Two existing tests changed for this (diff of #19): the cve-diff test accepted `{}` (no `vulnerabilities` key) on
  both sides as "no fixes" and now expects an error for it, while `{"vulnerabilities":{}}` still means none; and the workflow
  test from #18 moved its two rules into `check-workflows.mjs`, with planted bad cases and three more rules.
- **E23** (process) The sign-off for #18 and #19 said `docs` and `test` were done without DOCS.md and TEST.md being opened (the agent's own account).
  The sign-off check reads the evidence text and cannot see that. Found by a second review on 2027-01-02: stale lines in
  ARCHITECTURE and TESTING, missing decisions and sources, and docs that said a green sign-off proves the review was done.
- **E24** (key restore) The restore command in RELEASE.md printed the private key on the screen and saved nothing. The new one saves
  it in a new private folder and shows the public fingerprint. Tried on Linux on 2027-01-02 with a throwaway key: the right
  passphrase gives the right fingerprint, a wrong one does not, it stops if the folder cannot be made, and `scripts/crx.mjs` picks the file up. No kit was signed with it,
  and it was not tried on the Mac or with the real backup.

## Bugs found earlier (from live use)
- Side panel cannot get `activeTab` → page reads moved to the service worker (0.3.x).
- Panel button failed after navigation → per-site optional host permission inside the click (0.4.1).
- SPA address change wiped the report → re-read instead (0.4.2).
- claude.ai labelled "calls Anthropic directly" → AI site's own service mapping (0.4.3).
- AI info clicked "Mask…" because `/ask/` matched → word-boundary `send|submit` (0.6.1).

## Harness lessons (reusable)
- Regular Chrome no longer honours `--load-extension`; Chrome for Testing does.
- Stale Chrome processes on a fixed debug port silently answer the next run → pick a free port, close
  with `Browser.close`, kill only `dor-e2e-` profiles.
- Use `--proxy-server` to a local fixture server rather than host-resolver rules.
- `click()` must open parent `<details>` first; CDP input clicks did not reach page tabs, so page-side
  actions use an in-page `click()`.
- Downloads with the same name overwrite quietly → `allowAndName` download behaviour.
- A JSON file may still be writing when it appears → retry the parse.

## Rejected approaches
- `@puppeteer/browsers` to download Chrome for Testing: replaced by `scripts/install-cft.mjs` (built-in fetch).
- Dependabot metadata action to detect CVE PRs: replaced by comparing `npm audit` of base and head lockfiles
  (no third-party action; the pull request's package files are only read, and the scripts come from the base commit. Since
  #18 the workflow file itself comes from the pull request: see ADJUDICATION, 2027-01-02).
- Puppeteer/Playwright as a dependency: not needed; a 60-line CDP client avoids adding Puppeteer or Playwright.
- Asking the remote AI "AI info": would send a question to a third party; violates P1/P7.

## Data provenance
- Tracker list and signal tuning: HAR captures of ad-heavy, commerce and bank sites (bank captures
  analysed without cookies or bodies). Analysis notes live outside this repo (maintainer's planning
  repo, `docs/v0.3-sample-analysis.md`); captures are never committed.
