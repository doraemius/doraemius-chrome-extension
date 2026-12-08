# Dependency review

Policy: **as few dependencies as possible, none at runtime.** The extension ships with zero packages; the
repository has six development tools (`deps-policy.json`). `npm run deps` enforces the allowlist and the ban list.

## Before adding anything
1. **Can the platform do it?** Node built-ins (`node:test`, coverage, `fetch`, `WebSocket`, `fs`, `child_process`)
   and browser APIs come first. Examples already chosen: `node:test` over Jest/Mocha/Vitest, built-in coverage
   over c8/nyc, a 60-line DevTools client over Puppeteer/Playwright, `fetch` + `unzip` over
   `@puppeteer/browsers`.
2. **Can 50 lines of our own code do it?** Then write them, with tests.
3. Only then consider a package, and review it:

| Check | Pass when |
|---|---|
| Need | written reason why 1 and 2 fail |
| Scope | development only; never shipped in the extension |
| Track record | no compromised, hijacked or sabotaged release; no unpatched advisory (`npm audit`) |
| Maintenance | release in the last 12 months; more than one maintainer or an organisation |
| Weight | few transitive dependencies (`npm ls --all <pkg>`); no install scripts (CI installs with `--ignore-scripts`) |
| Provenance | `npm audit signatures` passes |

A package that fails *track record* goes in `banned` in `deps-policy.json` with the reason.
Current ban list entries for past incidents (event-stream, ua-parser-js, colors, faker, node-ipc) come from
widely reported npm supply-chain incidents; links to the advisories still to be added.

## Dependabot pull requests
Version bumps by Dependabot need no footer (docs/review/README.md); approve and merge them when `verify` and
`e2e` are green. A *new* package never arrives this way: it always comes through a person's pull request and this review.

## Evidence for the footer
`dependency | done | npm run deps + npm run audit pass; <pkg>: reason, maintainers, last release, transitive count`
