#!/usr/bin/env node
// End-to-end check of the REAL extension in Chrome for Testing, driven over the DevTools protocol.
// Opens the real side panel, clicks its real buttons (CDP input events count as user clicks), and reads
// back downloads, clipboard and panel text. All sites are local fixtures (see fixtures.mjs).
//
// Two builds:
//   test build  = this repo + host access to all sites, so pages can be read without the toolbar
//                 click (automation cannot click the toolbar icon). Exercises every feature.
//   prod build  = the manifest as shipped: checks that without the toolbar click the panel explains
//                 what to do instead of failing.
// Usage: node e2e/run.mjs [--headful]
import { cpSync, mkdtempSync, readFileSync, writeFileSync, readdirSync, existsSync, statSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, session, CFT } from './cdp.mjs';
import { shot } from './shots.mjs';
import { startFixtures, MAIN_PORT } from './fixtures.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const HEADFUL = process.argv.includes('--headful');
const results = [];
const check = (feature, ok, evidence = '') => { results.push({ feature, ok: !!ok, evidence: String(evidence).slice(0, 300) }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${feature}${evidence ? '  — ' + String(evidence).slice(0, 160) : ''}`); };
// Per-step telemetry: always evaluated (some steps have effects), printed only with E2E_DEBUG=1.
const debug = (...a) => { if (process.env.E2E_DEBUG) console.log('   debug:', ...a); };
// SHOTS=1: also save 1280x800 screenshots of key scenarios to store-assets/screenshots/.
const snap = async (env, page, name, caption, open, pageZoom) => {
  if (!process.env.SHOTS || !page) return;
  // The suite clicks with real mouse events; park the pointer so no button shows a hover state.
  await env.panel.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 0, y: 0 });
  // Show the section the screenshot is about right under the scorecard; collapse the rest.
  await env.panel.evaluate(`(() => { window.scrollTo(0, 0); document.getElementById('status').textContent = ''; document.activeElement?.blur();
    for (const d of document.querySelectorAll('details.sec')) d.open = d.id === 'sec-${open}';
    const s = document.getElementById('sec-${open}'); if (s) s.parentNode.insertBefore(s, document.querySelector('details.sec')); })()`);
  await shot(env, page, name, caption, join(ROOT, 'store-assets', 'screenshots'), pageZoom);
};
const sleep = ms => new Promise(r => setTimeout(r, ms));

function build(kind) {
  const dir = mkdtempSync(join(tmpdir(), `dor-${kind}-`));
  cpSync(join(ROOT, 'manifest.json'), join(dir, 'manifest.json'));
  cpSync(join(ROOT, 'src'), join(dir, 'src'), { recursive: true });
  for (const f of ['icons', 'assets']) if (existsSync(join(ROOT, f))) cpSync(join(ROOT, f), join(dir, f), { recursive: true });
  // Planted-defect control: PLANT=async-listener rebuilds the 'second panel answers with nothing' bug.
  if (process.env.PLANT === 'async-listener') {
    const f = join(dir, 'src', 'sidepanel.js');
    writeFileSync(f, readFileSync(f, 'utf8').replace('chrome.runtime.onMessage.addListener(msg => { onPanelMessage(msg); });', 'chrome.runtime.onMessage.addListener(async msg => { await onPanelMessage(msg); });'));
  }
  if (kind === 'test') {
    const m = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
    m.host_permissions = ['<all_urls>'];
    writeFileSync(join(dir, 'manifest.json'), JSON.stringify(m, null, 2));
  }
  return dir;
}

async function start(kind) {
  const extDir = build(kind);
  const downloads = mkdtempSync(join(tmpdir(), 'dor-dl-'));
  const cdp = await launch({ extDir, headless: !HEADFUL, args: [`--proxy-server=http://127.0.0.1:${MAIN_PORT}`, "--unsafely-treat-insecure-origin-as-secure=http://www.dailynews-demo.com"] });
  await sleep(1500);
  let sw;
  for (let i = 0; i < 20 && !sw; i++) { sw = (await cdp.send('Target.getTargets')).targetInfos.find(t => t.type === 'service_worker' && t.url.endsWith('/src/background.js')); if (!sw) await sleep(300); }
  const id = new URL(sw.url).host;
  const swS = await session(cdp, sw.targetId);
  await cdp.send('Browser.setDownloadBehavior', { behavior: 'allowAndName', downloadPath: downloads, eventsEnabled: true });
  await cdp.send('Browser.grantPermissions', { origin: `chrome-extension://${id}`, permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] }).catch(() => {});
  for (const perm of ['localNetworkAccess', 'localNetwork', 'loopbackNetwork']) {
    const r = await cdp.send('Browser.grantPermissions', { origin: 'http://www.dailynews-demo.com', permissions: [perm] }).then(() => 'granted').catch(e => e.message);
    debug(`grant ${perm}: ${r}`);
  }

  // Open the real side panel: a click in an extension page is a user gesture for sidePanel.open.
  const { targetId: helperId } = await cdp.send('Target.createTarget', { url: `chrome-extension://${id}/src/sidepanel.html?helper` });
  await sleep(800);
  const helper = await session(cdp, helperId);
  await helper.evaluate(`(() => { const b = document.createElement('button'); b.style='position:fixed;left:0;top:0;width:300px;height:200px;z-index:99999';
    b.onclick = () => chrome.windows.getCurrent().then(w => chrome.sidePanel.open({ windowId: w.id })); document.body.append(b); })()`);
  await clickAt(helper, 50, 50);
  let panelT;
  for (let i = 0; i < 20 && !panelT; i++) { await sleep(250); panelT = (await cdp.send('Target.getTargets')).targetInfos.find(t => t.url === `chrome-extension://${id}/src/sidepanel.html`); }
  const panel = await session(cdp, panelT.targetId);
  const windowId = await swS.evaluate(`chrome.tabs.get(${JSON.stringify(0)}).catch(()=>null) && chrome.windows.getLastFocused().then(w => w.id)`);
  return { kind, cdp, id, sw: swS, panel, helperId, downloads, windowId };
}

