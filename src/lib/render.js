// Renders report objects to HTML strings. Every interpolated value goes through escapeHtml.
// The same markup is used in the side panel and in the self-contained exported file.
import { escapeHtml as e } from './format.js';
import { scorePage } from './score.js';

const fmtDate = iso => { try { return new Date(iso).toLocaleString(); } catch { return iso; } };

function section(id, title, body, open = true) {
  return `<details class="sec" id="sec-${id}"${open ? ' open' : ''}><summary>${e(title)}</summary><div class="sec-body">${body}</div></details>`;
}

function kv(obj) {
  return `<dl class="kv">${Object.entries(obj).map(([k, v]) => `<dt>${e(k)}</dt><dd>${e(v)}</dd>`).join('')}</dl>`;
}

function statsBlock(s) {
  if (s.script === 'cjk') {
    return kv({ 'Characters': s.characters, 'Sentences': s.sentences, 'Chars / sentence': s.charsPerSentence, 'Reading time (min)': s.readingMinutes });
  }
  return kv({ 'Words': s.words, 'Sentences': s.sentences, 'Words / sentence': s.wordsPerSentence,
    'Flesch reading ease': `${s.fleschReadingEase} (higher = easier)`, 'Reading time (min)': s.readingMinutes });
}

function tableBlock(t, i, interactive) {
  const rows = t.rows.slice(0, 8);
  const more = t.rows.length > 8 ? `<p class="muted">… ${t.rows.length - 8} more rows</p>` : '';
  const actions = interactive
    ? `<div class="actions"><button data-act="csv" data-i="${i}">Download CSV</button><button data-act="copy-table" data-i="${i}">Copy as Markdown</button></div>` : '';
  return `<div class="tbl"><p><strong>Table ${i + 1}</strong>${t.caption ? ' — ' + e(t.caption) : ''} <span class="muted">(${t.rows.length} rows × ${Math.max(...t.rows.map(r => r.length))} cols)</span></p>
${actions}<div class="scroll"><table>${rows.map((r, ri) => `<tr>${r.map(c => ri === 0 ? `<th>${e(c)}</th>` : `<td>${e(c)}</td>`).join('')}</tr>`).join('')}</table></div>${more}</div>`;
}

function privacyBlock(p) {
  const head = p.counts.known
    ? `<p class="warn"><strong>${p.counts.known}</strong> known tracker${p.counts.known === 1 ? '' : 's'} found on this page.</p>`
    : `<p class="ok">No known trackers found in the scripts and requests loaded so far.</p>`;
  const list = p.trackers.length
    ? `<table><tr><th>Tracker</th><th>Type</th><th>Evidence</th></tr>${p.trackers.map(t =>
      `<tr><td>${e(t.name)}</td><td>${e(t.category)}</td><td class="mono">${t.evidence.map(e).join('<br>')}</td></tr>`).join('')}</table>` : '';
  const third = p.thirdPartyHosts.length
    ? `<details><summary>${p.thirdPartyHosts.length} other third-party hosts contacted</summary><ul class="mono">${p.thirdPartyHosts.map(h => `<li>${e(h)}</li>`).join('')}</ul></details>` : '';
  return `${head}${list}${third}<p class="muted">Checks scripts and network requests the page made before the report ran, against a curated list. It reports only; it does not block. Doraemius itself sends nothing.</p>`;
}

