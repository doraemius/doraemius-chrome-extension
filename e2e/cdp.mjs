// Minimal Chrome DevTools Protocol client over Node's built-in WebSocket (no dependencies).
import { spawn } from 'node:child_process';
import net from 'node:net';
import { mkdtempSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Chrome for Testing binary: $CFT, else the newest one installed by `npm run e2e:install`
// (regular Chrome builds no longer honour --load-extension; Chrome for Testing does).
export const CFT = process.env.CFT || findCft();
function findCft() {
  const base = join(process.env.HOME || '', '.cache', 'puppeteer', 'chrome');
  const dirs = existsSync(base) ? readdirSync(base).sort().reverse() : [];
  for (const d of dirs) for (const rel of [
    'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
    'chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
    'chrome-linux64/chrome',
  ]) if (existsSync(join(base, d, rel))) return join(base, d, rel);
  throw new Error('Chrome for Testing not found: run `npm run e2e:install` or set CFT');
}

/** @param {{extDir?: string, args?: string[], headless?: boolean, port?: number}} opts */
export async function launch({ extDir, args = [], headless = true, port }) {
  // Pick a free port, so we never attach to a browser left over from an earlier run.
  if (!port) port = await new Promise(res => { const srv = net.createServer().listen(0, '127.0.0.1', () => { const p = /** @type {import('node:net').AddressInfo} */ (srv.address()).port; srv.close(() => res(p)); }); });
  const profile = mkdtempSync(join(tmpdir(), 'dor-e2e-'));
  const proc = spawn(CFT, [
    `--user-data-dir=${profile}`, `--remote-debugging-port=${port}`, '--no-first-run', '--no-default-browser-check',
    '--disable-features=DisableLoadExtensionCommandLineSwitch,HttpsUpgrades,HttpsFirstBalancedModeAutoEnable,HttpsFirstModeV2ForTypicallySecureUsers', ...(extDir ? [`--load-extension=${extDir}`, `--disable-extensions-except=${extDir}`] : []),
    ...(headless ? ['--headless=new'] : ['--window-position=-2400,0', '--window-size=1400,900']), ...args, 'about:blank',
    // Ubuntu 23.10+ (GitHub's ubuntu-latest) restricts the user namespaces Chrome's sandbox needs; CI only.
    ...(process.platform === 'linux' && process.env.CI ? ['--no-sandbox'] : []),
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  let stderr = '';
  proc.stderr?.on('data', d => { stderr = (stderr + d).slice(-4000); });
  let wsUrl;
  for (let i = 0; i < 100 && !wsUrl; i++) {
    await new Promise(r => setTimeout(r, 150));
    try { wsUrl = (await (await fetch(`http://127.0.0.1:${port}/json/version`)).json()).webSocketDebuggerUrl; } catch {}
  }
  if (!wsUrl) { proc.kill(); throw new Error(`Chrome did not start (exit ${proc.exitCode}). Last output:\n${stderr.slice(-1500)}`); }
  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0; const pending = new Map(); const listeners = [];
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); }
    else for (const l of listeners) l(m);
  };
  const send = (method, params = {}, sessionId) => new Promise((res, rej) => {
    const i = ++id;
    const timer = setTimeout(() => { pending.delete(i); rej(new Error(`timeout: ${method} ${String(params.expression || params.url || '').slice(0, 80)}`)); }, 20000);
    pending.set(i, { res: v => { clearTimeout(timer); res(v); }, rej: e => { clearTimeout(timer); rej(e); } });
    ws.send(JSON.stringify({ id: i, method, params, ...(sessionId ? { sessionId } : {}) }));
  });
  const on = fn => listeners.push(fn);
  const close = async () => {
    try { await send('Browser.close'); } catch {}
    try { ws.close(); } catch {}
    await new Promise(/** @param {(v?: unknown) => void} r */ r => { if (proc.exitCode !== null) return r(); proc.once('exit', r); setTimeout(() => { proc.kill('SIGKILL'); r(); }, 5000); });
  };
  return { send, on, close, profile, proc };
}

/** Attach to a target and return helpers bound to its session. */
export async function session(cdp, targetId) {
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  const s = (m, p) => cdp.send(m, p, sessionId);
  const evaluate = async (expression, awaitPromise = true) => {
    const r = await s('Runtime.evaluate', { expression, awaitPromise, returnByValue: true, userGesture: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  return { sessionId, send: s, evaluate };
}
