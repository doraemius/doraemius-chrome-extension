# Chrome Web Store review kit

Everything needed to submit or update the extension. Build it with:

```sh
npm run kit        # → dist/review-kit/ (ZIP, images, filled-in text, checksums) after a packed-build smoke test
```

| File | Use it for |
|---|---|
| [SUBMIT.md](SUBMIT.md) | step-by-step through the developer dashboard, in order |
| [LISTING.md](LISTING.md) | *Store listing* tab: text to paste, category, images |
| [PRIVACY-TAB.md](PRIVACY-TAB.md) | *Privacy* tab: purpose, permission justifications, remote code, data use |
| [REVIEWER-NOTES.md](REVIEWER-NOTES.md) | how a reviewer can see every feature in a few minutes |

Rules behind each answer, with sources: [docs/STORE.md](../docs/STORE.md).
Text that depends on the version (name, description, permissions) is checked against `manifest.json` by
`npm run kit`; if they disagree the build stops.
