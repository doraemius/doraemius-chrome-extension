import { AI_INTERVIEW_PROMPT } from './lib/ai-interview.js';
import { buildPageReport, buildTabReport } from './lib/report.js';
import { renderReport, exportHtml, networkBlock, networkTitle, pageActions, signalsBlock, signalsTitle, scoreBlock } from './lib/render.js';
import { analyzeSignals, popupFinding } from './lib/signals.js';
import { analyzeNetwork, mergeRequests } from './lib/network.js';
import { analyzeTrackers } from './lib/trackers.js';
import { toCsv, tableToMarkdown, snapshotToMarkdown, escapeHtml } from './lib/format.js';
import { REPORT_CSS } from './lib/report-css.js';
import { badgeFor } from './lib/badge.js';
import { scorePage } from './lib/score.js';

const $ = id => document.getElementById(id);
const out = $('out');
const statusEl = $('status');
const RECENT_KEY = 'recentReports';
const RECENT_MAX = 25;

const style = document.createElement('style');
style.textContent = REPORT_CSS;
document.head.appendChild(style);

let current = null;      // current report object
let currentSnap = null;  // snapshot behind a page report
let currentTabId = null;
let watchTimer = null;
let watchSince = 0;
const WATCH_MS = 3000;
let popupsOpened = 0;

function setStatus(msg, isError = false) {
  statusEl.textContent = msg;
  statusEl.classList.toggle('error', isError);
}

function slug(s) {
  return (s || 'report').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 60) || 'report';
}