export function networkBlock(n, { interactive = false, watching = false } = {}) {
  if (!n) return '<p class="muted">Re-run the report to see network activity.</p>';
  const parts = [];
  const t = n.counts.byType;
  parts.push(kv({
    'Requests seen': n.counts.requests,
    'Hosts contacted': `${n.counts.hosts} (${n.counts.thirdPartyHosts} third-party)`,
    'Sent by page code': `${n.counts.scripted} (fetch ${t.fetch || 0} · XHR ${t.xmlhttprequest || 0} · beacon ${t.beacon || 0})`,
  }));
  if (interactive) parts.push(`<div class="actions"><button data-act="watch">${watching ? 'Stop watching' : 'Watch live while this panel is open'}</button> <button id="btn-watch-load" title="Counts AI activity from the moment the page starts loading on this site. Asks for access to this site; undo any time.">Watch AI from page load</button></div>`);
  if (n.possiblyTruncated) parts.push('<p class="warn">The browser keeps about 250 request records by default, so older requests on this page may be missing. Use “Watch live” to catch new ones.</p>');

  const aiDirect = n.ai.filter(a => a.kind === 'direct AI API call');
  const aiWidgets = n.ai.filter(a => a.kind === 'AI chat widget');
  let ai = '';
  if (aiDirect.length) ai += `<p class="alert"><strong>Direct AI calls:</strong> this page talks to ${aiDirect.map(a => e(a.name)).join(', ')} from your browser. Text you enter here may go straight to that AI provider.</p>`;
  const aiLook = n.ai.filter(a => a.kind === 'AI-looking endpoint');
  if (n.aiSite) ai += `<p class="warn"><strong>This site is an AI service</strong> (${e(n.aiSite)}). What you type is sent to its own servers for the model, so it does not show up as a call to a separate AI provider.</p>`;
  if (aiLook.length) ai += `<p class="warn"><strong>AI-looking endpoints:</strong></p><ul>${aiLook.map(a => `<li>${e(a.name)} <span class="mono muted">${a.evidence.map(e).join(', ')}</span></li>`).join('')}</ul>`;
  const kindList = (k, head, note) => { const xs = n.ai.filter(a => a.kind === k); return xs.length ? `<p class="warn"><strong>${head}</strong> ${note}</p><ul>${xs.map(a => `<li>${e(a.name)} <span class="mono muted">${a.evidence.map(e).join(', ')}</span></li>`).join('')}</ul>` : ''; };
  const CONF = { seen: 'seen', likely: 'likely', possible: 'possible' };
  if (n.aiKinds && n.aiKinds.length) ai = `<p><strong>What kind of AI:</strong></p><ul>${n.aiKinds.map(k => `<li><strong>${e(k.kind)}</strong> <span class="tag tag-${k.confidence}">${CONF[k.confidence]}</span><br><span class="muted">${e(k.why)}</span></li>`).join('')}</ul>` + ai;
  ai += kindList('streamed reply', 'Streamed replies:', 'answers that arrive piece by piece, the way AI chat replies do. When the address is on the site itself, an AI provider may be hidden behind the site.');
  ai += kindList('hidden-AI clue', 'Clues that can hide AI:', 'background workers, persistent channels, large unlabelled downloads or programs. Each is normal on its own; several together are worth a look.');
  ai += kindList('built-in browser AI', 'Built-in browser AI used:', 'the page called the AI built into your browser (for example Gemini Nano in Chrome). It runs on your device and makes no network request, so only calls made after you clicked Analyze are counted.');
  ai += kindList('local AI engine', 'AI engine on your computer:', 'the page sends requests to an AI program running on your own machine (such as Ollama or LM Studio).');
  ai += kindList('embedded AI app', 'Embedded AI app:', 'part of this page is an app from an AI demo host. Doraemius cannot look inside it from here; open the frame address directly and analyze it there.');
  ai += kindList('GPU compute', 'GPU compute:', 'the page asked for your graphics card (WebGPU). Pages use this for 3D, video or to run AI models locally.');
  const aiLocal = n.ai.filter(a => a.kind === 'in-browser AI model');
  if (aiLocal.length) ai += `<p class="warn"><strong>AI model running in your browser:</strong> this page downloads model files and runs them on your computer (GPU). Your text stays on this device unless the page sends it elsewhere; the download can be large.</p><ul>${aiLocal.map(a => `<li>${e(a.name)} <span class="mono muted">${a.evidence.map(e).join(', ')}</span></li>`).join('')}</ul>`;
  if (aiWidgets.length) ai += `<p><strong>AI chat widgets:</strong> ${aiWidgets.map(a => `${e(a.name)} <span class="mono muted">${a.evidence.map(e).join(', ')}</span>`).join('; ')}</p>`;
  if (n.aiSignals.length) ai += `<ul>${n.aiSignals.map(x => `<li>${e(x)}</li>`).join('')}</ul>`;
  if (n.exposedKeys.length) ai += `<p class="alert"><strong>Possible API keys in page scripts</strong> (masked):</p><ul class="mono">${n.exposedKeys.map(k => `<li>${e(k.kind)}: ${e(k.masked)}</li>`).join('')}</ul>`;
  if (n.storageMB != null && n.storageMB >= 100 && !n.ai.some(a => a.kind === 'in-browser AI model')) ai += `<p class="muted">This site stores ${n.storageMB.toLocaleString('en-US')} MB on this device.</p>`;
  if (!ai) ai = '<p class="ok">No direct calls to known AI services seen.</p>';
  if (n.builtInAiAvailable && n.builtInAiAvailable.length) ai += `<p class="muted">Built-in AI available to pages in this browser: ${n.builtInAiAvailable.map(e).join(', ')}.</p>`;
  parts.push(`<h3>AI services</h3>${ai}<p class="muted">AI used only on the site's servers (for example while the page is generated) cannot be seen from the browser. Activity inside background workers and other extensions is also invisible; only its side effects (downloads, storage, streams) show. Only calls made directly from your browser are visible. Most sites send your text to their own server first, which may then use AI. That looks like an ordinary call to the site.</p>`);

  const rows = n.hosts.slice(0, 40).map(h => `<tr><td class="mono">${e(h.host)}</td><td>${h.thirdParty ? 'third-party' : 'this site'}</td><td>${e(h.scripted)}</td><td>${e(h.total)}</td><td class="mono">${Object.entries(h.types).map(([k, v]) => `${e(k)} ${e(v)}`).join(', ')}</td></tr>`).join('');
  if (rows) parts.push(`<h3>Where requests went</h3><div class="scroll"><table><tr><th>Host</th><th>Party</th><th>By page code</th><th>All</th><th>Types</th></tr>${rows}</table></div>${n.hosts.length > 40 ? `<p class="muted">… ${n.hosts.length - 40} more hosts</p>` : ''}`);

  if (n.declaredConnectSrc.length || n.preconnectHosts.length) {
    parts.push(`<h3>Declared destinations</h3>${n.declaredConnectSrc.length ? `<p>Page security policy allows sending data to: <span class="mono">${n.declaredConnectSrc.map(e).join(' ')}</span></p>` : ''}${n.preconnectHosts.length ? `<p>Page asks the browser to pre-connect to: <span class="mono">${n.preconnectHosts.map(e).join(', ')}</span></p>` : ''}`);
  }
  parts.push('<p class="muted">From the browser’s own request log: where the page sent requests, never what they contained.</p>');
  return parts.join('');
}

