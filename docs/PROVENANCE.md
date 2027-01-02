# Provenance: where things come from

Every list, number, image and claim in this repository should be traceable to its source. If you cannot say
where something came from, treat it as unverified and say so.

## Code and authorship
- **Authors.** Commits by the agent are made as `doraemius` and end with a `Co-Authored-By:` line naming the
  model. Exception: eight non-merge commits dated 2026-12-07 to 2027-01-01 have `Jimmy Sun` as git author
  and a Claude `Co-Authored-By:` line (`git log --no-merges --author='Jimmy Sun'`). Pull requests made by the agent say so at the end. GitHub records who approved and who merged each
  pull request.
- **No generated code without its source.** The one generated file, `src/content/ai-probe-auto.js`, is built
  from `src/content/ai-probe.js` by `scripts/build-probe.mjs`; `npm run check` fails if it is stale.
- **No bundler, no minifier.** The uploaded package is the source as written (`npm run package`).
- **Dependencies.** None at runtime. Development tools are on the `deps-policy.json` allowlist, and
  `npm run audit` checks registry signatures and attestations.

## Detection lists (`src/lib/network.js`, `src/lib/trackers.js`)
| List | Source | Checked |
|---|---|---|
| AI chat sites, China/Europe/Japan/Korea/routers | maintainer's list, 2026-12-08 | each address fetched by HTTP the same day; redirects followed (`kimi.moonshot.cn` → `kimi.com`, `yiyan.baidu.com` → `wenxin.baidu.com`); rinna, EXAONE, CLOVA X, Yuewen did not answer and are kept unconfirmed |
| AI sites, second list (global, privacy-first, arenas, gateways) | maintainer's list, 2026-12-08 | unit test; 12 loaded in Chrome (no typing, no sign-in) |
| General AI-chat rule (self-description + chat box) | patterns seen on those 12 pages | live run with the packed build on unlisted sites and controls; see [EVIDENCE.md](EVIDENCE.md) E17 |
| AI provider endpoints and path shapes | public API documentation of each provider (heuristic, not exhaustive) | unit tests with positive and negative cases |
| Trackers | well-known tracker hosts | unit tests; real-page spot checks |

## Test evidence
- `e2e/results.json` is the **release record**: written only with `E2E_RECORD=1`, it holds the extension
  version, commit, Chrome version, and every check with its evidence. The copy attached to each
  GitHub Release comes from a fresh run on the tag, not from the committed file.
- Everyday runs write `e2e/out/results.json` (not committed; CI keeps it as an artifact).
- Every fixture page used by the tests is in `e2e/fixtures.mjs`: no real site is contacted by the tests.

## Images
- **Screenshots** (`store-assets/screenshots/`): the real extension on the local fixture pages, made by
  `npm run shots`. The AI-info answer shown is the fixture's canned reply and is labelled as a demo.
- **Promo tiles and icon**: rendered from the HTML and SVG sources in `store-assets/src/` (`npm run icons`,
  `scripts/render-html.mjs`). No third-party logos.

## Store and policy claims
- Chrome Web Store requirements and their source pages, with the date read: [STORE.md](STORE.md), "Sources".
- Google quotes in decisions (local data disclosure, lost signing key): [ADJUDICATION.md](ADJUDICATION.md) and
  [RELEASE.md](RELEASE.md), with links.
- Trademark search (USPTO, "doraemius", no results, 2026-12-07): [PLAN.md](../PLAN.md).
- Demand scan before the project started (third-party trackers and blogs; store pages could not be read):
  [phase0-market-scan.md](phase0-market-scan.md).

## GitHub Actions claims (read 2027-01-01 and 2027-01-02)
| Claim | Source |
|---|---|
| `pull_request_target` is blocked on public repositories by default; GitHub says to allow it only when necessary | [GitHub: securely using pull_request_target](https://gh.io/securely-using-pull_request_target); same text in the annotation of run 52780163952 |
| Dependabot's token is read-only unless `permissions:` raises it | [GitHub: Dependabot on Actions](https://docs.github.com/en/code-security/dependabot/troubleshooting-dependabot/troubleshooting-dependabot-on-github-actions) |
| With no `shell:` a Linux step runs `bash -e`, without `pipefail`; `shell: bash` adds it | [GitHub: workflow syntax](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax); the shell line in our own run logs |
| In this repository, `pull-requests: write` was enough for `gh label create --force`, `gh pr edit` (add and remove a label) and `gh pr comment` | live test in this repository on 2027-01-02, run 53251188682: every write passed with it and failed with `read` |
| How often `CVE label` failed to start, and its first success | the workflow's run list on GitHub: 25 `startup_failure` runs, 48027060216 to 53247942527; first success 53248514140 (#16) |
| Each workflow has succeeded on GitHub | runs 53251598939 (CI), 53251459587 (sign-off), 53248514140 (CVE label, before #19), 53251630369 (Security watch), 48041806772 (Release) |
| With a stand-in for `gh`, the steps opened an issue, commented on an open one, and added and removed the label | local replay of the real `run:` blocks, 7 cases, 2027-01-02, listed in the description of #19 |
| With "dismiss stale approvals" on, an approval is cancelled when a push changes the pull request's diff | [GitHub: protected branches](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches); #18 kept its approval after *Update branch* |

## The signing key
Generated on the maintainer's machine by `npm run crx-key -- --keychain` on 2026-12-08 and stored in the login Keychain of that Mac (last documented use the same day; on 2027-01-02 the
maintainer believed it was still there; [how to check](RELEASE.md#signing-key-verified-crx-uploads)) (Touch ID or password on every use; fingerprint `6cdbe8b0b585d19edb1679abe3dfca3f4cb7eff5f9db8141960677679c82c65f`); the private key never enters the repository, CI or
the Google account. Its public-key fingerprint is printed when it is created; write it down with the backup.
