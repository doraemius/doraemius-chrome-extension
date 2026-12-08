# Review process (agents and humans)

Every pull request goes through the reviews its changes require, and records the result in a **review
footer** in the pull request description. The **Agentic review sign-off** check
(`.github/workflows/review.yml` → `scripts/check-review.mjs`) reads the footer and is GitHub's sign-off:
green means every required review is complete, with evidence.

## Which reviews a change needs
| Changed path | Reviews |
|---|---|
| `manifest.json`, `src/background.js`, `src/content/**` | arch, feature, privacy, test |
| `src/**/*.css`, `*.html`, `src/lib/render.js`, `report-css.js`, `badge.js`, `store-assets/**` | design, feature, test |
| other `src/**` | feature, test |
| `scripts/check-*`, `docs/privacy.md`, `docs/PROMISES.md` | privacy, test |
| `package.json`, `package-lock.json`, `.nvmrc`, `deps-policy.json` | dependency, test |
| `e2e/**`, `test/**` | test |
| `.github/**`, other `scripts/**` | arch, test |
| every pull request | docs |
| pull request labelled **`cve-fix`** | **only** cve, dependency (if packages changed), test |

The table is the code in `scripts/check-review.mjs` (`RULES`); change both together.

**Human approval.** Branch protection also requires one approving review from someone other than the last
pusher, and a new push dismisses it. The agent opens pull requests as `doraemius`; the maintainer
(`jimmypresto`) approves, then merges. The footer is the agent's evidence; the approval is a person's decision.

**Automated dependency updates.** A pull request opened by `dependabot[bot]` that changes **only**
`package.json`, `package-lock.json` or `.github/workflows/*.yml` passes the sign-off check without a footer (it still needs the human approval): a bot cannot fill
it in, and the required checks (`verify` with `npm audit`, `e2e`) are its review. If it touches anything else,
the normal footer is required. Other bots or people get no exception.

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
and a human decides.

## Required checks (branch protection, set once by the maintainer)
`verify`, `e2e`, `Agentic review sign-off`, plus one human approval. With these required, no pull request can
merge with a failing test, a failing guard, an unsigned review, or without a person's approval, admins
included. Setup: `scripts/setup-branch-protection.sh`.

**Before you push:** `npm run review -- <your-description.md>` runs the same sign-off on your machine.
