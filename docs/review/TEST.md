# Test review (never omittable)

- [ ] A test failed before the change and passes after (name it in the evidence).
- [ ] `npm run verify` green: lint, types, guards, dependency policy, coverage gate.
- [ ] `npm run e2e` green for anything browser-facing; give the pass count (CI uploads `e2e/out/results.json`).
      Do not commit `e2e/results.json`, except in a release pull request, which must (docs/RELEASE.md, step 2).
- [ ] New check has a planted control that turns it red (see docs/TESTING.md); a new rule or guard has an
      ablation entry and `npm run ablate` says all caught (docs/ABLATION.md).
- [ ] No test was weakened, skipped or deleted to get green; if one changed, the reason is in the evidence.
- [ ] Manual-only items (toolbar click, permission prompts, built-in AI) listed as done or not done.
