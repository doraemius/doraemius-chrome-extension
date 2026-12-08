#!/usr/bin/env node
// Fails if the manifest asks for more than the v1 permission budget, or if any dependency appears.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';

const ALLOWED = new Set(['activeTab', 'scripting', 'storage', 'sidePanel']);
const ALLOWED_OPTIONAL = new Set([]); // 'tabs' removed in 0.8.0 (store single-purpose rule)

export function checkManifest(m, pkg) {
  const errs = [];
  for (const p of m.permissions || []) if (!ALLOWED.has(p)) errs.push(`permission not in v1 budget: ${p}`);
  for (const p of m.optional_permissions || []) if (!ALLOWED_OPTIONAL.has(p)) errs.push(`optional permission not in budget: ${p}`);
  if (m.host_permissions?.length) errs.push(`host_permissions not allowed in v1: ${m.host_permissions.join(', ')}`);
  // Optional host access is requested one site at a time from the panel button (no install-time warning).
  for (const o of m.optional_host_permissions || []) if (!['https://*/*', 'http://*/*'].includes(o)) errs.push(`optional host permission not in v1 budget: ${o}`);
  if (m.content_scripts?.length) errs.push('static content_scripts not allowed (use activeTab + scripting)');
  const csp = m.content_security_policy?.extension_pages || '';
  if (!/connect-src 'none'/.test(csp)) errs.push("CSP must contain connect-src 'none'");
  if (/https?:/.test(csp)) errs.push('CSP must not allow remote origins');
  for (const k of ['dependencies', 'optionalDependencies', 'peerDependencies']) {
    if (pkg[k] && Object.keys(pkg[k]).length) errs.push(`package.json ${k} must be empty (zero-dependency policy)`);
  }
  if (pkg.license !== 'Apache-2.0') errs.push('package.json license must be Apache-2.0');
  return errs;
}

/** Exact-case existence (macOS is case-insensitive; the store and Linux are not). */
function existsExact(root, rel) {
  const full = join(root, rel);
  return existsSync(full) && readdirSync(dirname(full)).includes(basename(full));
}

/**
 * Chrome Web Store packaging rules (docs/STORE.md): referenced files exist, 128 px icon, length limits.
 * @param {any} m manifest  @param {string} root folder that will be zipped
 * @returns {string[]} problems
 */
export function checkStore(m, root) {
  const errs = [];
  if (!m.icons?.['128']) errs.push('a 128 px icon is required (manifest icons["128"])');
  if ((m.name || '').length > 75) errs.push(`name is ${m.name.length} characters; the limit is 75`);
  if ((m.description || '').length > 132) errs.push(`description is ${m.description.length} characters; the limit is 132`);
  const refs = [...Object.values(m.icons || {}), ...Object.values(m.action?.default_icon || {}),
    m.background?.service_worker, m.side_panel?.default_path].filter(Boolean);
  for (const r of refs) if (!existsExact(root, r)) errs.push(`${r}: missing (or wrong letter case)`);
  return errs;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const m = JSON.parse(readFileSync('manifest.json', 'utf8'));
  const errs = [...checkManifest(m, JSON.parse(readFileSync('package.json', 'utf8'))), ...checkStore(m, '.')];
  if (errs.length) { console.error('manifest check FAILED:\n' + errs.join('\n')); process.exit(1); }
  console.log('manifest check passed');
}
