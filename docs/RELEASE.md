# Releasing

1. In a pull request: bump `version` in **both** `manifest.json` and `package.json`, add
   `docs/releases/vX.Y.Z.md`, add its row to the README *Releases* table. `npm run check` fails if any is missing.
2. `E2E_RECORD=1 npm run e2e` and commit `e2e/results.json` (the verified-features record for this version).
3. If the UI changed: `npm run shots` (new screenshots) and look at them; `npm run icons` if the SVG changed.
4. Merge: all required checks green, and the maintainer's approval ([rules](review/README.md#which-reviews-a-change-needs)).
   Then `git switch main && git pull --ff-only`. `git status` must say *up to date with origin/main* and *nothing to commit*, and
   `git log -1` must show the release pull request's merge commit: steps 5 and 6 use whatever is checked out. If `main` has moved on,
   `git switch --detach <merge commit>`.
5. `npm run kit` (`REQUIRE_CRX=1 npm run kit` once the item uses Verified CRX uploads; on the Mac, after checking that the key is there, see below) and keep `dist/review-kit/` for the upload (store-kit/SUBMIT.md). With the signing key present
   (below) the kit also holds `doraemius-X.Y.Z.crx`; `REQUIRE_CRX=1 npm run kit` fails if the key is missing.
6. Tag the same commit (no pull in between): `git tag vX.Y.Z && git push origin vX.Y.Z`. `release.yml` runs the version check, `verify`, `audit` and e2e, builds
   `dist/doraemius-X.Y.Z.zip`, and publishes a GitHub Release with the notes.
7. 👤 Publisher: download the ZIP from the release, unzip it, *Load unpacked*, click the icon on one page
   (the packed-build smoke test), and do the
   [manual checks](TESTING.md#not-covered-by-automation-manual-before-each-store-release). Then upload the ZIP in the Chrome Web Store dashboard, or the signed `.crx` from
   `dist/review-kit/` once the item uses Verified CRX uploads (below). Update the listing and
   privacy fields if permissions or behaviour changed (docs/STORE.md).
8. After approval: note the store version in the release on GitHub.

## Signing key (Verified CRX uploads)
Once the store item is opted in to *Verified CRX uploads*, every update **must** be the signed `.crx`; a ZIP is
not enough ([Chrome docs](https://developer.chrome.com/docs/webstore/update)).

- **Where to look:** the login Keychain of the maintainer's Mac. It was created there on 2026-12-08, and the last
  documented signing run used it the same day ([EVIDENCE](EVIDENCE.md)). It is not on GitHub or in this repository, and another machine cannot read that Keychain,
  so make signed kits on that Mac, or from a restored backup (below). **Check that it is there first**, in its terminal:
  `security find-generic-password -s doraemius-cws-signing-key` shows the entry without the key (never add `-w`, which
  prints it). In Keychain Access, search for `doraemius`: the item is named *Doraemius CWS signing key*.
- **Create once, on a Mac (recommended; done on 2026-12-08):** `npm run crx-key -- --keychain`. Stores the key in the login
  Keychain only (no key file is kept on disk), trusted by no app, so **every use asks for Touch ID** (or the login password).
  Answer **Allow**, never *Always Allow*: that would let the tool read it silently from then on. `npm run kit`
  asks once per run; the key sits in a private temp file (folder 700, file 600) only while Chrome signs, and is
  deleted afterwards.
- **Or as a file:** `npm run crx-key`. Writes `~/.config/doraemius/cws-signing-key.pem` (mode 600; another path
  with `DORAEMIUS_CRX_KEY`), never overwrites, refuses paths inside the repository, and prints the public key
  and its fingerprint.
- **Back it up** (password manager or similar; for the Keychain copy: Keychain Access → the item → *Show password*, Touch ID), never in the repo or the Google account. A lost key means a
  Chrome Web Store support request; Google says replacement can take up to a week, with no publishing meanwhile.
- **Encrypted backup of the Keychain key:** `sh scripts/backup-crx-key.sh <folder>` in a terminal (Touch ID, then a
  passphrase typed twice, then once more to verify). Writes `cws-signing-key.der.enc` (AES-256, PBKDF2 600k); the
  plaintext key never touches disk; refuses to overwrite; checks the fingerprint. Keep the passphrase in a password
  manager, never beside the file. From the repository folder, restore it into a new private folder
  (without `-out` the private key would appear on the screen):

  ```sh
  dir=$(mktemp -d ~/doraemius-key.XXXXXX) &&
  (umask 077; openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -in /path/to/cws-signing-key.der.enc | openssl pkey -inform DER -out "$dir/key.pem") &&
  openssl pkey -in "$dir/key.pem" -pubout -outform DER | shasum -a 256
  ```

  It must print the fingerprint in [PROVENANCE](PROVENANCE.md); anything else means the restore failed. Then sign with it:
  `DORAEMIUS_CRX_KEY="$dir/key.pem" REQUIRE_CRX=1 npm run kit`. The folder holds the unencrypted key: delete it when you no longer need it.
- **Opt in:** dashboard → item → **Package → Verified CRX uploads → Opt in**, paste the public key: the
  contents of `dist/review-kit/doraemius-signing-public-key.pem` (written by every signed `npm run kit`; public, a
  `BEGIN PUBLIC KEY` PEM, not a certificate).
  Do it when no review is pending.
- **Each release:** `REQUIRE_CRX=1 npm run kit`. A key file is used if present, else the Keychain. Chrome (for Testing) signs the packed build; the script checks
  the CRX header carries *our* public key before copying it into the kit. Upload the `.crx`.
- CI never signs: the key is not on GitHub. The GitHub Release keeps the unsigned ZIP.
