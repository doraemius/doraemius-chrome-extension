// "Suspicious signals": page facts that often go with scams, malvertising and clone sites.
// Each finding states the observed fact; none of them proves a site is malicious.
import { siteOf } from './trackers.js';
import { localAiEngine } from './network.js';
import { redactEmbeddedIp } from './format.js';

const SEV_ORDER = { high: 0, medium: 1, info: 2 };

function parse(u, base) {
  try { return new URL(u, base); } catch { return null; }
}

/** Private, loopback and link-local addresses (IPv4, IPv6, .local, localhost). */
export function isLocalHost(host) {
  const h = (host || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local')) return true;
  if (h === '::1' || /^f[cd][0-9a-f]{2}:/.test(h) || /^fe80:/.test(h)) return true;
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
  if (!m) return false;
  const [a, b] = [+m[1], +m[2]];
  return a === 127 || a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254) || a === 0;
}

const TITLE_DOMAIN = /\b((?:[a-z0-9-]+\.)+(?:com|net|org|io|tv|me|cc|co|xxx|si|ru|jp|cn|to|is|red|info|biz|xyz|top|app|site))\b/gi;

/** Domains named in the title that differ from the site you are on (mirror / clone indicator). */
export function titleDomainMismatch(title, pageUrl) {
  const page = parse(pageUrl);
  if (!page) return [];
  const pageSite = siteOf(page.hostname);
  const named = [...new Set([...(title || '').matchAll(TITLE_DOMAIN)].map(m => siteOf(m[1].toLowerCase())))];
  return named.filter(d => d !== pageSite);
}

const AD_REDIRECT = [
  [/\/d\.php\?(?:.*&)?z=\d+/i, 'ad-zone redirect (d.php?z=)'],
  [/[?&](?:targetUrl|target_url|dest|destination|redirect_?url)=https?%3A/i, 'redirect parameter carrying another URL'],
  [/[?&](?:externalId|clickid|click_id|zoneid|zone_id|campaignid)=/i, 'ad-tracking click parameter'],
];
const AFFILIATE = /[?&](?:ref_id|aff(?:iliate)?(?:_id)?|subid|sub_id|sub1|tracking_id|partner_id)=/i;
const WRAPPED = /(?:https?%3A%2F%2F|magnet%3A|magnet:\?)/i;

