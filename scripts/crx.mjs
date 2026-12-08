#!/usr/bin/env node
// Verified CRX uploads (Chrome Web Store, Package tab): every update must be a CRX signed with our private key.
// The key lives OUTSIDE the repository, in one of two places:
//   macOS Keychain (recommended on a Mac): every use asks for Touch ID or the login password.
//   a file: $DORAEMIUS_CRX_KEY or ~/.config/doraemius/cws-signing-key.pem (mode 600). A file wins when both exist.
// Usage: npm run crx-key                 create the key file once (refuses to overwrite), print the public key
//        npm run crx-key -- --keychain   create it in the Keychain instead (never written to disk)
import { existsSync, mkdirSync, readFileSync, writeFileSync, chmodSync, mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync } from 'node:crypto';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, relative, resolve, isAbsolute } from 'node:path';

export const KEY_PATH = process.env.DORAEMIUS_CRX_KEY || join(homedir(), '.config', 'doraemius', 'cws-signing-key.pem');

export const KEYCHAIN_SERVICE = 'doraemius-cws-signing-key';
const KEYCHAIN_ACCOUNT = 'doraemius';

/** The `security -i` command that stores the key (base64 PKCS#8 DER). `-T ""` trusts no app, so every read,
 *  even by the `security` tool that created it, asks the user (Touch ID or password). Sent on stdin, never argv. */
export function keychainAddCommand(b64) {
  if (!/^[A-Za-z0-9+/=]+$/.test(b64)) throw new Error('key must be base64');
  return `add-generic-password -a ${KEYCHAIN_ACCOUNT} -s ${KEYCHAIN_SERVICE} -l "Doraemius CWS signing key" -T "" -w "${b64}"\n`;
}

/** True when the Keychain holds the key. Reads attributes only, so it does not ask for Touch ID. */
export function keychainHasKey() {
  if (process.platform !== 'darwin') return false;
  try { execFileSync('security', ['find-generic-password', '-a', KEYCHAIN_ACCOUNT, '-s', KEYCHAIN_SERVICE], { stdio: 'ignore' }); return true; } catch { return false; }
}

/** Where the signing key is, without reading it: 'file', 'keychain' or null. */
export function keySource() {
  return existsSync(KEY_PATH) ? 'file' : keychainHasKey() ? 'keychain' : null;
}

/** Run fn(pathToPemKey). For the Keychain, macOS asks for Touch ID; the key sits in a private temp file
 *  (folder 700, file 600) only while fn runs, and is deleted afterwards, also on failure. */
export async function withSigningKey(fn) {
  if (keySource() === 'file') return fn(KEY_PATH);
  const b64 = execFileSync('security', ['find-generic-password', '-a', KEYCHAIN_ACCOUNT, '-s', KEYCHAIN_SERVICE, '-w'], { encoding: 'utf8' }).trim();
  const dir = mkdtempSync(join(tmpdir(), 'dor-key-'));
  chmodSync(dir, 0o700);
  const path = join(dir, 'key.pem');
  try {
    const pem = createPrivateKey({ key: Buffer.from(b64, 'base64'), format: 'der', type: 'pkcs8' }).export({ type: 'pkcs8', format: 'pem' });
    writeFileSync(path, pem, { mode: 0o600 });
    return await fn(path);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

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
  if (process.argv.includes('--keychain')) {
    if (process.platform !== 'darwin') { console.error('--keychain needs macOS'); process.exit(1); }
    if (keySource()) { console.error(`a signing key already exists (${keySource()}); not creating another`); process.exit(1); }
    const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const b64 = privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64');
    execFileSync('security', ['-i'], { input: keychainAddCommand(b64), stdio: ['pipe', 'ignore', 'inherit'] });
    if (!keychainHasKey()) { console.error('Keychain did not store the key'); process.exit(1); }
    const der = publicKey.export({ type: 'spki', format: 'der' });
    console.log(`stored in the login Keychain as "${KEYCHAIN_SERVICE}"; every use asks for Touch ID or your password.`);
    console.log('BACK IT UP: losing it means a CWS support ticket that can take up to a week (see docs/RELEASE.md).');
    console.log(`fingerprint (sha256 of public key): ${createHash('sha256').update(der).digest('hex')}`);
    console.log('\nPublic key for the dashboard (Package → Verified CRX uploads → Opt in):\n');
    console.log(publicKey.export({ type: 'spki', format: 'pem' }));
    process.exit(0);
  }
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
