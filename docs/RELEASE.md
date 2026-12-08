# Releasing

1. In a pull request: bump `version` in **both** `manifest.json` and `package.json`, add
   `docs/releases/vX.Y.Z.md`, add its row to the README *Releases* table. `npm run check` fails if any is missing.
2. `E2E_RECORD=1 npm run e2e` and commit `e2e/results.json` (the verified-features record for this version).
3. If the UI changed: `npm run shots` (new screenshots) and look at them; `npm run icons` if the SVG changed.
4. Merge (all required checks green, review signed off).
5. `npm run kit` and keep `dist/review-kit/` for the upload (store-kit/SUBMIT.md).
6. Tag: `git tag vX.Y.Z && git push origin vX.Y.Z`. `release.yml` re-runs every check and e2e, builds
   `dist/doraemius-X.Y.Z.zip`, and publishes a GitHub Release with the notes.
7. 👤 Publisher: download the ZIP from the release, unzip it, *Load unpacked*, click the icon on one page
   (the packed-build smoke test), then upload it in the Chrome Web Store dashboard. Update the listing and
   privacy fields if permissions or behaviour changed (docs/STORE.md).
8. After approval: note the store version in the release on GitHub.
