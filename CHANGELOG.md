# Changelog

## 0.6.2 — 2026-12-07
- End-to-end harness on the real extension (`npm run e2e`), CI on every pull request.
- Strict lint, TypeScript check of the JavaScript, unit coverage gate.
- Fixes: async panel listener (E1), pop-up replacing the report (E2), Ollama-style streaming without a
  visible content type (E3), AI info choosing the wrong send control (E4). See docs/EVIDENCE.md.

## 0.6.1
- AI info for on-device AI; one-line action buttons.

## 0.6.0
- Detect AI hidden by common obfuscation; classify the kind of AI with seen / likely / possible.

Earlier versions: see `git log`.
