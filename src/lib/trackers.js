// Tracker detection for the Privacy section. Report only, never blocks.
// The list below is written for this project (Apache-2.0); it is curated and incomplete.

import { redactEmbeddedIp } from './format.js';

/** @type {[name: string, category: string, suffixes: string[], inlineSignatures?: string[]][]} */
export const TRACKERS = [
  // [name, category, host suffixes, inline signatures]
  ['Google Analytics', 'analytics', ['google-analytics.com', 'analytics.google.com'], ['gtag(', "ga('create'", 'GoogleAnalyticsObject']],
  ['Google Tag Manager', 'tag manager', ['googletagmanager.com'], ['gtm.start', 'googletagmanager']],
  ['Google Ads / DoubleClick', 'advertising', ['doubleclick.net', 'googleadservices.com', 'googlesyndication.com', 'googletagservices.com', 'adservice.google.com'], ['adsbygoogle']],
  ['Meta Pixel', 'advertising', ['connect.facebook.net', 'facebook.com/tr'], ['fbq(']],
  ['Microsoft Clarity', 'session replay', ['clarity.ms'], ['clarity(']],
  ['Microsoft Ads (UET)', 'advertising', ['bat.bing.com'], ['uetq']],
  ['Hotjar', 'session replay', ['hotjar.com', 'hotjar.io'], ['hjSiteSettings', '_hjSettings']],
  ['FullStory', 'session replay', ['fullstory.com'], ['_fs_org', 'FS.identify']],
  ['LogRocket', 'session replay', ['logrocket.io', 'lr-ingest.io', 'lr-in.com'], ['LogRocket.init']],
  ['Mouseflow', 'session replay', ['mouseflow.com'], ['_mfq']],
  ['Segment', 'analytics', ['segment.com', 'segment.io'], ['analytics.load(']],
  ['Mixpanel', 'analytics', ['mixpanel.com', 'mxpnl.com'], ['mixpanel.init']],
  ['Amplitude', 'analytics', ['amplitude.com'], ['amplitude.getInstance', 'amplitude.init']],
  ['Heap', 'analytics', ['heapanalytics.com', 'heap-api.com'], ['heap.load']],
  ['PostHog', 'analytics', ['posthog.com', 'i.posthog.com'], ['posthog.init']],
  ['Plausible', 'analytics (cookieless)', ['plausible.io'], []],
  ['Matomo', 'analytics', ['matomo.cloud'], ['_paq.push']],
  ['Adobe Analytics', 'analytics', ['omtrdc.net', '2o7.net', 'demdex.net'], ['s_account']],
  ['Chartbeat', 'analytics', ['chartbeat.com', 'chartbeat.net'], ['_sf_async_config']],
  ['Comscore', 'analytics', ['scorecardresearch.com'], ['_comscore']],
  ['Quantcast', 'advertising', ['quantserve.com', 'quantcount.com'], ['_qevents']],
  ['New Relic Browser', 'performance monitoring', ['nr-data.net', 'js-agent.newrelic.com'], ['NREUM']],
  ['Sentry', 'error monitoring', ['sentry.io', 'sentry-cdn.com'], ['Sentry.init']],
  ['TikTok Pixel', 'advertising', ['analytics.tiktok.com'], ['ttq.load']],
  ['LinkedIn Insight', 'advertising', ['snap.licdn.com', 'px.ads.linkedin.com'], ['_linkedin_partner_id']],
  ['X (Twitter) Ads', 'advertising', ['static.ads-twitter.com', 'ads-api.twitter.com', 't.co/i/adsct'], ['twq(']],
  ['Snap Pixel', 'advertising', ['sc-static.net', 'tr.snapchat.com'], ['snaptr(']],
  ['Pinterest Tag', 'advertising', ['ct.pinterest.com', 's.pinimg.com/ct'], ['pintrk(']],
  ['Reddit Pixel', 'advertising', ['redditstatic.com/ads', 'alb.reddit.com'], ['rdt(']],
  ['Criteo', 'advertising', ['criteo.com', 'criteo.net'], []],
  ['Taboola', 'advertising', ['taboola.com'], ['_taboola']],
  ['Outbrain', 'advertising', ['outbrain.com'], ['OBR.extern']],
  ['Parse.ly', 'analytics', ['parsely.com', 'parse.ly'], ['PARSELY']],
  ['Amazon Ads', 'advertising', ['amazon-adsystem.com'], ['apstag.init']],
  ['Magnite (Rubicon)', 'advertising', ['rubiconproject.com'], []],
  ['PubMatic', 'advertising', ['pubmatic.com'], []],
  ['Index Exchange', 'advertising', ['casalemedia.com', 'indexww.com'], []],
  ['OpenX', 'advertising', ['openx.net'], []],
  ['Xandr (AppNexus)', 'advertising', ['adnxs.com'], []],
  ['The Trade Desk', 'advertising', ['adsrvr.org'], []],
  ['33Across', 'advertising', ['33across.com'], []],
  ['DoubleVerify', 'ad verification', ['doubleverify.com', 'dv.tech'], []],
  ['Integral Ad Science', 'ad verification', ['adsafeprotected.com'], []],
  ['Blockthrough', 'ad recovery', ['btloader.com'], []],
  ['Permutive', 'data platform', ['permutive.app', 'permutive.com'], []],
  ['Audigent', 'data platform', ['ad.gt', 'hadronid.net'], []],
  ['Bombora', 'data platform', ['ml314.com'], []],
  ['LiveRamp', 'data platform', ['privacymanager.io', 'rlcdn.com'], []],
  ['Lotame', 'data platform', ['crwdcntrl.net'], []],
  ['Optable', 'data platform', ['optable.co'], []],
  ['Sailthru', 'marketing', ['sail-horizon.com', 'sailthru.com', 'sail-personalize.com', 'sail-track.com'], []],
  ['HubSpot', 'marketing', ['hs-scripts.com', 'hs-analytics.net', 'hsadspixel.net'], ['_hsq']],
  ['Intercom', 'marketing', ['intercom.io', 'intercomcdn.com'], []],
  ['Yahoo Analytics / Ads', 'advertising', ['analytics.yahoo.com', 'ads.yahoo.com'], []],
  ['Concert (Vox Media ads)', 'advertising', ['concert.io'], []],
  ['Histats', 'analytics', ['histats.com'], ['_Hasync']],
  ['Cloudflare Web Analytics', 'analytics (cookieless)', ['cloudflareinsights.com'], []],
  ['AdxAdServ', 'advertising (pop-under seen)', ['adxadserv.com'], []],
  ['pemsrv ad network', 'advertising', ['pemsrv.com'], []],
  ['PubAdx', 'advertising', ['pubadx.one'], []],
  ['Equativ (Smart AdServer)', 'advertising', ['smartadserver.com'], []],
  ['TripleLift', 'advertising', ['3lift.com'], []],
  ['LiveIntent', 'data platform', ['liadm.com', 'liveintent.com'], []],
  ['ID5', 'identity', ['id5-sync.com'], []],
  ['Confiant', 'ad verification', ['confiant-integrations.net'], []],
  ['Ad Lightning', 'ad verification', ['adlightning.com'], []],
  ['Blueshift', 'marketing', ['getblueshift.com'], []],
  ['Sift', 'fraud detection / device fingerprinting', ['sift.com', 'siftscience.com'], []],
  ['Riskified', 'fraud detection / device fingerprinting', ['riskified.com'], []],
  ['Likr / Avivid', 'marketing', ['likr.tw', 'likr.com.tw', 'advividnetwork.com'], []],
  ['Disqus', 'comments widget', ['disqus.com', 'disquscdn.com'], []],
  ['HUMAN (PerimeterX)', 'bot detection / device fingerprinting', ['px-cloud.net', 'perimeterx.net', 'px-cdn.net'], []],
  ['Forter', 'fraud detection / device fingerprinting', ['forter.com'], []],
  ['Dynatrace', 'performance monitoring', ['dynatrace.com'], []],
  ['SpeedCurve', 'performance monitoring', ['speedcurve.com'], []],
  ['Ensighten', 'tag manager', ['ensighten.com'], []],
  ['Contentsquare / Clicktale', 'session replay', ['contentsquare.net', 'clicktale.net'], []],
  ['Tealium', 'tag manager', ['tiqcdn.com', 'tealiumiq.com'], ['utag_data']],
  ['TransUnion (Neustar AdAdvisor)', 'data platform', ['agkn.com'], []],
  ['Adobe Advertising', 'advertising', ['everesttech.net'], []],
  ['Optimizely', 'A/B testing', ['optimizely.com'], []],
  ['Medallia', 'feedback / surveys', ['medallia.com'], []],
  ['Qualtrics', 'feedback / surveys', ['qualtrics.com'], []],
  ['Akamai mPulse', 'performance monitoring', ['go-mpulse.net', 'akstat.io'], ['BOOMR']],
  ['Spotify Ads', 'advertising', ['pixels.spotify.com', 'pdst.fm'], []],
  ['Zeta Global', 'advertising', ['rezync.com', 'rfihub.com'], []],
  ['Viant (Adelphic)', 'advertising', ['ipredictive.com'], []],
  ['Yandex Metrica', 'analytics', ['mc.yandex.ru', 'mc.yandex.com'], ['ym(']],
  ['Baidu Tongji', 'analytics', ['hm.baidu.com'], ['_hmt']],
];

