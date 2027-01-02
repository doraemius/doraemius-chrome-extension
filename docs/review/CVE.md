# CVE patch procedure

## What is watched
| What | How | Where |
|---|---|---|
| Development packages | Dependabot security updates (instant) and weekly version updates | `.github/dependabot.yml` |
| Same, as a daily check | `npm audit --package-lock-only` | `.github/workflows/security.yml` |
| Node runtime | `.nvmrc` must be an LTS line with more than 90 days of support (`scripts/check-runtime.mjs`, source: nodejs/Release schedule) | `security.yml` daily, `ci.yml` per pull request |
| Node patch releases | CI installs the latest patch of the `.nvmrc` line on every run (`check-latest: true`) | `ci.yml` |
| Chrome for Testing | e2e downloads the current Stable each run | `scripts/install-cft.mjs` |
| GitHub Actions | Dependabot (monthly) | `dependabot.yml` |
| The extension itself | ships no packages; runs in the user's Chrome (`minimum_chrome_version` 116) | `manifest.json` |

When the daily watch finds something, it opens (or comments on) one issue labelled **`cve`**.
A red run without an issue: read the *verdict* step. Code 3 means a patch is needed but the issue step failed; any
other non-zero code means the check could not run (registry or schedule unreachable): run it again.

## Patching
1. Dependabot security pull request: `cve-label.yml` labels it **`cve-fix`** when it removes an advisory and adds none,
   and comments the advisory ids. Otherwise: `npm audit fix` (never `--force` without a test review), or
   `npm update <pkg>`, in a branch named `cve/<advisory>`; add the `cve-fix` label yourself.
2. Runtime: change `.nvmrc` to the current LTS major and `engines.node` in `package.json`; run everything.
3. Run `npm run verify`, `npm run audit`, `npm run e2e`.
4. Dependabot's own pull requests need no footer (version files only); a person's CVE pull request does.
   Footer: only `cve`, `test` (and `dependency` if packages changed) are required for a `cve-fix` pull request:

```markdown
<!-- agentic-review -->
| Review | Status | Evidence |
|---|---|---|
| cve | done | fixes GHSA-xxxx-xxxx-xxxx (eslint dev dep); npm audit: 0 after, 1 before |
| dependency | done | version bump only, no new packages; npm run deps passes |
| test | done | verify green; e2e 43/43 |
```
5. If a fix needs more than a version bump (code changes), drop `cve-fix`: it becomes a normal pull request
   with the full reviews.
