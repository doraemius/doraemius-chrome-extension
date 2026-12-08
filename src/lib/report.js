// Builds report objects (plain data) from a page snapshot or tab list.
import { keywords, summarize, readability, entities, stripRefs } from './text.js';
import { analyzeTrackers, siteOf } from './trackers.js';
import { tabReport } from './tabs.js';
import { analyzeNetwork } from './network.js';
import { analyzeSignals } from './signals.js';
import { redactEmbeddedIp } from './format.js';

export const REPORT_VERSION = 3;

function hostOf(url) {
  try { return new URL(url).hostname.toLowerCase(); } catch { return ''; }
}

export function linkStats(snap) {
  const pageSite = siteOf(hostOf(snap.url));
  let internal = 0, external = 0;
  const domains = new Map();
  for (const l of snap.links || []) {
    const h = hostOf(l.href);
    if (!h) continue;
    if (siteOf(h) === pageSite) internal++;
    else { external++; const k = redactEmbeddedIp(h); domains.set(k, (domains.get(k) || 0) + 1); }
  }
  const topDomains = [...domains].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 15)
    .map(([host, count]) => ({ host, count }));
  return { total: internal + external, internal, external, topDomains };
}

/** @returns a page report: {kind, title, url, generatedAt, data:{...}, warnings:[]} */
export function buildPageReport(snap) {
  const warnings = [];
  const text = stripRefs(snap.text || '');
  if (text.length < 200) warnings.push('Very little readable text was found on this page; the summary and keywords may be empty.');
  if (!snap.headings?.length) warnings.push('This page has no headings, so there is no outline.');
  const summary = summarize(text);
  return {
    version: REPORT_VERSION,
    kind: 'page',
    title: snap.title || snap.url,
    url: snap.url,
    generatedAt: new Date().toISOString(),
    warnings,
    data: {
      stats: readability(text),
      summary,
      keywords: keywords(text),
      entities: entities(text),
      outline: snap.headings || [],
      tables: snap.tables || [],
      links: linkStats(snap),
      images: { total: snap.imageCount || 0, missingAlt: snap.imagesMissingAlt || 0 },
      privacy: analyzeTrackers(snap),
      network: analyzeNetwork(snap),
      signals: analyzeSignals(snap),
    },
  };
}

export function buildTabReport(tabs, now = Date.now()) {
  const r = tabReport(tabs, now);
  const slim = t => ({ id: t.id, windowId: t.windowId, title: t.title || t.url, url: t.url, lastAccessed: t.lastAccessed || 0 });
  return {
    version: REPORT_VERSION,
    kind: 'tabs',
    title: `Tab report — ${r.web} web tabs`,
    url: '',
    generatedAt: new Date(now).toISOString(),
    warnings: [],
    data: {
      total: r.total,
      web: r.web,
      duplicateExtra: r.duplicateExtra,
      duplicates: r.duplicates.map(g => g.map(slim)),
      stale: r.stale.map(slim),
      groups: r.groups.map(g => ({ label: g.label, hosts: g.hosts, tabs: g.tabs.map(slim) })),
    },
  };
}
