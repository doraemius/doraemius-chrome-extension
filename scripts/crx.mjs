#!/usr/bin/env node
// Verified CRX uploads (Chrome Web Store, Package tab): every update must be a CRX signed with our private key.
// The key lives OUTSIDE the repository; its path is $DORAEMIUS_CRX_KEY or ~/.config/doraemius/cws-signing-key.pem.
// Usage: npm run crx-key   create the key once (refuses to overwrite) and print the public key for the dashboard
import { existsSync, mkdirSync, readFileSync, writeFileSync, chmodSync } from 'node:fs';
import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync } from 'node:crypto';
import { homedir } from 'node:os';
import { dirname, join, relative, resolve, isAbsolute } from 'node:path';

export const KEY_PATH = process.env.DORAEMIUS_CRX_KEY || join(homedir(), '.config', 'doraemius', 'cws-signing-key.pem');

/** Why this key path is unsafe, or null. A key inside the repository could be committed. */
export function keyPathProblem(keyPath, repoRoot) {
  const rel = relative(resolve(repoRoot), resolve(keyPath));
  if (!rel.startsWith('..') && !isAbsolute(rel)) return `signing key ${keyPath} is inside the repository; keep it outside (see docs/RELEASE.md)`;
  return null;
}

/** True when buf is a CRX3 file whose signed header carries this public key (SubjectPublicKeyInfo DER). */
export function crxSignedBy(buf, keyDer) {
  if (buf.length < 12 || buf.toString('latin1', 0, 4) !== 'Cr24' || buf.readUInt32LE(4) !== 3) return false;
  const len = buf.readUInt32LE(8);
  if (12 + len > buf.length) return false;
  return buf.subarray(12, 12 + len).includes(keyDer);
}

/** Public key (DER) of the private key at path. */
export function publicKeyDer(path) {
  return createPublicKey(createPrivateKey(readFileSync(path))).export({ type: 'spki', format: 'der' });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const problem = keyPathProblem(KEY_PATH, '.');
  if (problem) { console.error(problem); process.exit(1); }
  if (existsSync(KEY_PATH)) {
    console.log(`key exists (not overwritten): ${KEY_PATH}`);
  } else {
    mkdirSync(dirname(KEY_PATH), { recursive: true, mode: 0o700 });
    const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    writeFileSync(KEY_PATH, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
    chmodSync(KEY_PATH, 0o600);
    console.log(`created ${KEY_PATH} (mode 600). BACK IT UP (e.g. password manager): losing it means a CWS support`);
    console.log('ticket that can take up to a week before you can publish again.');
  }
  const der = publicKeyDer(KEY_PATH);
  console.log(`fingerprint (sha256 of public key): ${createHash('sha256').update(der).digest('hex')}`);
  console.log('\nPublic key for the dashboard (Package → Verified CRX uploads → Opt in):\n');
  console.log(createPublicKey(createPrivateKey(readFileSync(KEY_PATH))).export({ type: 'spki', format: 'pem' }));
}
