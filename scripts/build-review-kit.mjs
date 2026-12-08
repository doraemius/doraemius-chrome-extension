#!/usr/bin/env node
// Builds dist/review-kit/: the store ZIP (after a smoke test of the PACKED build), listing images, the
// store-kit text with version filled in, and SHA256SUMS. Stops if the kit text disagrees with manifest.json.
// With a signing key (scripts/crx.mjs) it also adds doraemius-<version>.crx, signed and checked against the key.
// Usage: npm run kit   (REQUIRE_CRX=1 fails when the key is missing)
import { readFileSync, writeFileSync, mkdirSync, rmSync, copyFileSync, mkdtempSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash, createPublicKey } from 'node:crypto';
import { join, basename, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { KEY_PATH, keyPathProblem, crxSignedBy, publicKeyDer, keySource, withSigningKey } from './crx.mjs';

/** Sign the unpacked build into a CRX with Chrome, then check it carries our key. Returns the CRX path. */
// Chrome is loaded only when signing: importing it at the top made the unit tests need Chrome (CI verify has none).
async function signCrx(unz, version, keyPath) {
  const { CFT } = await import('../e2e/cdp.mjs');
  const dir = mkdtempSync(join(tmpdir(), 'dor-crx-'));
  const src = join(dir, `doraemius-${version}`);
  execFileSync('cp', ['-R', unz, src]);
  execFileSync(CFT, [`--pack-extension=${src}`, `--pack-extension-key=${keyPath}`, `--user-data-dir=${join(dir, 'profile')}`,
    '--no-first-run', '--no-default-browser-check'], { stdio: 'pipe', timeout: 60000 });
  const crx = `${src}.crx`;
  if (!crxSignedBy(readFileSync(crx), publicKeyDer(keyPath))) throw new Error(`${crx} is not a CRX3 signed by the signing key`);
  // The public key (PEM, SubjectPublicKeyInfo) for Package → Verified CRX uploads → Opt in. Public; safe to share.
  writeFileSync(join(dir, PUBLIC_KEY_FILE), createPublicKey({ key: publicKeyDer(keyPath), format: 'der', type: 'spki' }).export({ type: 'spki', format: 'pem' }));
  return crx;
}
const PUBLIC_KEY_FILE = 'doraemius-signing-public-key.pem';

/** @param {any} m manifest  @param {string} root repo root  @returns {string[]} */
export function kitProblems(m, root) {
  const listing = readFileSync(join(root, 'store-kit', 'LISTING.md'), 'utf8');
  const privacy = readFileSync(join(root, 'store-kit', 'PRIVACY-TAB.md'), 'utf8');
  const errs = [];
  if (!listing.includes('`' + m.name + '`')) errs.push(`store-kit/LISTING.md: name does not match manifest ("${m.name}")`);
  if (!listing.includes('`' + m.description + '`')) errs.push('store-kit/LISTING.md: summary does not match manifest description');
  const declared = [...privacy.matchAll(/^\| `([A-Za-z]+)` \|/gm)].map(x => x[1]);
  for (const p of m.permissions || []) if (!declared.includes(p)) errs.push(`store-kit/PRIVACY-TAB.md: no justification for permission ${p}`);
  for (const p of declared) if (!(m.permissions || []).includes(p)) errs.push(`store-kit/PRIVACY-TAB.md: justifies ${p}, which is not in the manifest`);
  for (const o of m.optional_host_permissions || []) if (!privacy.includes('`' + o + '`')) errs.push(`store-kit/PRIVACY-TAB.md: no justification for host permission ${o}`);
  for (const p of m.optional_permissions || []) if (!privacy.includes('`' + p + '`')) errs.push(`store-kit/PRIVACY-TAB.md: no justification for optional permission ${p}`);
  return errs;
}

/** Load the unzipped package in Chrome for Testing: service worker starts, panel page renders, no errors. */
async function smokeTest(dir) {
  const { launch, session } = await import('../e2e/cdp.mjs');
  const cdp = await launch({ extDir: dir });
  try {
    let sw;
    for (let i = 0; i < 40 && !sw; i++) { await new Promise(r => setTimeout(r, 250)); sw = (await cdp.send('Target.getTargets')).targetInfos.find(t => t.type === 'service_worker' && t.url.startsWith('chrome-extension://') && t.url.endsWith('/src/background.js')); }
    if (!sw) throw new Error('packed build: service worker did not start');
    const id = new URL(sw.url).host;
    const { targetId } = await cdp.send('Target.createTarget', { url: `chrome-extension://${id}/src/sidepanel.html` });
    const s = await session(cdp, targetId);
    let ok = '';
    for (let i = 0; i < 25 && !ok; i++) {
      await new Promise(r => setTimeout(r, 200));
      ok = await s.evaluate(`document.getElementById('btn-page') ? document.getElementById('ver')?.textContent || '' : ''`).catch(() => '');
    }
    if (!ok) throw new Error(`packed build: side panel did not render: ${(await s.evaluate('document.body ? document.body.innerText.slice(0, 200) : "no body"').catch(e => e.message))}`);
    const m = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
    if (!String(ok).includes(m.version)) throw new Error(`packed build: panel shows "${ok}", expected version ${m.version}`);
    return `service worker up, panel renders "${ok}"`;
  } finally { await cdp.close(); }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const m = JSON.parse(readFileSync('manifest.json', 'utf8'));
  const errs = kitProblems(m, '.');
  if (errs.length) { console.error(errs.join('\n')); process.exit(1); }
  execFileSync('node', ['scripts/package.mjs'], { stdio: 'inherit' });
  const zip = `dist/doraemius-${m.version}.zip`;
  const unz = mkdtempSync(join(tmpdir(), 'dor-kit-'));
  execFileSync('unzip', ['-q', zip, '-d', unz]);
  console.log('smoke test of the packed build:', await smokeTest(unz));
  const out = 'dist/review-kit';
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const keyProblem = keyPathProblem(KEY_PATH, '.');
  if (keyProblem) { console.error(keyProblem); process.exit(1); }
  let crx = null;
  const source = keySource();
  if (source) {
    if (source === 'keychain') console.log('signing: macOS will ask for Touch ID to use the key in the Keychain');
    crx = await withSigningKey(keyPath => signCrx(unz, m.version, keyPath));
    console.log(`signed CRX (verified CRX uploads): ${basename(crx)}, key from ${source === 'file' ? KEY_PATH : 'the Keychain'}`);
  } else if (process.env.REQUIRE_CRX) {
    console.error(`REQUIRE_CRX: no signing key in the Keychain or at ${KEY_PATH} (npm run crx-key)`); process.exit(1);
  } else {
    console.log(`not signed: no key in the Keychain or at ${KEY_PATH} (ZIP only; npm run crx-key to create one)`);
  }
  const files = [zip, ...(crx ? [crx, join(dirname(crx), PUBLIC_KEY_FILE)] : []), 'icons/icon-128.png', ...readdirSync('store-assets/screenshots').map(f => `store-assets/screenshots/${f}`),
    'store-assets/promo/promo-small.png', 'store-assets/promo/promo-marquee.png'];
  for (const f of files) copyFileSync(f, join(out, basename(f)));
  for (const f of readdirSync('store-kit')) writeFileSync(join(out, f), readFileSync(join('store-kit', f), 'utf8').replaceAll('<version>', m.version));
  const sums = readdirSync(out).sort().map(f => `${createHash('sha256').update(readFileSync(join(out, f))).digest('hex')}  ${f}`).join('\n') + '\n';
  writeFileSync(join(out, 'SHA256SUMS'), sums);
  console.log(`review kit: ${out}/ (${readdirSync(out).length} files)`);
}