export function scoreBlock(d, { interactive = false } = {}) {
  const s = scorePage(d);
  const dot = c => c.level !== 'green' && c.count ? `<span class="dot dot-${c.level} dot-n" aria-hidden="true">${c.count > 99 ? '99+' : c.count}</span>` : `<span class="dot dot-${c.level}" aria-hidden="true"></span>`;
  const item = c => interactive
    ? `<a href="#" class="sc" data-act="goto" data-sec="${c.id}" title="${e(c.text)}">${dot(c)}${e(c.label)}</a>`
    : `<span class="sc" title="${e(c.text)}">${dot(c)}${e(c.label)}</span>`;
  return `<div class="score score-${s.overall}"><div class="sc-row">${s.cats.map(item).join('')}</div><p class="sc-sum">${e(s.summary)}</p></div>`;
}

/** Section title; also used to refresh it when Watch live adds findings. */
export function signalsTitle(sg) {
  return sg ? `Suspicious signals — ${sg.counts.high} high · ${sg.counts.medium} medium` : 'Suspicious signals';
}

export function signalsBlock(sig) {
  if (!sig) return '<p class="muted">Re-run the report to check for suspicious signals.</p>';
  if (!sig.findings.length) return '<p class="ok">No suspicious signals found.</p>';
  const label = { high: 'High', medium: 'Medium', info: 'Note' };
  return `<ul class="signals">${sig.findings.map(f => `<li class="sig-${f.severity}"><strong>${label[f.severity]}: ${e(f.title)}</strong><br>${e(f.detail)}${f.evidence.length ? `<br><span class="mono muted">${f.evidence.map(e).join(' · ')}</span>` : ''}</li>`).join('')}</ul>
<p class="muted">Signals are facts seen on this page that often go with scams, aggressive ads or clone sites. None of them proves a site is malicious.</p>`;
}

