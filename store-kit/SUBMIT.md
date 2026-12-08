# Submitting (publisher account owner)

Before: `npm run kit` passes, and you have the files in `dist/review-kit/`.

## Once per account 👤
- [ ] 2-Step Verification on the Google account that publishes.
- [ ] Developer registration (one-time fee; amount shown in the dashboard).
- [ ] Publisher name **Doraemius**, contact email that receives mail.
- [ ] Trader / non-trader declaration (free, no payments → usually non-trader; your call).
- [ ] Optional: verify the publisher website for the "Official URL" line.

## Each upload
1. Dashboard → **Add new item** (first time) or the item → **Package → Upload new package**:
   `dist/review-kit/doraemius-<version>.zip`, or `doraemius-<version>.crx` once the item is opted in to
   Verified CRX uploads (paste `doraemius-signing-public-key.pem` from the kit; then only the signed CRX is accepted; see docs/RELEASE.md, "Signing key").
2. **Store listing** tab: paste from [LISTING.md](LISTING.md); upload the icon, 4 screenshots, small promo tile
   (and marquee tile if you want to be eligible for it).
3. **Privacy** tab: paste from [PRIVACY-TAB.md](PRIVACY-TAB.md). Every permission in the manifest needs a
   justification; the kit's copy is checked against the manifest.
4. **Distribution**: Public; all regions; free.
5. **Access → Test instructions**: paste [REVIEWER-NOTES.md](REVIEWER-NOTES.md) into *Additional instructions*;
   leave username and password empty (no login).
6. **Submit for review**. Leave "publish automatically after review" on or off as you prefer.

## After
- Review usually takes days, sometimes weeks; longer for a new developer, a new item and the broad optional
  host permission. A rejection email names the policy; fix and resubmit, or appeal once from the dashboard.
- When approved: add the store link to README.md ("Install from the Chrome Web Store") and the GitHub Release.