function download(filename, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

async function copy(text, what) {
  try {
    await navigator.clipboard.writeText(text);
    setStatus(`${what} copied to clipboard.`);
  } catch {
    setStatus(`Could not copy ${what.toLowerCase()} — click inside the panel and try again.`, true);
  }
}

async function saveRecent(report) {
  const list = /** @type {any[]} */ ((await chrome.storage.local.get(RECENT_KEY))[RECENT_KEY] || []);
  list.unshift(report);
  let trimmed = list.slice(0, RECENT_MAX);
  // Drop oldest entries if storage is full.
  while (trimmed.length) {
    try {
      await chrome.storage.local.set({ [RECENT_KEY]: trimmed });
      return;
    } catch {
      trimmed = trimmed.slice(0, -1);
    }
  }
}

async function workerExec(fn, tabId, args = []) {
  const res = await chrome.runtime.sendMessage({ type: 'exec', fn, tabId, args });
  if (!res || !res.ok) throw new Error(res ? res.error : 'no response from background');
  return res.result;
}

// Shown when the user switches to a tab that has no report: the previous report belongs to another tab.
const SWITCHED = 'You switched tabs, so the previous report was cleared (it was for another tab). To analyze this tab, click the D icon in the toolbar (or press Alt+Shift+D).';
const NEED_CLICK = 'To analyze this page, click the D icon in the toolbar (or press Alt+Shift+D). Chrome\'s own pages can\'t be analyzed.';

function explain(msg) {
  return /Cannot access|cannot be scripted|chrome:\/\/|edge:\/\/|Missing host permission|permission|No tab with id/i.test(msg)
    ? NEED_CLICK : 'Could not read this page: ' + msg;
}

function show(report) {
  current = report;
  out.innerHTML = renderReport(report, { interactive: true, watching: !!watchTimer });
}

function updateBadge(tabId, report) {
  const n = report.data.privacy.counts.known;
  const ai = report.data.network ? report.data.network.ai.filter(a => a.kind === 'direct AI API call').length : 0;
  const high = report.data.signals ? report.data.signals.counts.high : 0;
  const b = badgeFor(scorePage(report.data));
  chrome.action.setBadgeText({ tabId, text: b.text });
  chrome.action.setBadgeBackgroundColor({ tabId, color: b.bg });
  chrome.action.setBadgeTextColor({ tabId, color: b.fg });
  const bits = [n ? `${n} known tracker${n === 1 ? '' : 's'}` : 'no known trackers', ai ? `${ai} direct AI service call${ai === 1 ? '' : 's'}` : '',
    high ? `${high} high-risk signal${high === 1 ? '' : 's'}` : ''].filter(Boolean);
  chrome.action.setTitle({ tabId, title: `Doraemius — ${bits.join(', ')}` });
}

function stopWatch(msg) {
  if (watchTimer) clearInterval(watchTimer);
  watchTimer = null;
  const body = document.getElementById('network-body');
  if (body && current?.data?.network) body.innerHTML = networkBlock(current.data.network, { interactive: true, watching: false });
  if (msg) setStatus(msg);
}

async function watchTick() {
  if (!current || current.kind !== 'page' || !currentSnap || currentTabId == null) return stopWatch();
  try {
    const result = await workerExec('collect', currentTabId, [watchSince]);
    if (!result || result.url !== currentSnap.url) return stopWatch('Page changed — watching stopped. Run a new report.');
    watchSince += result.items.length;
    let probeChanged = false;
    try {
      const probe = await workerExec('probe', currentTabId);
      probeChanged = JSON.stringify(probe?.calls) !== JSON.stringify(currentSnap.aiProbe?.calls);
      if (probe) currentSnap.aiProbe = probe;
    } catch { /* ignore */ }
    if (!result.items.length && !probeChanged) return;
    currentSnap.requests = mergeRequests(currentSnap.requests || [], result.items);
    currentSnap.resources = [...new Set([...(currentSnap.resources || []), ...result.items.map(i => i.url)])];
    current.data.network = analyzeNetwork(currentSnap);
    current.data.privacy = analyzeTrackers(currentSnap);
    refreshSignals();
    const body = document.getElementById('network-body');
    if (body) body.innerHTML = networkBlock(current.data.network, { interactive: true, watching: true });
    refreshScore();
    updateBadge(currentTabId, current);
    setStatus(`Watching · ${current.data.network.counts.requests} requests to ${current.data.network.counts.hosts} hosts so far.`);
  } catch (err) {
    stopWatch('Watching stopped: ' + String(err && err.message || err));
  }
}

function refreshScore() {
  const el = document.getElementById('score-body');
  if (!el || current?.kind !== 'page') return;
  el.innerHTML = scoreBlock(current.data, { interactive: true });
  // Everything else derived from findings that Watch live can change.
  const actions = document.getElementById('page-actions');
  if (actions) actions.innerHTML = pageActions(current.data);
  const net = document.querySelector('#sec-network > summary');
  if (net) net.textContent = networkTitle(current.data.network);
}

function refreshSignals() {
  if (!current || current.kind !== 'page' || !currentSnap) return;
  const sig = analyzeSignals(currentSnap);
  if (popupsOpened) { sig.findings.unshift(popupFinding(popupsOpened)); sig.counts.medium++; }
  current.data.signals = sig;
  const body = document.getElementById('signals-body');
  if (body) body.innerHTML = signalsBlock(sig);
  const title = document.querySelector('#sec-signals > summary');
  if (title) title.textContent = signalsTitle(sig);
  refreshScore();
  updateBadge(currentTabId, current);
}

// Tabs the watched page opens by itself (pop-ups / pop-unders). openerTabId needs no extra permission.
chrome.tabs.onCreated.addListener(tab => {
  if (!watchTimer || currentTabId == null || tab.openerTabId !== currentTabId) return;
  popupsOpened++;
  refreshSignals();
  updateBadge(currentTabId, current);
  setStatus(`A new tab was opened from this page (${popupsOpened} so far).`);
});

function startWatch() {
  if (watchTimer) return;
  watchSince = 0;
  popupsOpened = 0;
  watchTimer = setInterval(watchTick, WATCH_MS);
  watchTick();
  const body = document.getElementById('network-body');
  if (body) body.innerHTML = networkBlock(current.data.network, { interactive: true, watching: true });
  setStatus('Watching new requests while this panel is open…');
}

// Chrome's icon-click access ends when the tab navigates. To let the panel button work after that,
// remember each tab's last site (in memory only) and, on click, ask for access to that one site.
const lastOrigin = new Map();
let resumeWatch = false;
const hasAccess = new Set();
let activeTabId = null;
const refreshActiveId = () => activeTab().then(t => { activeTabId = t ? t.id : null; });

async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

function showSnapshot(tabId, snap) {
  try { lastOrigin.set(tabId, new URL(snap.url).origin); } catch {}
  hasAccess.add(tabId);
  currentSnap = snap;
  currentTabId = tabId;
  const report = buildPageReport(snap);
  show(report);
  updateBadge(tabId, report);
  setStatus(''); // the scorecard says it all
  saveRecent(report);
}

/** Show the snapshot the background took for the active tab, if any. */
async function loadActiveSnapshot() {
  const tab = await activeTab();
  if (!tab || tab.id == null) return false;
  const key = `snap:${tab.id}`;
  const snap = /** @type {any} */ ((await chrome.storage.session.get(key))[key]);
  if (!snap || snap.url !== tab.url) return false;
  showSnapshot(tab.id, snap);
  return true;
}

/** "Analyze this page" button: re-read the active tab through the background (works while Chrome's grant lasts). */
async function runPageReport() {
  stopWatch();
  // permissions.request must start synchronously inside the click, before any await.
  const origin = activeTabId != null && !hasAccess.has(activeTabId) ? lastOrigin.get(activeTabId) : null;
  const permission = origin && /^https?:/.test(origin) ? chrome.permissions.request({ origins: [origin + '/*'] }).catch(() => false) : null;
  const tab = await activeTab();
  if (!tab || tab.id == null) return setStatus('No active tab.', true);
  setStatus('Reading this page…');
  if (permission && !(await permission)) return setStatus(NEED_CLICK, true);
  try {
    await workerExec('snapshot', tab.id);
  } catch (err) {
    setStatus(explain(String(err && err.message || err)), true);
  }
}

// Must NOT be an async function: Chrome treats a returned promise as "this listener answers", and an
// async listener here would answer the background's exec messages with nothing whenever a second panel
// (another window) is open. Handle the message, return nothing.
chrome.runtime.onMessage.addListener(msg => { onPanelMessage(msg); });
async function onPanelMessage(msg) {
  if (msg?.type === 'snapshot') {
    const tab = await activeTab();
    if (!tab || tab.id !== msg.tabId) return;
    const { [`snap:${msg.tabId}`]: snap } = await chrome.storage.session.get(`snap:${msg.tabId}`);
    if (snap) { stopWatch(); showSnapshot(msg.tabId, snap); if (resumeWatch) { resumeWatch = false; startWatch(); } }
  } else if (msg?.type === 'snapshot-error') {
    const tab = await activeTab();
    if (tab && tab.id === msg.tabId) setStatus(explain(msg.error), true);
  }
}

async function runTabReport() {
  const granted = await chrome.permissions.request({ permissions: ['tabs'] });
  if (!granted) return setStatus('Tab report needs permission to read tab titles and addresses. Nothing is sent anywhere.', true);
  stopWatch();
  setStatus('Grouping your tabs…');
  const tabs = await chrome.tabs.query({});
  const report = buildTabReport(tabs);
  currentSnap = null;
  show(report);
  setStatus(`Tab report ready · ${report.data.web} web tabs in ${report.data.groups.length} groups.`);
  saveRecent(report);
}

async function showRecent() {
  const list = /** @type {any[]} */ ((await chrome.storage.local.get(RECENT_KEY))[RECENT_KEY] || []);
  current = null;
  out.innerHTML = list.length
    ? `<h1>History</h1><ul class="recent">${list.map((r, i) => `<li><a href="#" data-act="open-recent" data-i="${i}">${escapeHtml(r.title)}</a><br><small class="muted">${escapeHtml(new Date(r.generatedAt).toLocaleString())} · ${escapeHtml(r.kind)}</small></li>`).join('')}</ul><button data-act="clear-recent">Delete all saved reports</button>`
    : '<p class="muted">No saved reports yet. Reports are stored only in this browser.</p>';
  setStatus(`${list.length} saved report${list.length === 1 ? '' : 's'} (stored only in this browser).`);
}

out.addEventListener('click', async ev => {
  const el = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (ev.target).closest('[data-act]'));
  if (!el) return;
  ev.preventDefault();
  const act = el.dataset.act;
  const r = current;
  try {
    if (act === 'csv') {
      const t = r.data.tables[+el.dataset.i];
      download(`${slug(r.title)}-table-${+el.dataset.i + 1}.csv`, '﻿' + toCsv(t.rows), 'text/csv;charset=utf-8');
      setStatus('CSV downloaded.');
    } else if (act === 'copy-table') {
      await copy(tableToMarkdown(r.data.tables[+el.dataset.i].rows), 'Table');
    } else if (act === 'copy-md') {
      if (currentSnap) await copy(snapshotToMarkdown(currentSnap), 'Page Markdown');
      else setStatus('Run the page report again to copy Markdown.', true);
    } else if (act === 'export-html') {
      download(`${slug(r.title)}.doraemius.html`, exportHtml(r, REPORT_CSS), 'text/html;charset=utf-8');
      setStatus('Report exported as a single HTML file.');
    } else if (act === 'export-json') {
      download(`${slug(r.title)}.doraemius.json`, JSON.stringify(r, null, 2), 'application/json');
      setStatus('Report exported as JSON.');
    } else if (act === 'goto') {
      const sec = /** @type {HTMLDetailsElement | null} */ (document.getElementById('sec-' + el.dataset.sec));
      if (sec) { sec.open = true; sec.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    } else if (act === 'ai-info') {
      const kinds = (r.data.network.aiKinds || []).map(k => k.kind);
      if (kinds.includes("Your browser's built-in AI") && kinds.length === 1) {
        setStatus('Asking the browser\'s built-in AI about itself…');
        const res = await workerExec('askBuiltIn', currentTabId, [AI_INTERVIEW_PROMPT]);
        const box = document.getElementById('ai-info-out') || Object.assign(document.createElement('div'), { id: 'ai-info-out', className: 'warn' });
        box.innerHTML = res.ok ? `<strong>Built-in AI says (self-reported, may be wrong):</strong><pre style="white-space:pre-wrap">${escapeHtml(res.text)}</pre>` : escapeHtml(res.why);
        out.prepend(box); setStatus('');
      } else {
        const res = await workerExec('askPage', currentTabId, [AI_INTERVIEW_PROMPT]);
        setStatus(res.ok ? `Asked the page's on-device AI (via ${res.via}). Read its answer on the page. Answers are self-reported and may be invented.` : res.why, !res.ok);
      }
    } else if (act === 'watch') {
      if (watchTimer) stopWatch('Stopped watching.'); else startWatch();
    } else if (act === 'jump') {
      if (currentTabId != null) {
        await workerExec('jump', currentTabId, [+el.dataset.index, el.dataset.id]);
      }
    } else if (act === 'focus-tab') {
      await chrome.tabs.update(+el.dataset.tab, { active: true });
      await chrome.windows.update(+el.dataset.win, { focused: true });
    } else if (act === 'close-dups') {
      const ids = r.data.duplicates.flatMap(g => g.slice(1).map(t => t.id));
      await chrome.tabs.remove(ids);
      setStatus(`Closed ${ids.length} duplicate tab${ids.length === 1 ? '' : 's'}.`);
      await runTabReport();
    } else if (act === 'tab-group') {
      const g = r.data.groups[+el.dataset.g];
      const byWin = new Map();
      for (const t of g.tabs) { if (!byWin.has(t.windowId)) byWin.set(t.windowId, []); byWin.get(t.windowId).push(t.id); }
      for (const ids of byWin.values()) {
        const groupId = await chrome.tabs.group({ tabIds: ids });
        if (chrome.tabGroups) await chrome.tabGroups.update(groupId, { title: g.label.slice(0, 40) }).catch(() => {});
      }
      setStatus(`Grouped ${g.tabs.length} tabs.`);
    } else if (act === 'open-recent') {
      const list = /** @type {any[]} */ ((await chrome.storage.local.get(RECENT_KEY))[RECENT_KEY] || []);
      currentSnap = null;
      show(list[+el.dataset.i]);
      setStatus('Saved report (copy-as-Markdown needs a fresh page report).');
    } else if (act === 'clear-recent') {
      await chrome.storage.local.remove(RECENT_KEY);
      await showRecent();
    }
  } catch (err) {
    setStatus(String(err && err.message || err), true);
  }
});

// Opt-in: register the AI probe at document_start for this site, so activity that starts with the page
// (engines created at load, workers, WebAssembly, GPU) is counted. Needs the site's permission; undoable.
document.addEventListener('click', ev => {
  const btn = /** @type {HTMLElement} */ (ev.target).closest('#btn-watch-load');
  if (!btn || !currentSnap) return;
  ev.preventDefault(); ev.stopPropagation();
  let origin; try { origin = new URL(currentSnap.url).origin; } catch { return; }
  if (!/^https?:/.test(origin)) return;
  const tabId = currentTabId;
  const id = 'probe-' + origin.replace(/[^a-z0-9]/gi, '_');
  chrome.permissions.request({ origins: [origin + '/*'] }).then(async ok => {
    if (!ok) return setStatus('Not enabled: Chrome access to this site was not granted.', true);
    const existing = await chrome.scripting.getRegisteredContentScripts({ ids: [id] });
    if (existing.length) {
      await chrome.scripting.unregisterContentScripts({ ids: [id] });
      return setStatus('Stopped watching AI from page load on this site.');
    }
    await chrome.scripting.registerContentScripts([{ id, matches: [origin + '/*'], js: ['src/content/ai-probe-auto.js'], world: 'MAIN', runAt: 'document_start', allFrames: false, persistAcrossSessions: true }]);
    setStatus('Watching AI from page load on this site. Reloading the page… then click Analyze again. Click the same button to stop.');
    if (tabId != null) chrome.tabs.reload(tabId);
  }).catch(err => setStatus(String(err && err.message || err), true));
}, true);

$('btn-page').addEventListener('click', runPageReport);
$('btn-tabs').addEventListener('click', runTabReport);
$('btn-recent').addEventListener('click', showRecent);

// When the user switches tabs, the old report no longer matches the page.
chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  refreshActiveId();
  // A tab the watched page opened itself (pop-up / pop-under) jumped to the front: keep the report and keep
  // watching, otherwise the "new tab opened" finding would be thrown away with it.
  if (watchTimer && currentTabId != null) {
    const t = await chrome.tabs.get(tabId).catch(() => null);
    if (t && t.openerTabId === currentTabId) {
      setStatus('The analyzed page opened a new tab and Chrome switched to it. This report is still for the analyzed page.');
      return;
    }
  }
  if (watchTimer) stopWatch();
  loadActiveSnapshot().then(ok => { if (!ok && current && current.kind === 'page') clearStale(SWITCHED); });
});

