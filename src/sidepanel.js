import { takeSnapshot, scrollToHeading, collectRequests } from './content/snapshot.js';
import { buildPageReport, buildTabReport } from './lib/report.js';
import { renderReport, exportHtml, networkBlock, signalsBlock } from './lib/render.js';
import { analyzeSignals, popupFinding } from './lib/signals.js';
import { analyzeNetwork, mergeRequests } from './lib/network.js';
import { analyzeTrackers } from './lib/trackers.js';
import { toCsv, tableToMarkdown, snapshotToMarkdown, escapeHtml } from './lib/format.js';
import { REPORT_CSS } from './lib/report-css.js';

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
  const { [RECENT_KEY]: list = [] } = await chrome.storage.local.get(RECENT_KEY);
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

function show(report) {
  current = report;
  out.innerHTML = renderReport(report, { interactive: true, watching: !!watchTimer });
}

function updateBadge(tabId, report) {
  const n = report.data.privacy.counts.known;
  const ai = report.data.network ? report.data.network.ai.filter(a => a.kind === 'direct AI API call').length : 0;
  const high = report.data.signals ? report.data.signals.counts.high : 0;
  const text = (n ? String(n) : '') + (high ? '!' : '');
  chrome.action.setBadgeText({ tabId, text });
  chrome.action.setBadgeBackgroundColor({ tabId, color: high ? '#c0392b' : n ? '#d68910' : '#5f6368' });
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
    const [{ result }] = await chrome.scripting.executeScript({ target: { tabId: currentTabId }, func: collectRequests, args: [watchSince] });
    if (!result || result.url !== currentSnap.url) return stopWatch('Page changed — watching stopped. Run a new report.');
    watchSince += result.items.length;
    if (!result.items.length) return;
    currentSnap.requests = mergeRequests(currentSnap.requests || [], result.items);
    currentSnap.resources = [...new Set([...(currentSnap.resources || []), ...result.items.map(i => i.url)])];
    current.data.network = analyzeNetwork(currentSnap);
    current.data.privacy = analyzeTrackers(currentSnap);
    refreshSignals();
    const body = document.getElementById('network-body');
    if (body) body.innerHTML = networkBlock(current.data.network, { interactive: true, watching: true });
    updateBadge(currentTabId, current);
    setStatus(`Watching · ${current.data.network.counts.requests} requests to ${current.data.network.counts.hosts} hosts so far.`);
  } catch (err) {
    stopWatch('Watching stopped: ' + String(err && err.message || err));
  }
}

function refreshSignals() {
  if (!current || current.kind !== 'page' || !currentSnap) return;
  const sig = analyzeSignals(currentSnap);
  if (popupsOpened) { sig.findings.unshift(popupFinding(popupsOpened)); sig.counts.medium++; }
  current.data.signals = sig;
  const body = document.getElementById('signals-body');
  if (body) body.innerHTML = signalsBlock(sig);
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

async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function runPageReport() {
  stopWatch();
  setStatus('Reading this page…');
  const tab = await activeTab();
  if (!tab || tab.id == null) return setStatus('No active tab.', true);
  try {
    const [{ result }] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: takeSnapshot });
    if (!result) throw new Error('empty snapshot');
    currentSnap = result;
    currentTabId = tab.id;
    const report = buildPageReport(result);
    show(report);
    updateBadge(tab.id, report);
    const n = report.data.privacy.counts.known;
    const ai = report.data.network.ai.filter(a => a.kind === 'direct AI API call').length;
    setStatus(`Report ready${n ? ` · ${n} known tracker${n === 1 ? '' : 's'}` : ''}${ai ? ` · ${ai} direct AI service call${ai === 1 ? '' : 's'}` : ''}.`);
    saveRecent(report);
  } catch (err) {
    const msg = String(err && err.message || err);
    if (/Cannot access|cannot be scripted|chrome:\/\/|edge:\/\/|Missing host permission|permission/i.test(msg)) {
      setStatus('Doraemius can read a page only after you click its toolbar icon on that page (Chrome pages and the Web Store are off-limits).', true);
    } else {
      setStatus('Could not read this page: ' + msg, true);
    }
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
  const { [RECENT_KEY]: list = [] } = await chrome.storage.local.get(RECENT_KEY);
  current = null;
  out.innerHTML = list.length
    ? `<h1>Recent reports</h1><ul class="recent">${list.map((r, i) => `<li><a href="#" data-act="open-recent" data-i="${i}">${escapeHtml(r.title)}</a><br><small class="muted">${escapeHtml(new Date(r.generatedAt).toLocaleString())} · ${escapeHtml(r.kind)}</small></li>`).join('')}</ul><button data-act="clear-recent">Delete all saved reports</button>`
    : '<p class="muted">No saved reports yet. Reports are stored only in this browser.</p>';
  setStatus(`${list.length} saved report${list.length === 1 ? '' : 's'} (stored only in this browser).`);
}

out.addEventListener('click', async ev => {
  const el = ev.target.closest('[data-act]');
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
    } else if (act === 'watch') {
      if (watchTimer) stopWatch('Stopped watching.'); else startWatch();
    } else if (act === 'jump') {
      if (currentTabId != null) {
        await chrome.scripting.executeScript({ target: { tabId: currentTabId }, func: scrollToHeading, args: [+el.dataset.index, el.dataset.id] });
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
      const { [RECENT_KEY]: list = [] } = await chrome.storage.local.get(RECENT_KEY);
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

$('btn-page').addEventListener('click', runPageReport);
$('btn-tabs').addEventListener('click', runTabReport);
$('btn-recent').addEventListener('click', showRecent);

// When the user switches tabs, the old report no longer matches the page.
chrome.tabs.onActivated.addListener(() => {
  if (watchTimer) stopWatch();
  if (current && current.kind === 'page') setStatus('You switched tabs — click the Doraemius icon on this page, then "Report this page".');
});

// Opening the panel from the toolbar grants access to this tab: report it right away.
runPageReport();

