## What and why
<!-- One paragraph. Link the issue: Fixes #123 -->

## Test first (TDD)
- [ ] I wrote or changed a test that **failed before** this change (name it: `...`)
- [ ] It passes now; `npm run verify` is green locally
- [ ] Browser-facing change: `npm run e2e` passes, and `e2e/results.json` is updated
- [ ] New detection: added a planted positive **and** a negative control (see docs/TESTING.md)

## Promises (docs/PROMISES.md)
- [ ] No new network call, permission, remote code, or data leaving the device
- [ ] If a permission or stored data changed, docs/privacy.md is updated in this PR

## Docs
- [ ] README / docs/ARCHITECTURE.md / docs/TESTING.md updated if behaviour or structure changed
- [ ] CHANGELOG entry