const MULTI_PART_SUFFIXES = new Set(['co.uk', 'org.uk', 'ac.uk', 'com.au', 'net.au', 'co.jp', 'ne.jp', 'or.jp',
  'com.tw', 'org.tw', 'com.cn', 'com.hk', 'co.kr', 'com.br', 'co.in', 'co.nz', 'com.sg', 'github.io']);

/** Approximate registrable domain (eTLD+1) without the full Public Suffix List. */
export function siteOf(host) {
  const parts = host.toLowerCase().replace(/\.$/, '').split('.');
  if (parts.length <= 2) return parts.join('.');
  const last2 = parts.slice(-2).join('.');
  return MULTI_PART_SUFFIXES.has(last2) ? parts.slice(-3).join('.') : last2;
}

/**
 * Heuristic: a host is likely run by the same company when its registrable name contains the page's brand
 * label (or vice versa), e.g. m.media-amazon.com on amazon.com, i5.walmartimages.com on walmart.com.
 */
export function sameOwner(host, pageHost) {
  const a = siteOf(host).split('.')[0].toLowerCase();
  const b = siteOf(pageHost).split('.')[0].toLowerCase();
  if (!a || !b) return false;
  if (a === b) return true;
  return (b.length >= 5 && a.includes(b)) || (a.length >= 5 && b.includes(a));
}