async function clickAt(s, x, y) {
  for (const type of ['mousePressed', 'mouseReleased']) await s.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
}
async function click(s, selector) {
  // Like a user: expand the collapsed section that holds the control first.
  const r = await s.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return null; for (let d = el.closest('details'); d; d = d.parentElement && d.parentElement.closest('details')) d.open = true; el.scrollIntoView({ block: 'center' }); const b = el.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; })()`);
  if (!r) throw new Error('not found: ' + selector);
  if (!r.x && !r.y) throw new Error('not visible: ' + selector);
  await sleep(100);
  await clickAt(s, r.x, r.y);
}
async function waitFor(s, expr, ms = 8000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { try { const v = await s.evaluate(expr); if (v) return v; } catch {} await sleep(200); }
  return null;
}
async function openTab(env, path) {
  const url = `http://www.dailynews-demo.com${path}`;
  const tab = await env.sw.evaluate(`chrome.tabs.create({ url: ${JSON.stringify(url)}, windowId: ${env.windowId}, active: true }).then(t => t.id)`);
  await waitFor(env.sw, `chrome.tabs.get(${tab}).then(t => t.status === 'complete')`, 10000);
  const t = (await env.cdp.send('Target.getTargets')).targetInfos.find(x => x.type === 'page' && x.url === url);
  const pageS = t ? await session(env.cdp, t.targetId) : null;
  return { tab, url, page: pageS };
}
const panelText = env => env.panel.evaluate('document.body.innerText');
async function analyze(env) {
  await env.panel.evaluate(`document.getElementById('out').innerHTML = ''`);
  await click(env.panel, '#btn-page');
  const t = await waitFor(env.panel, `document.querySelector('#out .score') ? document.body.innerText : null`, 10000);
  if (!t) debug('status:', await env.panel.evaluate(`document.getElementById('status').innerText`), ' active=', await env.panel.evaluate(`chrome.tabs.query({active:true,currentWindow:true}).then(t => t.map(x => x.id + ' ' + x.url))`));
  return t;
}
async function newDownload(env, before, ms = 6000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const now = readdirSync(env.downloads).filter(f => !f.endsWith('.crdownload') && !before.includes(f));
    if (now.length) { // wait until the file has content and its size is stable
      const f = join(env.downloads, now[0]);
      let last = -1;
      while (Date.now() < end) { const n = statSync(f).size; if (n > 0 && n === last) return f; last = n; await sleep(150); }
      return f;
    }
    await sleep(200);
  }
  return null;
}
async function exportJson(env) {
  const before = readdirSync(env.downloads);
  await click(env.panel, '[data-act="export-json"]');
  const f = await newDownload(env, before);
  if (!f) return null;
  for (let i = 0; i < 30; i++) { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { await sleep(200); } } // file may still be writing
  return null;
}