const LOCAL_KINDS = ['AI model running in your browser', "Your browser's built-in AI", 'AI engine on your computer'];
/** Report action buttons; re-rendered by Watch live because AI info depends on what has been found. */
export function pageActions(d) {
  return `<button data-act="copy-md" title="Copy the page as Markdown">Copy MD</button><button data-act="export-html" title="Save this report as one HTML file">Save HTML</button><button data-act="export-json" title="Save this report as JSON">Save JSON</button>${aiInfoButton(d)}`;
}

/** Network section title; re-rendered by Watch live. */
export function networkTitle(n) {
  const hosts = n ? n.counts.hosts : 0;
  const aiN = n ? n.ai.filter(a => a.kind === 'direct AI API call').length : 0;
  return `Network — ${hosts} host${hosts === 1 ? '' : 's'}${aiN ? ` · ${aiN} AI service${aiN === 1 ? '' : 's'}` : ''}`;
}

function aiInfoButton(d) {
  const k = (d.network && d.network.aiKinds || []).filter(x => LOCAL_KINDS.includes(x.kind));
  return k.length ? `<button data-act="ai-info" title="Ask the on-device AI about itself (training, instructions, customization, censorship). For AI inside a page, the questions are typed into that page's chat and sent like your own message.">AI info</button>` : '';
}

export function renderPageReport(r, { interactive = false, watching = false } = {}) {
  const d = r.data;
  const parts = [];
  let shortUrl = r.url;
  try { const u = new URL(r.url); shortUrl = u.hostname + (u.pathname === '/' ? '' : u.pathname); } catch {}
  parts.push(`<header class="rep-head"><h1 class="one" title="${e(r.title)}">${e(r.title)}</h1><p class="muted one"><a href="${e(r.url)}" title="${e(r.url)}" rel="noreferrer noopener" target="_blank">${e(shortUrl)}</a> · ${e(fmtDate(r.generatedAt))}</p></header>`);
  parts.push(`<div id="score-body">${scoreBlock(d, { interactive })}</div>`);
  if (r.warnings.length) parts.push(`<div class="warn">${r.warnings.map(w => `<p>${e(w)}</p>`).join('')}</div>`);
  if (interactive) parts.push(`<div class="actions top" id="page-actions">${pageActions(d)}</div>`);

  const sg = d.signals;
  const sgTitle = signalsTitle(sg);
  parts.push(section('signals', sgTitle, `<div id="signals-body">${signalsBlock(sg)}</div>`, !!sg && (sg.counts.high + sg.counts.medium) > 0));
  parts.push(section('tables', `Tables (${d.tables.length})`, d.tables.length ? d.tables.map((t, i) => tableBlock(t, i, interactive)).join('') : '<p class="muted">No data tables on this page.</p>', d.tables.length > 0));
  parts.push(section('summary', 'Key sentences', d.summary.length
    ? `<ol class="summary">${d.summary.map(s => `<li>${e(s)}</li>`).join('')}</ol><p class="muted">Sentences taken word-for-word from the page, ranked by word importance. Nothing is generated.</p>`
    : '<p class="muted">Not enough text to pick key sentences.</p>'));
  parts.push(section('keywords', 'Keywords', d.keywords.length
    ? `<p class="chips">${d.keywords.map(k => `<span class="chip">${e(k.term)} <small>${e(k.count)}</small></span>`).join('')}</p>` : '<p class="muted">None.</p>'));
  parts.push(section('outline', `Outline (${d.outline.length} headings)`, d.outline.length
    ? `<ul class="outline">${d.outline.map(h => `<li class="lvl${h.level}">${interactive ? `<a href="#" data-act="jump" data-index="${h.index}" data-id="${e(h.id)}">${e(h.text)}</a>` : e(h.text)}</li>`).join('')}</ul>` : '<p class="muted">No headings.</p>'));
  parts.push(section('stats', 'Reading stats', statsBlock(d.stats)));
  const en = d.entities;
  const entRows = [['Dates', en.dates], ['Prices', en.prices], ['Emails', en.emails], ['Phone numbers', en.phones]].filter(([, v]) => v.length);
  parts.push(section('entities', 'Dates, prices, contacts', entRows.length
    ? entRows.map(([k, v]) => `<p><strong>${e(k)}:</strong> ${v.map(x => `<span class="chip mono">${e(x)}</span>`).join(' ')}</p>`).join('') : '<p class="muted">None found.</p>', entRows.length > 0));
  parts.push(section('privacy', `Privacy — ${d.privacy.counts.known} known trackers`, privacyBlock(d.privacy)));
  const n = d.network;
  const aiN = n ? n.ai.filter(a => a.kind === 'direct AI API call').length : 0;
  parts.push(section('network', networkTitle(n), `<div id="network-body">${networkBlock(n, { interactive, watching })}</div>`, aiN > 0));
  parts.push(section('links', `Links (${d.links.total})`, kv({ Internal: d.links.internal, External: d.links.external, Images: d.images.total, 'Images missing alt text': d.images.missingAlt })
    + (d.links.topDomains.length ? `<p><strong>Top external domains</strong></p><ul class="mono">${d.links.topDomains.map(x => `<li>${e(x.host)} <small>${e(x.count)}</small></li>`).join('')}</ul>` : ''), false));
  return parts.join('\n');
}