// Navigation in the analysed tab makes the shown report stale: clear it.
function clearStale(msg) {
  if (watchTimer) stopWatch();
  current = null; currentSnap = null;
  out.innerHTML = '';
  setStatus(msg);
}
chrome.tabs.onUpdated.addListener(async (tabId, info) => {
  if (!(info.status === 'loading' || info.url)) return;
  hasAccess.delete(tabId);
  const tab = await activeTab();
  if (!tab || tab.id !== tabId) return;
  chrome.storage.session.remove(`snap:${tabId}`).catch(() => {});
  // Only the tab this report is about matters (a pop-up loading in front must not replace the report).
  if (!(current && current.kind === 'page') || tabId !== currentTabId) return;
  // Single-page apps (claude.ai, Gmail…) change the address without leaving the page; Chrome's access often
  // survives that. Re-read the page; only clear the report if access is really gone.
  const wasWatching = !!watchTimer;
  if (info.status === 'loading' && !info.url) return; // wait for the url event of the same navigation
  setTimeout(async () => {
    try {
      resumeWatch = wasWatching;
      await workerExec('snapshot', tabId);
    } catch {
      clearStale('Page changed. ' + NEED_CLICK);
    }
  }, 800);
});

// The background usually has a fresh snapshot by the time the panel opens.
document.getElementById('ver').textContent = 'Version ' + chrome.runtime.getManifest().version;
refreshActiveId();
loadActiveSnapshot().then(ok => { if (!ok) setStatus(NEED_CLICK); });