let ENV;
async function testBuild() {
  const env = ENV = await start('test');
  check('side panel opens (real panel, real window)', !!env.panel, env.id);

  // 1. Article: report, tables, trackers, IP redaction, downloads, clipboard.
  const art = await openTab(env, '/article.html');
  const text = await analyze(env);
  check('Analyze produces a report with scorecard', text && /Trackers/.test(text), text && text.slice(0, 120).replace(/\n/g, ' | '));
  const rep = await exportJson(env);
  check('Save JSON downloads a file from the side panel', !!rep, rep ? rep.title : 'no file in download folder');
  if (rep) {
    const tr = rep.data.privacy.trackers.map(t => t.name);
    check('known trackers found (Google Analytics, Meta)', tr.some(n => /Google Analytics/.test(n)) && tr.some(n => /Meta|Facebook/.test(n)), tr.join(', '));
    await snap(env, art.page, '1-trackers', 'Which companies track you on this page', 'privacy');
    check('table extracted (4 data rows)', rep.data.tables.length === 1 && rep.data.tables[0].rows.length === 5, JSON.stringify(rep.data.tables[0]?.rows?.[1]));
    check('IP inside CDN host name redacted in saved report', !JSON.stringify(rep).includes('203-0-113-55') && JSON.stringify(rep).includes('[ip]'), (JSON.stringify(rep).match(/.{20}\[ip\].{20}/) || [''])[0]);
    check('keywords and key sentences present', rep.data.keywords.length > 0 && rep.data.summary.length > 0, rep.data.keywords.slice(0, 5).map(k => k.term || k).join(', '));
  }
  let before = readdirSync(env.downloads);
  await click(env.panel, '[data-act="export-html"]');
  const html = await newDownload(env, before);
  const htmlText = html ? readFileSync(html, 'utf8') : '';
  check('Save HTML downloads a self-contained report', html && /default-src 'none'/.test(htmlText) && !/<script/i.test(htmlText), html ? `${htmlText.length} bytes` : 'no file');
  before = readdirSync(env.downloads);
  await click(env.panel, '#sec-tables summary').catch(() => {});
  await click(env.panel, '[data-act="csv"]').catch(e => check('CSV button present', false, e.message));
  const csv = await newDownload(env, before);
  const csvText = csv ? readFileSync(csv, 'utf8') : '';
  check('Tables → CSV downloads, formula neutralized', csv && csvText.includes('Alpha') && csvText.includes("'=SUM"), csvText.slice(0, 80).replace(/\n/g, ' | '));
  await env.panel.evaluate('navigator.clipboard.writeText("")').catch(() => {});
  await click(env.panel, '[data-act="copy-md"]');
  await sleep(500);
  const md = await env.panel.evaluate('navigator.clipboard.readText()').catch(e => 'ERR ' + e.message);
  check('Copy MD puts Markdown on the clipboard', /# Solar program approved/.test(md) && /\| County/.test(md), md.slice(0, 80).replace(/\n/g, ' | '));
  const badge = await env.sw.evaluate(`chrome.action.getBadgeText({ tabId: ${art.tab} })`);
  const bg = await env.sw.evaluate(`chrome.action.getBadgeBackgroundColor({ tabId: ${art.tab} }).then(c => c.join(','))`);
  const fg = await env.sw.evaluate(`chrome.action.getBadgeTextColor({ tabId: ${art.tab} }).then(c => c.join(','))`);
  check('badge on a yellow report: grey badge, number in yellow', /^\d+$/.test(badge) && bg === '95,99,104,255' && fg === '253,214,99,255', `${JSON.stringify(badge)} bg=${bg} fg=${fg}`);

  // Switching tabs: a tab without a report clears the panel and says why; switching back restores its report.
  const clean = await openTab(env, '/clean.html');
  const stale = await waitFor(env.panel, `/switched tabs/.test(document.getElementById('status').innerText) && !document.querySelector('#out .score') ? document.getElementById('status').innerText : null`, 5000);
  check('switching to a tab with no report: old report cleared, panel says a new report is needed', stale, stale || await env.panel.evaluate(`document.getElementById('status').innerText`));
  await env.sw.evaluate(`chrome.tabs.update(${art.tab}, { active: true }).then(() => 1)`);
  const back = await waitFor(env.panel, `document.querySelector('#out .score') ? document.body.innerText : null`, 5000);
  check('switching back to an analyzed tab shows that tab\'s report again', back && /Solar program approved/.test(back), back ? 'report restored' : 'panel empty');
  await env.sw.evaluate(`chrome.tabs.update(${clean.tab}, { active: true }).then(() => 1)`);
  await waitFor(env.panel, `!document.querySelector('#out .score')`, 5000);
  await analyze(env);
  const g = await env.sw.evaluate(`Promise.all([chrome.action.getBadgeText({ tabId: ${clean.tab} }), chrome.action.getBadgeBackgroundColor({ tabId: ${clean.tab} })]).then(([t, c]) => t + ' ' + c.join(','))`);
  check('badge on an all-green report: green check', g === '✓ 30,142,62,255', g);
  await env.sw.evaluate(`chrome.tabs.remove(${clean.tab}).then(() => 1)`);
  await env.sw.evaluate(`chrome.tabs.update(${art.tab}, { active: true }).then(() => 1)`);
  await waitFor(env.panel, `document.querySelector('#out .score')`, 5000);

  // 2. Remote AI: direct provider call + disguised streaming proxy, caught by Watch live.
  const rem = await openTab(env, '/ai-remote.html');
  await analyze(env);
  await click(env.panel, '[data-act="watch"]');
  await sleep(600);
  debug('after watch click status:', await env.panel.evaluate(`document.getElementById('status').innerText`), '| button:', await env.panel.evaluate(`document.querySelector('[data-act="watch"]')?.innerText`));
  await rem.page.evaluate(`document.getElementById('go').click()`);
  const remDone = await waitFor(rem.page, `document.title.includes('done')`, 10000);
  debug('remote page finished:', !!remDone, await rem.page.evaluate(`location.href + ' ' + document.title`));
  debug('sse:', await rem.page.evaluate(`fetch('/api/sync-state',{method:'POST'}).then(r => r.text()).then(t => t.length).catch(e => 'ERR ' + e.message)`));
  await sleep(4000);
  debug('watching status:', await env.panel.evaluate(`document.getElementById('status').innerText`), '| perf entries in page:', await rem.page.evaluate(`performance.getEntriesByType('resource').map(e => e.initiatorType + ' ' + e.name.slice(-30)).join(', ')`));
  const remRep = await exportJson(env);
  debug('remote ai:', JSON.stringify(remRep?.data.network.ai), ' requests=', remRep?.data.network.counts.requests, ' panel status=', await env.panel.evaluate(`document.getElementById('status').innerText`));
  const kinds = (remRep?.data.network.aiKinds || []).map(k => `${k.kind} (${k.confidence})`);
  check('Watch live: direct AI provider call (Mistral) detected', remRep?.data.network.ai.some(a => a.kind === 'direct AI API call' && /Mistral/.test(a.name)), kinds.join('; '));
  check('streamed reply through site proxy detected (/api/sync-state, event-stream)', remRep?.data.network.ai.some(a => a.kind === 'streamed reply'), remRep?.data.network.ai.filter(a => a.kind === 'streamed reply').map(a => a.evidence[0]).join(', '));
  await snap(env, rem.page, '5-watch-live', 'Watch live: a help chat sends your question straight to an AI provider', 'network');
  await click(env.panel, '[data-act="watch"]').catch(() => {});

  // 3. Local / in-browser AI after Analyze: Ollama, WebSocket, worker, wasm (ggml), cache, big downloads.
  const loc = await openTab(env, '/ai-local.html');
  await analyze(env);
  await click(env.panel, '[data-act="watch"]');
  await loc.page.evaluate(`document.getElementById('go').click()`);
  for (const [name, js] of [['ndjson', `fetch('http://localhost:11434/api/chat',{method:'POST',body:'{}'}).then(r => r.headers.get('content-type') + ' ' + r.status)`], ['wasm', `fetch('/runtime.wasm').then(r => r.arrayBuffer()).then(b => WebAssembly.instantiate(b)).then(() => 'ok')`], ['cache', `caches.open('webllm/model').then(c => c.put('http://huggingface.co/org/m/resolve/main/params_shard_0.bin', new Response('x'))).then(() => 'ok')`], ['pack', `fetch('/assets/pack0.bin').then(r => r.arrayBuffer()).then(b => b.byteLength)`]])
    debug('step:', name, '=', await loc.page.evaluate(js + `.catch(e => 'ERR ' + e.message)`));
  debug('local fetch:', await loc.page.evaluate(`fetch('http://localhost:11434/api/tags').then(r => r.status).catch(e => 'ERR ' + e.message)`));
  const locDone = await waitFor(loc.page, `document.title.includes('done')`, 20000);
  debug('local page finished:', !!locDone, await loc.page.evaluate('document.title'));
  await sleep(4000);
  const locRep = await exportJson(env);
  const ai = locRep?.data.network.ai || [];
  const has = (k, re) => ai.some(a => a.kind === k && re.test(a.name + ' ' + a.evidence.join(' ')));
  check('local engine: Ollama on localhost:11434 named', has('local AI engine', /Ollama/), ai.filter(a => a.kind === 'local AI engine').map(a => a.name + ':' + a.evidence[0]).join('; '));
  debug('page entries:', await loc.page.evaluate(`performance.getEntriesByType('resource').filter(e => /api\\/chat/.test(e.name)).map(e => e.name + ' ct=' + e.contentType + ' size=' + e.decodedBodySize + ' recv=' + Math.round(e.responseEnd - e.responseStart)).join(' ; ')`));
  debug('watch log:', await loc.page.evaluate(`JSON.stringify((window.__doraemiusNet || 'n/a'))`).catch(() => 'isolated-world only'));
  debug('local ai:', JSON.stringify(ai.map(a => [a.kind, a.name, a.evidence[0]])));
  check('limit holds: Chrome hides the NDJSON content type, so no NDJSON label appears', !has('streamed reply', /NDJSON/), '');
  check('Ollama-style NDJSON on the site\'s own domain (custom-name proxy) detected', has('local AI engine', /another name/) && has('streamed reply', /api\/chat/), ai.filter(a => /another name|NDJSON/.test(a.name)).map(a => a.name + ':' + a.evidence[0]).join('; '));
  check('WebSocket to your computer counted', has('local AI engine', /WebSocket/), '');
  check('worker creation counted', has('hidden-AI clue', /worker/), '');
  check('WebAssembly runtime classified as llama.cpp by export names', has('in-browser AI model', /llama\.cpp/), ai.filter(a => /WebAssembly/.test(a.name)).map(a => a.name).join('; '));
  check('large unlabelled downloads (120 MB) flagged', has('hidden-AI clue', /large data downloads/), ai.filter(a => /large data/.test(a.name)).map(a => a.name).join(''));
  check('verdict: AI engine on your computer + model in browser', (locRep?.data.network.aiKinds || []).some(k => k.kind === 'AI engine on your computer') && (locRep?.data.network.aiKinds || []).some(k => k.kind === 'AI model running in your browser'), (locRep?.data.network.aiKinds || []).map(k => `${k.kind} (${k.confidence})`).join('; '));
  const live = await env.panel.evaluate(`({ btn: !!document.querySelector('[data-act="ai-info"]'), title: document.querySelector('#sec-network > summary').innerText, hosts: document.getElementById('status').innerText })`);
  check('Watch live updates the action buttons (AI info) and the Network title as findings arrive', live.btn && /AI service|hosts?\b/.test(live.title) && !/\b1 hosts\b/.test(live.title), JSON.stringify(live));
  await snap(env, loc.page, '2-hidden-ai', 'AI running in your browser and on your computer, found and classified', 'network');
  check('signal: medium "AI engine on your computer", no high local-network alert', locRep?.data.signals.findings.some(f => f.severity === 'medium' && /AI engine/.test(f.title)) && !locRep?.data.signals.findings.some(f => f.severity === 'high'), locRep?.data.signals.findings.map(f => `${f.severity}:${f.title}`).join('; '));
  await click(env.panel, '[data-act="watch"]').catch(() => {});
  // cache detection on a fresh analysis (model files were cached by the click above)
  await analyze(env);
  const locRep2 = await exportJson(env);
  check('model files found inside browser cache on re-analysis', (locRep2?.data.network.ai || []).some(a => /cache/.test(a.name)), (locRep2?.data.network.ai || []).filter(a => /cache/.test(a.name)).map(a => a.name + ':' + a.evidence[0]).join('; '));
  const txt = await panelText(env);
  check('AI info button offered for on-device AI', /AI info/.test(txt), '');
  await click(env.panel, '[data-act="ai-info"]');
  const asked = await waitFor(loc.page, 'window.__asked', 4000);
  if (!asked) debug('buttons:', await loc.page.evaluate(`(() => { const box = document.getElementById('chat'); const br = box.getBoundingClientRect(); return [...document.querySelectorAll('button')].map(b => { const r = b.getBoundingClientRect(); const l = ((b.getAttribute('aria-label') || '') + ' ' + (b.title || '') + ' ' + (b.innerText || '')).trim(); return l + ' rects=' + b.getClientRects().length + ' match=' + /\\b(send|submit)\\b/i.test(l) + ' d=' + Math.round(Math.hypot(r.left - br.right, r.top - br.bottom)) + ' dis=' + b.disabled; }).join(' ; '); })()`));
  if (!asked) debug('ai-info status:', await env.panel.evaluate(`document.getElementById('status').innerText`), '| chat value =', await loc.page.evaluate(`document.getElementById('chat').value.slice(0, 40)`));
  check('AI info types the questions into the page chat and presses Send (not a look-alike button)', asked && /Trainer/.test(asked) && /Censorship/.test(asked) && !(await loc.page.evaluate('window.__wrong || false')), asked ? asked.slice(0, 60) : 'nothing sent');
  await snap(env, loc.page, '4-ai-info', 'AI info: ask the on-device AI about its trainer, instructions and limits', 'network', 1); // the answer needs the room

  // 4. Watch AI from page load (opt-in, registers document_start probe, reloads).
  const onl = await openTab(env, '/ai-onload.html');
  await analyze(env);
  const r0 = await exportJson(env);
  check('control: model loaded before Analyze is NOT seen without opt-in', !(r0?.data.network.ai || []).some(a => /llama\.cpp/.test(a.name)), '');
  await click(env.panel, '#btn-watch-load');
  await sleep(1500);
  await waitFor(env.sw, `chrome.tabs.get(${onl.tab}).then(t => t.status === 'complete')`, 10000);
  await sleep(1500);
  const reg = await env.sw.evaluate('chrome.scripting.getRegisteredContentScripts().then(x => x.map(s => s.id))');
  check('Watch AI from page load registers a per-site script', reg.length === 1, reg.join(','));
  debug('probe present in page after reload:', await onl.page.evaluate(`JSON.stringify(window[Symbol.for('doraemius.aiProbe')] && { inst: window[Symbol.for('doraemius.aiProbe')].installed, wasm: window[Symbol.for('doraemius.aiProbe')].wasm })`).catch(e => 'ERR ' + e.message), await onl.page.evaluate('document.title').catch(e => 'ERR ' + e.message));
  await analyze(env);
  const r1 = await exportJson(env);
  debug('r1:', r1 ? JSON.stringify({ url: r1.url || r1.data?.url, ai: r1.data.network.ai }) : 'no export', '| status:', await env.panel.evaluate(`document.getElementById('status').innerText`));
  check('Watch AI from page load: runtime loaded at page start is now seen', (r1?.data.network.ai || []).some(a => /llama\.cpp/.test(a.name)), (r1?.data.network.ai || []).map(a => a.name).join('; '));
  await click(env.panel, '#btn-watch-load');
  await sleep(1500);
  const reg2 = await env.sw.evaluate('chrome.scripting.getRegisteredContentScripts().then(x => x.length)');
  check('pressing it again turns it off', reg2 === 0, `registered=${reg2}`);

  // 5. Shady page: signals + new tab opened from the page while watching.
  const sh = await openTab(env, '/shady.html');
  await analyze(env);
  await click(env.panel, '[data-act="watch"]');
  await sh.page.evaluate(`document.getElementById('pop').click()`);
  await sleep(4500);
  const shRep = await exportJson(env);
  const rb = await env.sw.evaluate(`Promise.all([chrome.action.getBadgeText({ tabId: ${sh.tab} }), chrome.action.getBadgeBackgroundColor({ tabId: ${sh.tab} }), chrome.action.getBadgeTextColor({ tabId: ${sh.tab} })]).then(([t, b, f]) => t + ' bg=' + b.join(',') + ' fg=' + f.join(','))`);
  check('badge on a red report: grey badge, number in red', /^(\d+|99\+|!) bg=95,99,104,255 fg=242,139,130,255$/.test(rb), rb);
  debug('shady report url:', shRep && (shRep.url || shRep.data?.url), '| status =', await env.panel.evaluate(`document.getElementById('status').innerText`), '| tabs =', await env.sw.evaluate(`chrome.tabs.query({}).then(t => t.map(x => x.id + (x.active ? '*' : '') + ' ' + (x.url || '?').slice(-20) + ' opener=' + x.openerTabId).join(' ; '))`));
  if (!shRep) debug('shady panel::', (await panelText(env)).slice(0, 300).replace(/\n/g, ' | '));
  const f = (shRep?.data.signals.findings || []).map(x => `${x.severity}:${x.title}`);
  check('signal: title names a different domain', f.some(x => /different domain|names/i.test(x)), f.join('; '));
  check('signal: password form sends to another site / over http', f.some(x => /password/i.test(x)), '');
  check('signal: ad-redirect link', f.some(x => /redirect/i.test(x)), '');
  const shTxt = await panelText(env);
  check('Watch live: new tab opened from the page counted', /new tab/i.test(shTxt), (shTxt.match(/.{0,40}new tab.{0,40}/i) || [''])[0]);
  const counts = await env.panel.evaluate(`(() => { const h = document.querySelector('#sec-signals summary').innerText; const m = h.match(/(\\d+) high · (\\d+) medium/); return { header: m ? [+m[1], +m[2]] : null, cards: [document.querySelectorAll('.signals .sig-high').length, document.querySelectorAll('.signals .sig-medium').length] }; })()`);
  check('signals section title counts match the findings after Watch live adds one', JSON.stringify(counts.header) === JSON.stringify(counts.cards), JSON.stringify(counts));
  await snap(env, sh.page, '3-scam-signals', 'Warning signs on a scam-style page: clone title, password form, ad redirects', 'signals');
  await click(env.panel, '[data-act="watch"]').catch(() => {});
  await env.sw.evaluate(`chrome.tabs.query({ url: '*://*/other.html' }).then(ts => chrome.tabs.remove(ts.map(t => t.id)))`);

  // 6. Single-page app: address change keeps/refreshes the report instead of clearing it.
  const spa = await openTab(env, '/spa.html');
  await analyze(env);
  await spa.page.evaluate(`document.getElementById('nav').click()`);
  const spaOk = await waitFor(env.panel, `document.querySelector('#out .score') && /spa\\/page2/.test(document.body.innerText)`, 8000);
  check('SPA address change: report refreshed for the new address', !!spaOk, (await panelText(env)).slice(0, 160).replace(/\n/g, ' | '));
  // Race (seen on CI): a re-read after an address change must not replace a view the user opened meanwhile.
  await spa.page.evaluate(`history.pushState({}, '', '/spa/page3')`);
  await click(env.panel, '#btn-recent');
  // Wait for the event, not a clock: the background read of /spa/page3 lands in session storage.
  for (let i = 0; i < 40; i++) {
    const s = await env.sw.evaluate(`chrome.storage.session.get(null).then(o => Object.values(o).some(v => v && String(v.url || '').endsWith('/spa/page3')))`);
    if (s) break; await sleep(250);
  }
  await sleep(300); // one message hop for the panel to (wrongly) redraw
  const stillHistory = await env.panel.evaluate(`document.querySelectorAll('.recent li').length`);
  check('History stays open when a background re-read finishes after the click', stillHistory > 0, `${stillHistory} history rows visible; panel: ${(await panelText(env)).slice(60, 140).replace(/\n/g, ' | ')}`);

  // 7. Tabs feature removed in 0.8.0: no button in the panel.
  check('no Tabs button (feature removed for the store single-purpose rule)', !(await env.panel.evaluate(`!!document.getElementById('btn-tabs')`)), '');

  // 8. History keeps reports.
  await click(env.panel, '#btn-recent');
  const hist = await waitFor(env.panel, `document.querySelectorAll('.recent li').length`, 4000);
  if (!hist) debug('history panel:', (await panelText(env)).slice(0, 300).replace(/\n/g, ' | '));
  check('History lists saved reports', hist > 3, `${hist} saved`);
  await env.cdp.close();
}

async function prodBuild() {
  const env = await start('prod');
  await openTab(env, '/article.html');
  await click(env.panel, '#btn-page');
  await waitFor(env.panel, `/D icon|Could not|No active/.test(document.getElementById('status').innerText)`, 8000);
  const msg = await env.panel.evaluate(`document.getElementById('status').innerText`);
  check('shipped build without toolbar click: panel explains to click the D icon (no crash)', /D icon|Alt\+Shift\+D/.test(msg || ''), msg);
  await env.cdp.close();
}

const stop = await startFixtures();
try {
  await testBuild();
  await prodBuild();
} catch (e) {
  check('harness ran to completion', false, e.stack);
} finally {
  if (ENV) await ENV.cdp.close().catch(() => {});
  stop();
  const pass = results.filter(r => r.ok).length;
  // Provenance: which code, which browser, when. Committed so a reviewer can see what was last verified.
  let commit = 'unknown';
  try { commit = (await import('node:child_process')).execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: ROOT }).toString().trim(); } catch {}
  const version = JSON.parse(readFileSync(join(ROOT, 'manifest.json'), 'utf8')).version;
  const chrome = (CFT.match(/chrome\/([^/]+)\//) || [])[1] || CFT;
  const record = JSON.stringify({ when: new Date().toISOString(), extension: version, commit, chrome, pass, total: results.length, results }, null, 2) + '\n';
  // Every run: e2e/out/results.json (not committed). E2E_RECORD=1 (releases): also the committed e2e/results.json.
  mkdirSync(join(ROOT, 'e2e', 'out'), { recursive: true });
  writeFileSync(join(ROOT, 'e2e', 'out', 'results.json'), record);
  if (process.env.E2E_RECORD) writeFileSync(join(ROOT, 'e2e', 'results.json'), record);
  console.log(`\n${pass}/${results.length} passed`);
  process.exit(pass === results.length ? 0 : 1);
}
