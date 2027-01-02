# CVE patch procedure

## What is watched
| What | How | Where |
|---|---|---|
| Development packages | Dependabot security updates (when an advisory is published) and weekly version updates | `.github/dependabot.yml` |
| Same, as a daily check | `npm audit --package-lock-only` | `.github/workflows/security.yml` |
| Node runtime | `.nvmrc` must be an LTS line with more than 90 days of support (`scripts/check-runtime.mjs`, source: nodejs/Release schedule) | `security.yml` daily, `ci.yml` on pull requests and pushes to `main` |
| Node patch releases | CI installs the latest patch of the `.nvmrc` line on every run (`check-latest: true`) | `ci.yml` |
| Chrome for Testing | CI and the release run `npm run e2e:install` first, which fetches the current Stable | `scripts/install-cft.mjs` |
| GitHub Actions | Dependabot (monthly) | `dependabot.yml` |
| The extension itself | ships no packages; runs in the user's Chrome (`minimum_chrome_version` 116) | `manifest.json` |

The daily watch makes two checks, advisories and Node support. The *verdict* step prints one code for each:

| Codes | Meaning | What the run does | What you do |
|---|---|---|---|
| both 0 | fine | green | nothing |
| at least one 3 | a patch is needed | red; opens one issue labelled **`cve`**, or comments on the open one | patch (below). No issue or comment? See why the *open or update the cve issue* step failed or did not run |
| no 3, but one is another number or empty | that check gave no usable answer, for example the registry was unreachable | red, no issue | read the log of the check whose code is not 0 (*audit* or *runtime*; the step itself can look green); empty: an earlier step failed. Run it again if it was an outage |

## When `cve-fix` is right
The label reduces the footer to `cve`, plus `dependency` and `test` if the changed files call for them, so both must be true for the **latest commit**:
1. The diff changes only version numbers (packages with their lockfile entries, Node, actions): no scripts, permissions, workflow steps or code.
2. Comparing `npm audit` on the base branch and on the pull request lists at least one advisory gone and none added.

`cve-label.yml` helps with point 2 only, and only on Dependabot pull requests. On each open, reopen or push it removes an old
label, compares, and if point 2 holds adds the label and a comment listing the advisories. **Do not trust the label by itself**: it can
be left over from an earlier commit. Check both points for the latest commit before you use the short footer.
If either point fails, remove the label. The usual footer rules then apply, including the Dependabot exception (step 4 below).
That exception looks only at who and which files: read the diff before approving.

## Patching
1. Advisory in a package: use the Dependabot pull request that fixes it. If there is none: `npm update <pkg>` or `npm audit fix` in a branch named
   `cve/<advisory>` (never `--force` without a test review), and add `cve-fix` if both points above hold (ask the
   maintainer if you cannot add labels).
2. Node support: change `.nvmrc` to the current LTS major and `engines.node` in `package.json`; run everything. With no
   advisory removed, this is a normal pull request without `cve-fix`.
3. Run `npm run verify`, `npm run audit`, `npm run runtime` (Node support), `npm run e2e`. If an advisory on `main` turns the audit red on other pull requests
   too, merge the fix that turns it green first, then press *Update branch* on the others and check their own result.
4. Footer. A Dependabot pull request that changes only `package.json`, `package-lock.json` or `.yml`/`.yaml` files directly in
   `.github/workflows/` needs none, labelled or not. Every other pull request needs one; if it has `cve-fix`, the rows are
   `cve`, plus `dependency` and `test` where the [table](README.md#which-reviews-a-change-needs) asks for them:

```markdown
<!-- agentic-review -->
| Review | Status | Evidence |
|---|---|---|
| cve | done | <advisory id and package; npm audit: N before, N after> |
| dependency | done | <version bump only? new packages? npm run deps result> |
| test | done | <verify result; e2e NN/NN> |
```
