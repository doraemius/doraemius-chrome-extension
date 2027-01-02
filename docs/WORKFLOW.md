# Workflow: who does what, from idea to store

This project is built by a person (the **maintainer**) working with a coding **agent**. The agent writes code,
tests and docs; the maintainer decides. This page is the whole path a change takes. Each step links to the
page with the details.

## Roles
| Who | GitHub account | Does | Never does |
|---|---|---|---|
| Agent | `doraemius` | branches, tests, code, docs, opens pull requests, fills the review footer | merges, approves, changes repository settings without being asked, publishes to the store |
| Maintainer | `jimmypresto` | asks for work, approves and merges pull requests, owns the store account and the signing key | — |
| Dependabot | `dependabot[bot]` | opens version-bump pull requests | merges; its pull requests need no footer only if they stay within the [exact list](review/README.md#which-reviews-a-change-needs) |
| CI (GitHub Actions) | — | on every pull request and push to `main`: the `verify` job (`npm run verify`, `audit`, `runtime`), then `e2e` if it passed; on pull requests also the sign-off | sign releases (the key is not on GitHub) |

## A change, step by step
1. **Ask.** The maintainer describes the goal in chat or in an issue.
2. **Branch.** The agent branches from the latest `main`.
3. **Red.** The agent writes a test that fails because of the bug or missing feature, and runs it to see it fail
   ([TESTING.md](TESTING.md)).
4. **Green.** The smallest change that makes it pass. Then `npm run verify`; `npm run e2e` for anything the
   browser runs.
5. **Ablate** (for a new rule or guard). Add the rule to `scripts/ablate.mjs` and check that switching it off
   makes a test fail ([ABLATION.md](ABLATION.md)).
6. **Record.** Bugs found, limits met and approaches dropped go to [EVIDENCE.md](EVIDENCE.md); decisions
   between options go to [ADJUDICATION.md](ADJUDICATION.md); where facts and lists came from goes to
   [PROVENANCE.md](PROVENANCE.md).
7. **Pull request.** The agent pushes and opens it, with the **review footer** filled in from the checklists it
   actually ran ([review/README.md](review/README.md)).
8. **Checks.** `verify`, `e2e` and *Agentic review sign-off* must pass. They are required: nobody can merge
   into `main` while one is red, admins included, and the branch must be up to date with `main`.
9. **Approve.** The maintainer reads the pull request and approves it. The most recent reviewable push must be approved by
   someone other than the person who pushed it, and a push that changes the diff cancels earlier approvals.
10. **Merge.** The maintainer merges.

## A release
1. A pull request bumps the version, adds `docs/releases/vX.Y.Z.md` and records the end-to-end results
   ([RELEASE.md](RELEASE.md)).
2. After merge, from the release's merge commit ([RELEASE.md](RELEASE.md), step 4): `npm run kit` builds the upload kit and loads the packed build in Chrome to check it starts.
3. Tag `vX.Y.Z`: GitHub runs the version check, `verify`, `audit` and `e2e`, then publishes a GitHub Release.
4. The maintainer uploads to the Chrome Web Store ([store-kit/SUBMIT.md](../store-kit/SUBMIT.md)); once the item
   uses Verified CRX uploads, the upload is the signed `.crx` from the kit.

## Where the agent stops and asks
- Anything that changes repository or account settings, publishes, or sends something outside the repo.
- Signing in to sites, typing into a real site's chat, or reading cookies or browser storage: never.
- When two approaches have failed, or when the evidence does not settle a choice: the options go to the
  maintainer with a recommendation, and the decision is written to [ADJUDICATION.md](ADJUDICATION.md).