function hostAndPath(url) {
  try {
    const u = new URL(url);
    return { host: u.hostname.toLowerCase(), hp: (u.hostname + u.pathname).toLowerCase() };
  } catch {
    return null;
  }
}

function matchesSuffix(hp, host, suffix) {
  if (suffix.includes('/')) return hp.startsWith(suffix) || hp.includes('.' + suffix);
  return host === suffix || host.endsWith('.' + suffix);
}

/**
 * @param {{url:string, scripts?:{src?:string, inline?:string}[], resources?:string[]}} snap
 * @returns {{trackers:{name,category,evidence:string[]}[], thirdPartyHosts:string[], counts:{known:number, thirdPartyHosts:number, byCategory:Record<string, number>}}}
 */
export function analyzeTrackers(snap) {
  const page = hostAndPath(snap.url);
  const pageSite = page ? siteOf(page.host) : '';
  const urls = [...new Set([...(snap.scripts || []).map(s => s.src).filter(Boolean), ...(snap.resources || [])])];
  const inline = (snap.scripts || []).map(s => s.inline || '').join('\n');

  const found = new Map();
  const add = (name, category, ev) => {
    if (!found.has(name)) found.set(name, { name, category, evidence: [] });
    const f = found.get(name);
    ev = redactEmbeddedIp(ev);
    if (!f.evidence.includes(ev) && f.evidence.length < 5) f.evidence.push(ev);
  };

  const thirdParty = new Set();
  for (const url of urls) {
    const p = hostAndPath(url);
    if (!p || !/^https?:/.test(url)) continue;
    if (siteOf(p.host) !== pageSite && !(page && sameOwner(p.host, page.host))) thirdParty.add(p.host);
    for (const [name, cat, suffixes] of TRACKERS) {
      if (suffixes.some(s => matchesSuffix(p.hp, p.host, s))) add(name, cat, p.host);
    }
  }
  for (const [name, cat, , sigs] of TRACKERS) {
    for (const sig of sigs) if (inline.includes(sig)) add(name, cat, `inline: ${sig}`);
  }

  const trackers = [...found.values()].sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
  const byCat = {};
  for (const t of trackers) byCat[t.category] = (byCat[t.category] || 0) + 1;
  return {
    trackers,
    thirdPartyHosts: [...new Set([...thirdParty].map(redactEmbeddedIp))].sort(),
    counts: { known: trackers.length, thirdPartyHosts: thirdParty.size, byCategory: byCat },
  };
}