function tabLi(t, interactive) {
  const title = interactive ? `<a href="#" data-act="focus-tab" data-tab="${t.id}" data-win="${t.windowId}">${e(t.title)}</a>` : `<a href="${e(t.url)}">${e(t.title)}</a>`;
  return `<li>${title}<br><small class="mono muted">${e(t.url)}</small></li>`;
}

export function renderTabReport(r, { interactive = false } = {}) {
  const d = r.data;
  const parts = [`<header class="rep-head"><h1>${e(r.title)}</h1><p class="muted">Generated ${e(fmtDate(r.generatedAt))} · locally by Doraemius</p></header>`];
  parts.push(kv({ 'Open tabs': d.total, 'Web tabs': d.web, 'Duplicate tabs': d.duplicateExtra, 'Not opened in 7+ days': d.stale.length, 'Topic groups': d.groups.length }));
  if (interactive) parts.push(`<div class="actions top">${d.duplicateExtra ? `<button data-act="close-dups">Close ${d.duplicateExtra} duplicate tab${d.duplicateExtra === 1 ? '' : 's'}</button>` : ''}<button data-act="export-html">Save HTML</button><button data-act="export-json">Save JSON</button></div>`);
  parts.push(section('groups', 'Topic groups', d.groups.map((g, gi) => `<div class="group"><p><strong>${e(g.label)}</strong> <span class="muted">(${g.tabs.length})</span>${interactive && g.tabs.length > 1 ? ` <button class="small" data-act="tab-group" data-g="${gi}">Make Chrome tab group</button>` : ''}</p><ul>${g.tabs.map(t => tabLi(t, interactive)).join('')}</ul></div>`).join('')));
  parts.push(section('dups', `Duplicates (${d.duplicateExtra})`, d.duplicates.length ? d.duplicates.map(g => `<ul class="dup">${g.map(t => tabLi(t, interactive)).join('')}</ul>`).join('') : '<p class="muted">No duplicate tabs.</p>', d.duplicates.length > 0));
  parts.push(section('stale', `Not opened in 7+ days (${d.stale.length})`, d.stale.length ? `<ul>${d.stale.map(t => tabLi(t, interactive)).join('')}</ul>` : '<p class="muted">None.</p>', false));
  return parts.join('\n');
}

export function renderReport(r, opts) {
  return r.kind === 'tabs' ? renderTabReport(r, opts) : renderPageReport(r, opts);
}

/** A single self-contained HTML file: inline CSS, no scripts, no external resources. */
export function exportHtml(r, css) {
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:">
<title>${e(r.title)} — Doraemius report</title>
<style>${css}</style></head>
<body class="export">${renderReport(r, { interactive: false })}
<footer class="muted">Made with Doraemius · generated on-device, no data sent anywhere.</footer>
</body></html>
`;
}
