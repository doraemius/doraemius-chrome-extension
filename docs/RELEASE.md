# Releasing

1. In a pull request: bump `version` in **both** `manifest.json` and `package.json`, add
   `docs/releases/vX.Y.Z.md`, add its row to the README *Releases* table. `npm run check` fails if any is missing.
2. `E2E_RECORD=1 npm run e2e` and commit `e2e/results.json` (the verified-features record for this version).
3. If the UI changed: `npm run shots` (new screenshots) and look at them; `npm run icons` if the SVG changed.
4. Merge (all required checks green, review signed off).
5. `npm run kit` and keep `dist/review-kit/` for the upload (store-kit/SUBMIT.md). With the signing key present
   (below) the kit also holds `doraemius-X.Y.Z.crx`; `REQUIRE_CRX=1 npm run kit` fails if the key is missing.
6. Tag: `git tag vX.Y.Z && git push origin vX.Y.Z`. `release.yml` re-runs every check and e2e, builds
   `dist/doraemius-X.Y.Z.zip`, and publishes a GitHub Release with the notes.
7. 👤 Publisher: download the ZIP from the release, unzip it, *Load unpacked*, click the icon on one page
   (the packed-build smoke test), then upload it in the Chrome Web Store dashboard. Update the listing and
   privacy fields if permissions or behaviour changed (docs/STORE.md).
8. After approval: note the store version in the release on GitHub.

## Signing key (Verified CRX uploads)
Once the store item is opted in to *Verified CRX uploads*, every update **must** be the signed `.crx`; a ZIP is
not enough ([Chrome docs](https://developer.chrome.com/docs/webstore/update)).

- **Create once:** `npm run crx-key`. Writes `~/.config/doraemius/cws-signing-key.pem` (mode 600; another path
  with `DORAEMIUS_CRX_KEY`), never overwrites, refuses paths inside the repository, and prints the public key
  and its fingerprint.
- **Back it up** (password manager or similar), never in the repo or the Google account. A lost key means a
  Chrome Web Store support request; Google says replacement can take up to a week, with no publishing meanwhile.
- **Opt in:** dashboard → item → **Package → Verified CRX uploads → Opt in**, paste the public key.
  Do it when no review is pending.
- **Each release:** `REQUIRE_CRX=1 npm run kit`. Chrome (for Testing) signs the packed build; the script checks
  the CRX header carries *our* public key before copying it into the kit. Upload the `.crx`.
- CI never signs: the key is not on GitHub. The GitHub Release keeps the unsigned ZIP.
