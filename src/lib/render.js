// Renders report objects to HTML strings. Every interpolated value goes through escapeHtml.
// The same markup is used in the side panel and in the self-contained exported file.
import { escapeHtml as e } from './format.js';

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
    ? `<p class="alert"><strong>${p.counts.known}</strong> known tracker${p.counts.known === 1 ? '' : 's'} found on this page.</p>`
    : `<p class="ok">No known trackers found in the scripts and requests loaded so far.</p>`;
  const list = p.trackers.length
    ? `<table><tr><th>Tracker</th><th>Type</th><th>Evidence</th></tr>${p.trackers.map(t =>
      `<tr><td>${e(t.name)}</td><td>${e(t.category)}</td><td class="mono">${t.evidence.map(e).join('<br>')}</td></tr>`).join('')}</table>` : '';
  const third = p.thirdPartyHosts.length
    ? `<details><summary>${p.thirdPartyHosts.length} other third-party hosts contacted</summary><ul class="mono">${p.thirdPartyHosts.map(h => `<li>${e(h)}</li>`).join('')}</ul></details>` : '';
  return `${head}${list}${third}<p class="muted">Checks scripts and network requests the page made before the report ran, against a curated list. It reports only; it does not block. Doraemius itself sends nothing.</p>`;
}

export function renderPageReport(r, { interactive = false } = {}) {
  const d = r.data;
  const parts = [];
  parts.push(`<header class="rep-head"><h1>${e(r.title)}</h1><p class="muted"><a href="${e(r.url)}" rel="noreferrer noopener" target="_blank">${e(r.url)}</a><br>Generated ${e(fmtDate(r.generatedAt))} · locally by Doraemius</p></header>`);
  if (r.warnings.length) parts.push(`<div class="warn">${r.warnings.map(w => `<p>${e(w)}</p>`).join('')}</div>`);
  if (interactive) parts.push(`<div class="actions top"><button data-act="copy-md">Copy page as Markdown</button><button data-act="export-html">Export report (HTML)</button><button data-act="export-json">Export JSON</button></div>`);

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
  if (interactive) parts.push(`<div class="actions top">${d.duplicateExtra ? `<button data-act="close-dups">Close ${d.duplicateExtra} duplicate tab${d.duplicateExtra === 1 ? '' : 's'}</button>` : ''}<button data-act="export-html">Export report (HTML)</button><button data-act="export-json">Export JSON</button></div>`);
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
