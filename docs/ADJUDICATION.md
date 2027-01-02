# Adjudication: how disagreements are settled, and what was decided

Sometimes the evidence does not settle a question by itself: a detection is right on one site and wrong on
another, a store rule can be read two ways, a test fails once and then passes. This page says **who decides,
on what evidence**, and keeps the record so nobody re-argues a closed question.

## How a question is settled
1. **Write the question** as one sentence, with the options.
2. **Gather evidence** for each option: a test, a run on real pages, a quoted source (see
   [PROVENANCE.md](PROVENANCE.md)). Evidence beats opinion; a run beats a guess.
3. **Agent recommends**, with what each option costs and what it risks.
4. **Maintainer decides** when it touches scope, privacy, store policy, repository settings or anything
   outside the repo. The agent decides only reversible technical details, and says so.
5. **Record it below.** A later change that reverses a decision adds a new row; it does not edit the old one.

## Standing rules
- **False positive vs. false negative.** A detection that may be wrong is labelled `possible` or `likely`,
  never `seen`. When a rule would flag a whole general-purpose site (Baidu, DuckDuckGo, Hugging Face), it is
  narrowed to the AI page instead. A missed AI site is fixed by a list entry or a general rule with a
  control that stays quiet.
- **A flaky test is a bug until shown otherwise.** One failure is investigated with telemetry
  (`E2E_DEBUG=1`), not re-run until green. Example: the History check (E16) was a real race.
- **Store rules read two ways:** take the reading that discloses more or asks for less permission.
- **A check that finds nothing is checked itself** (baseline and planted control) before being believed.

## Decisions
| Date | Question | Decision | Evidence | Decided by |
|---|---|---|---|---|
| 2026-12-08 | Keep the Tabs feature? | Removed in 0.8.0 with the `tabs` permission | Store single-purpose rule; Tabs served a different purpose | maintainer |
| 2026-12-08 | Dependabot PRs fail the review sign-off (a bot cannot write the footer) | Exception for `dependabot[bot]`, version files only; still needs human approval | PRs #2–#4 red; ablation `dependabot-scope` guards the limit | maintainer (agent proposed) |
| 2026-12-08 | Require a human approval to merge? | Yes: 1 approval, not by the last pusher, stale approvals dismissed, admins included | Without it the merge rule trusted the agent's own footer | maintainer |
| 2026-12-08 | DeepSeek shown as not AI | Match all of `deepseek.com`; add 73 AI sites from two maintainer lists | Unit test with 37 + 49 hosts; HTTP check of each address | agent (list from maintainer) |
| 2026-12-08 | Detect AI chats not on any list? | General rule: page calls itself AI **and** shows a chat box | 12 AI sites loaded (no typing); controls: The Verge AI section, Wikipedia LLM, zendesk.com quiet | agent; reported to maintainer |
| 2026-12-08 | Cloudflare AI Gateway, Vercel AI pages | Not flagged | They live under a path on a general domain without a chat page to match | agent; reported |
| 2026-12-08 | Privacy tab: "collect" for data handled only on the device? | Disclose Website content, Web history, User activity; policy says the same | Google's User Data FAQ #3: local handling must be disclosed; docs give no checkbox mapping | maintainer (agent proposed) |
| 2026-12-08 | Verified CRX uploads | Deferred at first submission, then set up: key outside the repo, signing in `npm run kit` | Lost key = support ticket up to a week (Chrome docs) | maintainer |
| 2026-12-08 | History check failed once on CI | Real race, not flake: fixed with panel view state | New e2e check red 3/3 before, green 3/3 after | agent |
| 2027-01-02 | `CVE label` fails at start: GitHub blocks `pull_request_target` on public repositories by default. Allow it with an Actions policy, or change the trigger? | Change to `pull_request` with `pull-requests: write`; no settings change. Cost: anyone with push access can edit the workflow in their own pull request | EVIDENCE E20; GitHub advises against the trigger unless necessary (PROVENANCE) | agent proposed; maintainer merged #18 |
| 2027-01-02 | Daily watch cannot reach npm or the Node schedule, and nothing else needs a patch: open a `cve` issue? | No: red run without an issue. Only a check that says "patch needed" (exit code 3) opens one | `npm audit` exits 1 for an advisory and for an outage, reproduced with a dead registry (EVIDENCE E22) | agent proposed; maintainer merged #19 |
