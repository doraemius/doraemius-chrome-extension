// Tab Report: duplicates, stale tabs, topic groups. Pure functions over tab metadata.
import { tokenize } from './text.js';

/** Normalize a URL for duplicate detection: drop hash, tracking params, trailing slash. */
export function normalizeUrl(url) {
  try {
    const u = new URL(url);
    u.hash = '';
    for (const k of [...u.searchParams.keys()]) {
      if (/^(utm_|fbclid$|gclid$|mc_|ref$|ref_src$|igshid$)/i.test(k)) u.searchParams.delete(k);
    }
    u.searchParams.sort();
    if (u.pathname.length > 1 && u.pathname.endsWith('/')) u.pathname = u.pathname.replace(/\/+$/, '');
    return u.toString();
  } catch {
    return url;
  }
}

function hostOf(url) {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; }
}

function vectorize(tab) {
  const host = hostOf(tab.url);
  const toks = tokenize(tab.title || '');
  const v = new Map();
  for (const t of toks) v.set(t, (v.get(t) || 0) + 1);
  if (host) v.set('@' + host, 1.5);
  return v;
}

function cosine(a, b) {
  let dot = 0, na = 0, nb = 0;
  for (const [k, x] of a) { na += x * x; const y = b.get(k); if (y) dot += x * y; }
  for (const y of b.values()) nb += y * y;
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

/**
 * Greedy single-pass clustering against running centroids: O(n·k), deterministic.
 * @param {{id:number,title:string,url:string,lastAccessed?:number}[]} tabs
 */
export function clusterTabs(tabs, threshold = 0.3) {
  const clusters = [];
  for (const tab of tabs) {
    const v = vectorize(tab);
    let best = null, bestSim = 0;
    for (const c of clusters) {
      const sim = cosine(v, c.centroid);
      if (sim > bestSim) { bestSim = sim; best = c; }
    }
    if (best && bestSim >= threshold) {
      best.tabs.push(tab);
      for (const [k, x] of v) best.centroid.set(k, (best.centroid.get(k) || 0) + x);
    } else {
      clusters.push({ tabs: [tab], centroid: new Map(v) });
    }
  }
  return clusters
    .map(c => {
      const terms = [...c.centroid].filter(([k]) => !k.startsWith('@')).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => k);
      const hosts = [...new Set(c.tabs.map(t => hostOf(t.url)))];
      const label = terms.length && c.tabs.length > 1 ? terms.join(' · ') : hosts[0] || 'Other';
      return { label, hosts, tabs: c.tabs };
    })
    .sort((a, b) => b.tabs.length - a.tabs.length || a.label.localeCompare(b.label));
}

export function tabReport(tabs, now = Date.now(), staleDays = 7) {
  const web = tabs.filter(t => /^https?:/.test(t.url || ''));
  const byUrl = new Map();
  for (const t of web) {
    const k = normalizeUrl(t.url);
    if (!byUrl.has(k)) byUrl.set(k, []);
    byUrl.get(k).push(t);
  }
  const duplicates = [...byUrl.values()].filter(g => g.length > 1);
  const staleMs = staleDays * 86400000;
  const stale = web.filter(t => t.lastAccessed && now - t.lastAccessed > staleMs)
    .sort((a, b) => a.lastAccessed - b.lastAccessed);
  const groups = clusterTabs(web);
  return {
    total: tabs.length,
    web: web.length,
    duplicates,
    duplicateExtra: duplicates.reduce((a, g) => a + g.length - 1, 0),
    stale,
    groups,
  };
}