export function analyzeSignals(snap) {
  const page = parse(snap.url);
  const pageSite = page ? siteOf(page.hostname) : '';
  const pageIsPublic = page && !isLocalHost(page.hostname);
  const findings = [];
  const add = (severity, title, detail, evidence = []) => findings.push({ severity, title, detail, evidence: evidence.slice(0, 8).map(redactEmbeddedIp) });

  // 1. Public page contacting your own computer or local network.
  if (pageIsPublic) {
    const local = [...new Set((snap.requests || []).map(r => parse(r.url)?.hostname).filter(h => h && isLocalHost(h)))];
    const engines = [...new Set((snap.requests || []).map(r => localAiEngine(r.url)).filter(Boolean))];
    const nonAi = [...new Set((snap.requests || []).filter(r => !localAiEngine(r.url)).map(r => parse(r.url)?.hostname).filter(h => h && isLocalHost(h)))];
    if (engines.length) add('medium', `Talks to an AI engine on your computer (${engines.join(', ')})`,
      'This website sent requests to an AI program running on your own computer. That is expected if you set this site up to use it (Open WebUI, LibreChat and similar). If you did not, the site may be probing for installed AI apps.',
      [...new Set((snap.requests || []).filter(r => localAiEngine(r.url)).map(r => parse(r.url)?.host))]);
    if (nonAi.length) add('high', 'Contacts your computer or local network',
      'This public website sent requests to addresses on your own device or home network. Sites do this to detect installed apps or scan local devices.', nonAi);
  }

  // 2. Title names a different domain (mirror / clone).
  const mism = titleDomainMismatch(snap.title, snap.url);
  if (mism.length) add('medium', 'Page title names a different website',
    `The title mentions ${mism.join(', ')}, but you are on ${page?.hostname}. Mirrors and clone sites often do this.`, mism);

  // 3. Forms that send to another site or over plain http.
  for (const f of snap.forms || []) {
    const a = parse(f.action, snap.url);
    if (!a) continue;
    const cross = siteOf(a.hostname) !== pageSite;
    if (f.hasPassword && (cross || a.protocol === 'http:')) {
      add('high', 'Password form sends to another site or insecurely',
        `A password form submits to ${a.protocol}//${a.hostname}${cross ? ', a different site than this page' : ' without encryption'}.`, [a.hostname]);
    } else if (cross && f.method === 'post') {
      add('info', 'Form posts to another site', `A form submits to ${a.hostname}.`, [a.hostname]);
    }
  }
  if (page?.protocol === 'http:' && (snap.forms || []).some(f => f.hasPassword)) {
    add('high', 'Password field on an unencrypted page', 'This page is not using https, so typed passwords can be read in transit.');
  }

  // 4. Pop-under markers left in the page.
  if ((snap.markers || []).length) add('medium', 'Pop-under code markers in the page',
    'Elements are labelled for a pop-under script, which opens ads in new windows behind the page.', [...new Set(snap.markers)]);

  // 5. Third-party frames: unsandboxed, and hidden ones.
  const frames3p = (snap.iframes || []).map(f => ({ ...f, u: parse(f.src, snap.url) }))
    .filter(f => f.u && /^https?:/.test(f.u.protocol) && siteOf(f.u.hostname) !== pageSite);
  const hidden = frames3p.filter(f => f.w <= 2 || f.h <= 2);
  if (hidden.length) add('medium', 'Hidden third-party frames', 'Invisible frames from other sites are loaded into this page.', hidden.map(f => f.u.hostname));
  const unsandboxed = frames3p.filter(f => !f.sandbox && !(f.w <= 2 || f.h <= 2));
  if (unsandboxed.length) add('info', 'Third-party frames without a sandbox',
    'Embedded content from other sites runs with full frame permissions (ads, widgets, players).', [...new Set(unsandboxed.map(f => f.u.hostname))]);

  // 6. Link patterns: ad redirects, affiliate tags, wrapped downloads.
  const links = snap.links || [];
  const adHits = new Map();
  for (const l of links) {
    for (const [re, what] of AD_REDIRECT) if (re.test(l.href)) {
      const h = parse(l.href)?.hostname || '?';
      adHits.set(h, what);
    }
  }
  if (adHits.size) add('medium', 'Links that go through ad redirects',
    'Some links pass through ad or click-tracking redirects before reaching their destination.', [...adHits].map(([h, w]) => `${h} — ${w}`));
  const aff = [...new Set(links.filter(l => AFFILIATE.test(l.href) && siteOf(parse(l.href)?.hostname || '') !== pageSite).map(l => parse(l.href).hostname))];
  if (aff.length) add('info', 'Affiliate / referral links', 'Links to other sites carry referral IDs, so the page earns from clicks.', aff);
  const wrapByHost = new Map();
  for (const l of links) {
    const u = parse(l.href);
    if (!u || !/^https?:$/.test(u.protocol) || !u.hostname || siteOf(u.hostname) === pageSite) continue;
    if (!WRAPPED.test(u.pathname + u.search)) continue;
    wrapByHost.set(u.hostname, (wrapByHost.get(u.hostname) || 0) + 1);
  }
  const wrappers = [...wrapByHost].filter(([, n]) => n >= 3);
  if (wrappers.length) {
    add('medium', 'Download links wrapped by another service',
      `Links are routed through ${wrappers.map(([h, n]) => `${h} (${n})`).join(', ')} instead of going directly to the file or magnet link.`, wrappers.map(([h]) => h));
  }

  // 6b. Frames loaded through ad/click redirects (frames injected by scripts show up only in the request log).
  const adFrames = new Map();
  for (const r of snap.requests || []) {
    if (r.type !== 'iframe') continue;
    const u = parse(r.url);
    if (!u || siteOf(u.hostname) === pageSite) continue;
    for (const [re, what] of AD_REDIRECT) if (re.test(r.url)) adFrames.set(u.hostname, what);
  }
  if (adFrames.size) add('medium', 'Ad frames loaded through click redirects',
    'Frames from ad or click-tracking servers were loaded into this page.', [...adFrames].map(([h, w]) => `${h} — ${w}`));

  // 6c. Crypto wallet connection libraries (wallet prompts are how drainers work).
  const wallet = [...new Set((snap.requests || []).concat((snap.scripts || []).map(x => ({ url: x.src || '' })))
    .map(r => parse(r.url)?.hostname).filter(h => h && /(^|\.)(walletconnect\.(com|org)|web3modal\.(com|org)|reown\.com)$/.test(h)))];
  if (wallet.length) add('info', 'Crypto wallet connection library loaded',
    'This page loads a library that can ask to connect your crypto wallet. Only approve wallet requests on sites you trust.', wallet);

  // 7. Auto-redirect.
  if ((snap.metaRefresh || []).some(c => /url=/i.test(c))) add('medium', 'Automatic redirect', 'The page redirects itself after loading (meta refresh).', snap.metaRefresh);

  // 8. Hygiene.
  if (page?.protocol === 'https:') {
    const mixed = [...new Set((snap.requests || []).filter(r => r.url.startsWith('http://')).map(r => parse(r.url)?.hostname).filter(h => h && !isLocalHost(h)))];
    if (mixed.length) add('medium', 'Insecure content on a secure page', 'Some resources load over plain http.', mixed);
  }
  const noSri = [...new Set((snap.scripts || []).filter(s => s.src && s.integrity === false && siteOf(parse(s.src)?.hostname || '') !== pageSite).map(s => parse(s.src).hostname))];
  if (noSri.length) add('info', 'Third-party scripts without integrity checks', 'Scripts from other servers load without Subresource Integrity, so a change on that server changes this page.', noSri);
  if (snap.blank && snap.blank.noOpener > 0) add('info', 'New-tab links without noopener',
    `${snap.blank.noOpener} of ${snap.blank.total} links that open new tabs let the new page control this one (tab-nabbing risk).`);

  findings.sort((a, b) => SEV_ORDER[a.severity] - SEV_ORDER[b.severity]);
  const counts = { high: 0, medium: 0, info: 0 };
  for (const f of findings) counts[f.severity]++;
  return { findings, counts };
}

/** Finding for tabs the page opened by itself during Watch live. */
export function popupFinding(count) {
  return { severity: 'medium', title: 'New tabs opened from this page',
    detail: `While you watched, ${count} new tab${count === 1 ? ' was' : 's were'} opened from this page. If you did not open ${count === 1 ? 'it' : 'them'} yourself, this is typical of pop-under ads.`, evidence: [] };
}
