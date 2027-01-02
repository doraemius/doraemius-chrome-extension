# Ablation: does each rule have a test that would notice it breaking?

A test suite can pass while protecting nothing. **Ablation** checks the opposite direction: switch off one rule,
run the tests, and see that something fails. If nothing fails, that rule could break silently.

## Run it
```sh
npm run ablate              # every ablation, about 1 s each
npm run ablate -- <id>      # one of them
```
It copies the repository to a temporary folder, first checks the untouched copy passes (the baseline), then
removes one rule at a time and runs the unit tests. Output per rule: `caught` (a test failed; good) or
`MISSED` (nothing noticed; add a test). Exit code 1 if anything is missed.

A unit test also checks that every ablation still finds its rule in the code, so an entry whose code text is gone is noticed.

## What is ablated
| Id | Rule switched off | Caught by |
|---|---|---|
| `chat-box-required` | unlisted AI chat needs a chat box, not just the word "AI" | AI-chat self-description test (article about AI must stay quiet) |
| `ai-self-description` | unlisted AI chat needs the page to call itself AI | same test (support desk chat box must stay quiet) |
| `path-entries` | `host/path` AI-site entries match only that page | second-list test (plain DuckDuckGo search must stay quiet) |
| `own-api-not-direct` | an AI site's own API is not a third-party call | OpenRouter test |
| `badge-count-floor` | a yellow or red AI row always shows a number | DeepSeek/Qwen badge test |
| `ip-redaction` | IPs embedded in host names are removed from reports | redaction test |
| `placeholder-evidence` | template `<...>` text cannot sign off a review | review placeholder test |
| `dependabot-scope` | the Dependabot exception covers only `package.json`, the lockfile and workflow files | Dependabot test |
| `crx-key-check` | a CRX counts only if signed by our key | CRX signing test |
| `key-outside-repo` | the signing key may not be inside the repository | CRX signing test |
| `keychain-asks` | the Keychain copy of the key asks for Touch ID or a password on every read | Keychain test |
| `doc-orphans` | every doc is linked from another doc | doc lint test |
| `doc-anchors` | a link to `#section` must find that heading | doc lint test |
| `permission-budget` | no optional permission beyond the budget | no-Tabs test |
| `workflow-trigger` | no workflow uses `pull_request_target`, which GitHub blocks on public repositories by default | workflows test |
| `audit-exit-code` | a failed comparison piped to `tee` fails the step | workflows test |
| `audit-must-answer` | an audit that did not run is an error, not "no vulnerabilities" | cve-diff test |
| `cve-fix-adds-none` | a pull request that adds an advisory is not a CVE fix | cve-diff swap test |
| `watch-exit-code` | the daily watch is told that a patch is needed | daily watch test |
| `watch-opens-issue` | exit code 3 from the advisory check starts the step that opens the `cve` issue | workflows test |
| `hidden-failure` | the text rule in `check-workflows.mjs` that flags failures hidden with `\|\| true` or `\|\| :` | workflows test |

Last run (2027-01-02): **21/21 caught**, baseline passing.

## Browser-level ablations (end to end) and the coverage gate
Unit tests cannot see the side panel. These are run by hand when the related code changes:
| Ablation | How | Expected |
|---|---|---|
| Async message listener (bug E1) | `PLANT=async-listener npm run e2e` | many checks red (last run: 10 red, 29/39, when the suite had 39 checks) |
| Panel view state (bug E16) | remove the `view !== 'page'` guard in `src/sidepanel.js`, run `npm run e2e` | "History stays open…" red (3/3 runs before the fix) |
| Coverage gate | run the gate without `test/branches.test.mjs` | `npm run coverage` exits 1 |

## When you add a rule
1. Write its test first (it fails), then the rule (it passes).
2. Add an entry to `ABLATIONS` in `scripts/ablate.mjs`: the exact line that enforces the rule and a
   replacement that disables it.
3. `npm run ablate -- <id>` must say `caught`. Before the pull request, run all of them: `npm run ablate`. Put the result in the pull request's test row.

## Lesson from building this
The first run reported **0/11 caught**. The rules were fine; the script read the test output in the wrong
format, so every failure looked like a pass. A check that reports *nothing* found deserves as much suspicion as
one that reports everything: that is why the script now runs a baseline first, and why each result names the
test that failed.

The second fault was the opposite. A unit test that keeps this list in step with the code fails whenever a
rule's line changes, which is exactly what every ablation does. For a moment every ablation counted as
"caught" for that reason alone. The runner now ignores that bookkeeping test, so "caught" means a test about
the rule itself failed.
