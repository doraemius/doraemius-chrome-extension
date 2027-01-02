# Review process (agents and humans)

Every pull request goes through the reviews its changes require, and records the result in a **review
footer** in the pull request description. The one exception is an eligible Dependabot pull request (below). The **Agentic review sign-off** check
(`.github/workflows/review.yml` → `scripts/check-review.mjs`) reads the footer and is GitHub's sign-off:
when a footer is required, green means every required row says `done` with some evidence text (not a `<...>` placeholder), or `omitted` with a reason where that is allowed.
It cannot tell whether the checklist was really followed (EVIDENCE E23): that rests on the author and the approving person.

## Which reviews a change needs
Each changed file counts once, for the **first** row that matches it (so `scripts/check-*` is privacy, not arch).
`docs` is added to every pull request, except with `cve-fix`. Eligible Dependabot pull requests skip all of this (below).

| Changed path | Reviews |
|---|---|
| `manifest.json`, `src/background.js`, `src/content/**` | arch, feature, privacy, test |
| `src/**/*.css`, `src/**/*.html`, `src/lib/render.js`, `src/lib/report-css.js`, `src/lib/badge.js`, `store-assets/**`, `icons/**` | design, feature, test |
| other `src/**` | feature, test |
| `scripts/check-*`, `docs/privacy.md`, `docs/PROMISES.md` | privacy, test |
| `package.json`, `package-lock.json`, `.nvmrc`, `deps-policy.json` | dependency, test |
| `e2e/**`, `test/**` | test |
| `.github/**`, other `scripts/**` | arch, test |
| every pull request without `cve-fix` | docs |
| pull request labelled **`cve-fix`** | cve, plus dependency and test where the rows above ask for them; nothing else |

The table describes `RULES` in `scripts/check-review.mjs`; change both together.

**Human approval.** Branch protection also requires one approving review. Two separate rules apply: the
most recent reviewable push must be approved by someone with write access other than the person who pushed it, and a push that changes the diff dismisses
earlier approvals. The agent opens pull requests as `doraemius`; the maintainer
(`jimmypresto`) approves, then merges. The footer is the agent's evidence; the approval is a person's decision.

**Automated dependency updates.** A pull request opened by `dependabot[bot]` that changes **only**
`package.json`, `package-lock.json` or workflow files directly in `.github/workflows/` (`.yml`, `.yaml`) passes the sign-off check without a footer (it still needs the human approval): a bot cannot fill
it in, and the required CI jobs (`verify`, which includes `npm run audit`, and `e2e`) are its review. If it touches anything else,
a footer is required, with the rows its files and label ask for. Other bots or people get no exception.

## Checklists
[ARCH](ARCH.md) · [FEATURE](FEATURE.md) · [DESIGN](DESIGN.md) · [TEST](TEST.md) · [PRIVACY](PRIVACY.md) ·
[DEPENDENCY](DEPENDENCY.md) · [CVE](CVE.md) · [DOCS](DOCS.md)

## The footer
Paste at the end of the description (the pull request template already has it). One row per review.

```markdown
<!-- agentic-review -->
| Review | Status | Evidence |
|---|---|---|
| feature | done | FEATURE.md 1-6 checked; badge colours match the scorecard |
| test | done | unit 82/82; e2e 43/43 (results.json @ abc123); planted control red |
| design | omitted | no visible change: internal rename only |
| docs | incomplete | ARCHITECTURE.md diagram not updated yet |
```

| Status | Meaning | Signs off? |
|---|---|---|
| `done` | every checklist item checked; **evidence** names what was run or read | yes, if evidence is given |
| `omitted` | not applicable; **evidence** gives the reason | yes, except test, privacy, cve (never omittable) |
| `incomplete` | started, not finished | no |
| `failing` | a check failed; evidence says which | no |

Agents: run each checklist yourself, write the real numbers, and never mark `done` for something you
did not run. An honest `incomplete` or `failing` is better than a wrong `done`; the sign-off stays red
until the problem is solved, and a human decides how.

## Required checks (branch protection, set once by the maintainer)
`verify`, `e2e`, `Agentic review sign-off`, plus one human approval. With these required, no pull request can
merge into `main` while one of these checks is red or without a person's approval, admins included. The branch must
also be up to date with `main`. `npm run ablate` is not one of the checks. Setup: `scripts/setup-branch-protection.sh`.

**Before you push:** `npm run review -- <your-description.md>` runs the same footer check on your machine, without
the `cve-fix` and Dependabot exceptions.
