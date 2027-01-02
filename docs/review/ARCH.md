# Architecture review

For: manifest, service worker, content scripts, workflows, tooling.
- [ ] Fits docs/ARCHITECTURE.md (worker reads pages; panel asks the worker; lib stays pure). If not, the
      doc is updated in this pull request.
- [ ] Page-injected functions are self-contained (no imports, no outer variables, no `chrome.*`).
- [ ] Message listeners are not `async`; every `exec` function is in `FUNCS` and allowed to run in its world.
- [ ] No new permission; any optional permission is requested inside a user gesture.
- [ ] State: what lives in `storage.session` / `storage.local`, and when it is cleared, is still correct.
- [ ] Workflows: least `permissions:`; no untrusted input interpolated into `run:`; no
      `pull_request_target` (blocked by GitHub's default policy on public repositories); no hidden failures
      (`scripts/check-workflows.mjs` finds the common forms, not all); each `permissions:` entry is needed by a named call.
- [ ] Failure path: what the user sees when the page cannot be read, the permission is refused, or the tab closes.
