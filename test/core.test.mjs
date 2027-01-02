import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { tokenize, keywords, summarize, readability, entities, cjkRatio } from '../src/lib/text.js';
import { analyzeTrackers, siteOf } from '../src/lib/trackers.js';
import { toCsv, tableToMarkdown, snapshotToMarkdown, escapeHtml } from '../src/lib/format.js';
import { buildPageReport } from '../src/lib/report.js';
import { renderReport, exportHtml } from '../src/lib/render.js';
import { REPORT_CSS } from '../src/lib/report-css.js';
import { scan } from '../scripts/check-no-network.mjs';
import { checkManifest } from '../scripts/check-manifest.mjs';

const EN = `Solar panels convert sunlight into electricity using photovoltaic cells. The cost of solar panels has fallen
by more than eighty percent over the last decade. Homeowners install solar panels to reduce electricity bills.
Battery storage lets homeowners use solar electricity at night. Grid operators worry about solar variability during
cloudy days. Policy incentives in many countries made solar panels cheaper for families. The weather was nice today.
Installers recommend checking roof orientation before buying solar panels for a house.`;

const ZH = `太陽能板利用光電效應將陽光轉換為電力。過去十年太陽能板的成本下降了八成以上。許多家庭安裝太陽能板以降低電費。
儲能電池讓家庭在夜間也能使用太陽能電力。電網業者擔心陰天時太陽能發電的不穩定。`;

// --- text ---------------------------------------------------------------
test('summary returns only sentences that exist verbatim in the page (no generation)', () => {
  const s = summarize(EN, 3);
  assert.ok(s.length > 0 && s.length <= 3);
  const flat = EN.replace(/\s+/g, ' ');
  for (const x of s) assert.ok(flat.includes(x.replace(/\s+/g, ' ')), `not verbatim: ${x}`);
});

test('summary prefers on-topic sentences over the off-topic one', () => {
  assert.ok(!summarize(EN, 3).some(x => x.includes('weather')));
});

test('summary on empty / tiny text is empty, not a crash', () => {
  assert.deepEqual(summarize(''), []);
  assert.deepEqual(summarize('Hi.'), []);
});

test('keywords surface the topic, bigram included', () => {
  const k = keywords(EN).map(x => x.term);
  assert.ok(k.includes('solar panels'), k.join(','));
  assert.ok(!k.includes('the'));
});

test('CJK: tokenizer splits words and summary works', () => {
  assert.ok(cjkRatio(ZH) > 0.9);
  const toks = tokenize(ZH);
  assert.ok(toks.some(t => t.includes('太陽')), toks.slice(0, 20).join('|'));
  assert.ok(summarize(ZH, 2).length > 0);
  const r = readability(ZH);
  assert.equal(r.script, 'cjk');
  assert.ok(r.characters > 50);
});

test('readability: English stats are in range', () => {
  const r = readability(EN);
  assert.equal(r.script, 'latin');
  assert.ok(r.words > 60 && r.fleschReadingEase >= 0 && r.fleschReadingEase <= 100);
});

test('entities: dates, prices, emails, phones; no false phone from a year', () => {
  const e = entities('Launch 2026-12-07 or Dec 7, 2026 at $1,299.99 and NT$500. Mail a@b.co, call +1 415-555-0100. In 2026 we grew.');
  assert.ok(e.dates.includes('2026-12-07') && e.dates.includes('Dec 7, 2026'));
  assert.ok(e.prices.includes('$1,299.99') && e.prices.includes('NT$500'));
  assert.deepEqual(e.emails, ['a@b.co']);
  assert.equal(e.phones.length, 1);
});

// --- trackers -------------------------------------------------------------
const snapWith = (scripts, resources = [], url = 'https://news.example.com/a') => ({ url, scripts, resources });

test('trackers: planted GA script and Meta pixel inline are detected', () => {
  const r = analyzeTrackers(snapWith(
    [{ src: 'https://www.googletagmanager.com/gtag/js?id=G-1' }, { inline: "!function(f){...}; fbq('init','1');" }],
    ['https://www.google-analytics.com/g/collect?v=2'],
  ));
  const names = r.trackers.map(t => t.name);
  assert.ok(names.includes('Google Tag Manager') && names.includes('Google Analytics') && names.includes('Meta Pixel'), names.join(','));
});

test('trackers: clean page reports zero (negative control)', () => {
  const r = analyzeTrackers(snapWith([{ src: 'https://news.example.com/app.js' }, { inline: 'console.log(1)' }], ['https://cdn.news.example.com/x.png']));
  assert.equal(r.counts.known, 0);
  assert.equal(r.counts.thirdPartyHosts, 0); // same site subdomain is first party
});

test('trackers: look-alike host does not match by substring', () => {
  const r = analyzeTrackers(snapWith([{ src: 'https://notgoogle-analytics.com.evil.test/x.js' }]));
  assert.equal(r.counts.known, 0);
  assert.equal(r.counts.thirdPartyHosts, 1);
});

test('siteOf handles multi-part suffixes', () => {
  assert.equal(siteOf('www.bbc.co.uk'), 'bbc.co.uk');
  assert.equal(siteOf('a.b.example.com'), 'example.com');
});





// --- format / render ------------------------------------------------------
test('CSV quotes and neutralizes formula injection', () => {
  const csv = toCsv([['a', 'b,c'], ['=SUM(A1)', 'say "hi"']]);
  assert.equal(csv, 'a,"b,c"\r\n\'=SUM(A1),"say ""hi"""\r\n');
});

test('Markdown table escapes pipes and pads ragged rows', () => {
  assert.equal(tableToMarkdown([['a', 'b'], ['x|y']]), '| a | b |\n| --- | --- |\n| x\\|y |  |');
});

test('render escapes hostile page content (planted <script>)', () => {
  const snap = {
    url: 'https://ex.com/"><script>alert(1)</script>', title: '<img src=x onerror=alert(1)>',
    text: EN, blocks: [], headings: [{ level: 2, text: '<script>x</script>', id: '"onmouseover="a', index: 0 }],
    tables: [{ caption: '<b>c</b>', rows: [['<script>', 'b'], ['1', '2']] }], links: [], scripts: [], resources: [],
  };
  const r = buildPageReport(snap);
  for (const html of [renderReport(r, { interactive: true }), exportHtml(r, REPORT_CSS)]) {
    assert.ok(!/<script/i.test(html), 'raw <script> leaked');
    assert.ok(!/<img src=x/i.test(html), 'raw <img> leaked');
    assert.ok(!/data-id=""onmouseover/.test(html), 'attribute breakout');
  }
});

test('exported HTML is self-contained: no script tags, no remote resources', () => {
  const r = buildPageReport({ url: 'https://ex.com', title: 'T', text: EN, blocks: [], headings: [], tables: [], links: [], scripts: [], resources: [] });
  const html = exportHtml(r, REPORT_CSS);
  assert.ok(!/<script/i.test(html));
  assert.ok(!/(src|href)=["']https?:\/\/(?!ex\.com)/.test(html.replace(/<a [^>]*>/g, '')));
  assert.ok(html.includes("default-src 'none'"));
});

test('page report warns on empty pages instead of failing', () => {
  const r = buildPageReport({ url: 'https://ex.com', title: '', text: '', blocks: [], headings: [], tables: [], links: [], scripts: [], resources: [] });
  assert.equal(r.warnings.length, 1);
  assert.ok(!r.warnings.some(w => /headings/.test(w)), 'no-headings note removed (adds no value)');
  assert.doesNotThrow(() => renderReport(r));
});

test('snapshotToMarkdown keeps structure', () => {
  const md = snapshotToMarkdown({ url: 'https://ex.com', title: 'T', blocks: [{ tag: 'h2', text: 'Sec' }, { tag: 'p', text: 'Para' }, { tag: 'li', text: 'item' }], tables: [] });
  assert.ok(md.includes('### Sec') && md.includes('Para') && md.includes('- item'));
});


test('escapeHtml covers quotes', () => {
  assert.equal(escapeHtml(`<a href="x" title='y'>&`), '&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;&amp;');
});

// --- guards (with planted controls) ---------------------------------------
test('no-network check: real src passes, planted beacon fails', () => {
  assert.deepEqual(scan('src'), []);
  const dir = mkdtempSync(join(tmpdir(), 'dnc-'));
  mkdirSync(join(dir, 'x'));
  writeFileSync(join(dir, 'x', 'bad.js'), "navigator.sendBeacon('https://t.example', d);\nfetch('https://x');\n");
  writeFileSync(join(dir, 'bad.html'), '<script src="https://cdn.example/a.js"></script>');
  const hits = scan(dir);
  assert.equal(hits.length, 3, hits.join('\n'));
});

test('manifest check: real manifest passes, planted host permission fails', async () => {
  const { readFileSync } = await import('node:fs');
  const m = JSON.parse(readFileSync('manifest.json', 'utf8'));
  const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
  assert.deepEqual(checkManifest(m, pkg), []);
  const bad = { ...m, host_permissions: ['<all_urls>'], permissions: [...m.permissions, 'history'] };
  assert.equal(checkManifest(bad, { ...pkg, dependencies: { lodash: '1' } }).length, 3);
});

test('trackers: real-page regression (The Verge script hosts, 2026-12-07)', () => {
  const hosts = ['cdn.hadronid.net', 'launchpad.privacymanager.io', 'ml314.com', 'a.ad.gt', 'connect.facebook.net', 'static.ads-twitter.com',
    'cdn.parsely.com', 'sb.scorecardresearch.com', 'www.googletagmanager.com', 'c.amazon-adsystem.com', 'www.googletagservices.com',
    'pub.doubleverify.com', 'securepubads.g.doubleclick.net', 'btloader.com', 'micro.rubiconproject.com', 'static.criteo.net',
    'cdn-ima.33across.com', 'cdn.permutive.app', 'ak.sail-horizon.com', 'www.theverge.com', 'cdn.cookielaw.org',
    'ups.analytics.yahoo.com', 'api.sail-track.com', 'vtrk.dv.tech', 'cdn.concert.io'];
  const r = analyzeTrackers({ url: 'https://www.theverge.com/', scripts: hosts.map(h => ({ src: `https://${h}/x.js` })), resources: [] });
  assert.ok(r.counts.known >= 19, `${r.counts.known}: ${r.trackers.map(t => t.name).join(', ')}`);
  assert.ok(!r.trackers.some(t => t.evidence.includes('www.theverge.com')));
});

test('real-page regression: zh Wikipedia citation markers do not split sentences; CJK bigrams shown unspaced', async () => {
  const { stripRefs } = await import('../src/lib/text.js');
  const zh = stripRefs('太陽能（英語：Solar energy），是指來自太陽輻射出的光和熱被不斷發展的一系列技術所利用的一種能量，如太陽熱能集熱器。[1][2]\n有源的例子有太陽能光電及光熱轉換，使用電力機械設備作太陽能收集，因此稱為有源。無源的例子是建築物引入太陽光作照明，運作無需外部能源，因此稱為無源。無源設計依靠建築物本身。');
  assert.ok(!summarize(zh, 3).some(x => x.endsWith('[')));
  assert.ok(!keywords(zh).some(k => / /.test(k.term) && /[一-鿿]/.test(k.term)), JSON.stringify(keywords(zh)));
  assert.equal(stripRefs('Fact.[12] More[a] text[citation needed].'), 'Fact. More text.');
});

// --- network / AI calls (v0.2) ----------------------------------------------
import { analyzeNetwork, mergeRequests, maskKey, cspConnectSrc } from '../src/lib/network.js';

const R = (url, type = 'fetch', start = 1) => ({ url, type, start, status: 200 });

test('network: planted direct OpenAI + Anthropic calls are flagged as direct AI calls', () => {
  const n = analyzeNetwork({ url: 'https://app.example.com/', requests: [
    R('https://api.openai.com/v1/chat/completions'), R('https://api.anthropic.com/v1/messages', 'fetch', 2),
    R('https://myres.openai.azure.com/openai/deployments/x', 'xmlhttprequest', 3), R('https://app.example.com/api/me', 'fetch', 4)] });
  const names = n.ai.filter(a => a.kind === 'direct AI API call').map(a => a.name);
  assert.deepEqual(names.sort(), ['Anthropic', 'Azure OpenAI', 'OpenAI']);
  assert.equal(n.counts.scripted, 4);
  assert.equal(n.counts.thirdPartyHosts, 3);
});

test('network: negative controls — openai.com marketing link and look-alike hosts are NOT AI calls', () => {
  const n = analyzeNetwork({ url: 'https://blog.example.com/', requests: [
    R('https://openai.com/blog', 'link'), R('https://api.openai.com.evil.test/x'), R('https://notapi-openai.com/x')] });
  assert.equal(n.ai.length, 0, JSON.stringify(n.ai));
});

test('network: Bedrock regex and AI chat widget detection', () => {
  const n = analyzeNetwork({ url: 'https://shop.example.com/', requests: [R('https://bedrock-runtime.us-east-1.amazonaws.com/model/x/invoke')],
    scripts: [{ src: 'https://widget.intercom.io/widget/abc' }] });
  assert.ok(n.ai.some(a => a.name === 'AWS Bedrock' && a.kind === 'direct AI API call'));
  assert.ok(n.ai.some(a => a.name.startsWith('Intercom') && a.kind === 'AI chat widget'));
});

test('network: exposed keys are detected but never rendered in full', async () => {
  const key = 'sk-proj-' + 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4';
  const ant = 'sk-ant-api03-' + 'Z9y8X7w6V5u4T3s2R1q0P9o8N7m6';
  const n = analyzeNetwork({ url: 'https://x.example/', requests: [],
    scripts: [{ inline: `const c = new OpenAI({apiKey:"${key}", dangerouslyAllowBrowser:true}); const a="${ant}";` }] });
  assert.equal(n.exposedKeys.length, 2, JSON.stringify(n.exposedKeys));
  assert.ok(n.aiSignals.some(s => s.includes('browser')));
  const { networkBlock } = await import('../src/lib/render.js');
  const html = networkBlock(n) + JSON.stringify(n);
  assert.ok(!html.includes(key) && !html.includes(ant), 'full key leaked');
  assert.ok(maskKey(key).startsWith('sk-pro') && maskKey(key).includes('…'));
});

test('network: no false key on a clean page (negative control)', () => {
  const n = analyzeNetwork({ url: 'https://x.example/', requests: [], scripts: [{ inline: 'const task = "sk-8"; const desk = "risk-assessment-for-something-long";' }] });
  assert.equal(n.exposedKeys.length, 0, JSON.stringify(n.exposedKeys));
});

test('network: 250-entry buffer warning fires at the limit, not below', () => {
  const mk = k => Array.from({ length: k }, (_, i) => R(`https://cdn.example.com/${i}.js`, 'script', i));
  assert.equal(analyzeNetwork({ url: 'https://example.com', requests: mk(249) }).possiblyTruncated, false);
  assert.equal(analyzeNetwork({ url: 'https://example.com', requests: mk(250) }).possiblyTruncated, true);
});

test('network: meta CSP connect-src and preconnect hints are reported as declared destinations', () => {
  assert.deepEqual(cspConnectSrc("default-src 'self'; connect-src 'self' https://api.x.com wss://rt.x.com; img-src *"), ["'self'", 'https://api.x.com', 'wss://rt.x.com']);
  const n = analyzeNetwork({ url: 'https://x.com', requests: [], metaCsp: "connect-src https://api.x.com", hints: ['https://fonts.gstatic.com/', 'https://api.x.com'] });
  assert.deepEqual(n.declaredConnectSrc, ['https://api.x.com']);
  assert.deepEqual(n.preconnectHosts, ['api.x.com', 'fonts.gstatic.com']);
});

test('network: live-watch merge de-duplicates by url+start', () => {
  const a = [R('https://a.com/1', 'fetch', 10)];
  const m = mergeRequests(a, [R('https://a.com/1', 'fetch', 10), R('https://a.com/1', 'fetch', 20)]);
  assert.equal(m.length, 2);
});

test('page report includes network section and renders it (interactive + export)', () => {
  const r = buildPageReport({ url: 'https://app.example.com/', title: 'T', text: EN, blocks: [], headings: [], tables: [], links: [], scripts: [], resources: [],
    requests: [R('https://api.openai.com/v1/responses')] });
  assert.equal(r.data.network.ai[0].name, 'OpenAI');
  const html = renderReport(r, { interactive: true });
  assert.ok(html.includes('Direct AI calls') && html.includes('data-act="watch"'));
  assert.ok(!exportHtml(r, REPORT_CSS).includes('data-act="watch"'));
});

// --- suspicious signals (v0.3); fixtures are synthetic reproductions of patterns seen in operator samples ---
import { analyzeSignals, isLocalHost, titleDomainMismatch, popupFinding } from '../src/lib/signals.js';
const base = (over = {}) => ({ url: 'https://site.example.com/', title: 'Site', requests: [], links: [], forms: [], iframes: [], scripts: [], markers: [], blank: { total: 0, noOpener: 0 }, metaRefresh: [], ...over });
const titles = s => s.findings.map(f => f.title);

test('signals: clean page has no medium/high findings (negative control)', () => {
  const s = analyzeSignals(base({ forms: [{ action: 'https://site.example.com/login', method: 'post', hasPassword: true }],
    links: [{ href: 'https://site.example.com/a' }, { href: 'https://other.org/?q=1' }], scripts: [{ src: 'https://site.example.com/app.js', integrity: false }] }));
  assert.equal(s.counts.high + s.counts.medium, 0, titles(s).join('; '));
});

test('signals: public page probing 127.0.0.1 / LAN is high (seen: dmhy → 127.0.0.1)', () => {
  const s = analyzeSignals(base({ requests: [{ url: 'http://127.0.0.1:28317/ping' }, { url: 'http://192.168.1.1/' }] }));
  assert.equal(s.findings[0].severity, 'high');
  assert.deepEqual(s.findings[0].evidence, ['127.0.0.1', '192.168.1.1']);
  assert.ok(isLocalHost('[::1]') && isLocalHost('printer.local') && !isLocalHost('172.32.0.1') && !isLocalHost('8.8.8.8'));
  // a localhost page talking to localhost is a developer, not a probe
  assert.equal(analyzeSignals(base({ url: 'http://localhost:3000/', requests: [{ url: 'http://127.0.0.1:3000/api' }] })).counts.high, 0);
});

test('signals: title naming another domain (seen: XVIDEOS.COM title on xvideos3.com); same-domain title is fine', () => {
  assert.deepEqual(titleDomainMismatch('Free Videos - XVIDEOS.COM', 'https://www.xvideos3.com/'), ['xvideos.com']);
  assert.deepEqual(titleDomainMismatch('Example.com — Home', 'https://www.example.com/'), []);
  assert.deepEqual(titleDomainMismatch('GitHub - user/repo', 'https://github.com/user/repo'), []);
});

test('signals: cross-site password form is high; insecure page with password is high', () => {
  const s = analyzeSignals(base({ forms: [{ action: 'https://collect.evil.test/p.php', method: 'post', hasPassword: true }] }));
  assert.ok(s.findings.some(f => f.severity === 'high' && f.title.startsWith('Password form')));
  const s2 = analyzeSignals(base({ url: 'http://bank.example/', forms: [{ action: 'http://bank.example/login', method: 'post', hasPassword: true }] }));
  assert.ok(titles(s2).includes('Password field on an unencrypted page'));
});

test('signals: pop-under markers, ad redirects, affiliate tags, wrapped downloads (seen: xvideos3, dmhy)', () => {
  const s = analyzeSignals(base({
    markers: ['.ignore-popunder'],
    links: [
      { href: 'https://s.ads.test/v1/d.php?z=5577648&sub3=3' },
      { href: 'https://chat.test/?ref_id=303d92cf' },
      ...Array.from({ length: 5 }, (_, i) => ({ href: `https://wrap.test/i9l0/magnet%3A%3Fxt%3Durn%3Abtih%3A${i}` })),
    ] }));
  const t = titles(s);
  for (const x of ['Pop-under code markers in the page', 'Links that go through ad redirects', 'Affiliate / referral links', 'Download links wrapped by another service']) assert.ok(t.includes(x), x + ' missing: ' + t.join('; '));
});

test('signals: wrapped-link rule needs ≥3 links (a single share link is not flagged)', () => {
  const s = analyzeSignals(base({ links: [{ href: 'https://twitter.com/intent/tweet?url=https%3A%2F%2Fsite.example.com' }] }));
  assert.ok(!titles(s).includes('Download links wrapped by another service'));
});

test('signals: hidden and unsandboxed third-party frames (seen: wnacg ad frames)', () => {
  const s = analyzeSignals(base({ iframes: [
    { src: 'https://t.nettrck.test/s1/x', sandbox: false, w: 0, h: 0 },
    { src: 'https://cdn.creative.test/728x90.html?targetUrl=https%3A%2F%2Fx', sandbox: false, w: 728, h: 90 },
    { src: 'https://site.example.com/embed', sandbox: false, w: 300, h: 200 }] }));
  assert.ok(titles(s).includes('Hidden third-party frames'));
  const u = s.findings.find(f => f.title.startsWith('Third-party frames without'));
  assert.deepEqual(u.evidence, ['cdn.creative.test']);
});

test('signals: meta refresh redirect, mixed content, noopener, SRI notes', () => {
  const s = analyzeSignals(base({ metaRefresh: ['0;url=https://elsewhere.test'], requests: [{ url: 'http://img.test/a.png' }],
    blank: { total: 12, noOpener: 12 }, scripts: [{ src: 'https://cdn.test/lib.js', integrity: false }, { src: 'https://cdn2.test/lib.js', integrity: true }] }));
  const t = titles(s);
  assert.ok(t.includes('Automatic redirect') && t.includes('Insecure content on a secure page') && t.includes('New-tab links without noopener'));
  assert.deepEqual(s.findings.find(f => f.title.startsWith('Third-party scripts')).evidence, ['cdn.test']);
});

test('signals: popup finding is medium and worded as unproven', () => {
  const f = popupFinding(2);
  assert.equal(f.severity, 'medium');
  assert.ok(f.detail.includes('If you did not open them yourself'));
});

test('trackers: HAR regression (operator captures 2026-12-07) — newly listed hosts are known', () => {
  const hosts = ['s10.histats.com', 'static.cloudflareinsights.com', 'ads.adxadserv.com', 'static.adxadserv.com', 'a.pemsrv.com', 'platform.pubadx.one'];
  const r = analyzeTrackers({ url: 'https://page.example/', scripts: [], resources: hosts.map(h => `https://${h}/x`) });
  assert.equal(r.counts.known, 5, r.trackers.map(t => t.name).join(', '));
});

test('render: signals section escapes evidence and appears in export', () => {
  const r = buildPageReport({ ...base({ title: '<b>x</b> EVIL.COM', markers: ['.<img src=x onerror=1>'] }), text: EN, blocks: [], headings: [], tables: [], resources: [] });
  const html = exportHtml(r, REPORT_CSS);
  assert.ok(html.includes('Suspicious signals') && !html.includes('<img src=x'));
});

test('signals: e2e regressions — direct magnet links and share buttons are NOT wrapped downloads; local probe not double-counted', () => {
  const nyaa = analyzeSignals(base({ links: Array.from({ length: 20 }, (_, i) => ({ href: `magnet:?xt=urn:btih:${i}` })) }));
  assert.ok(!titles(nyaa).includes('Download links wrapped by another service'));
  const share = analyzeSignals(base({ links: ['https://www.facebook.com/sharer/sharer.php?u=https%3A%2F%2Fsite.example.com', 'https://twitter.com/intent/tweet?url=https%3A%2F%2Fsite.example.com',
    'https://www.linkedin.com/shareArticle?url=https%3A%2F%2Fsite.example.com', 'https://www.reddit.com/submit?url=https%3A%2F%2Fsite.example.com'].map(href => ({ href })) }));
  assert.ok(!titles(share).includes('Download links wrapped by another service'), titles(share).join('; '));
  const probe = analyzeSignals(base({ requests: [{ url: 'http://127.0.0.1:28317/x' }] }));
  assert.ok(!titles(probe).includes('Insecure content on a secure page'));
});

test('signals: script-injected ad frames found from the request log (seen: wnacg)', () => {
  const s = analyzeSignals(base({ requests: [
    { url: 'https://t.nettrck.test/s1/ebaab301?externalId=59caa', type: 'iframe' },
    { url: 'https://cdn.creative.test/files/21568/728x90.html?targetUrl=https%3A%2F%2Ft.path.test', type: 'iframe' },
    { url: 'https://site.example.com/embed?externalId=1', type: 'iframe' }] }));
  const f = s.findings.find(x => x.title === 'Ad frames loaded through click redirects');
  assert.ok(f && f.evidence.length === 2, JSON.stringify(f));
});

test('trackers: HAR regression (operator ad-heavy captures 2026-12-07) — added vendors are known', () => {
  const hosts = ['ssb-global.smartadserver.com', 'rp.liadm.com', 'id5-sync.com', 'tlx.3lift.com', 'cdn.confiant-integrations.net', 'tagan.adlightning.com',
    'cdn.getblueshift.com', 'cdn.sift.com', 'c.riskified.com', 'avivid.likr.tw', 'auto-load-balancer.likr.com.tw', 'tmz.disqus.com'];
  const r = analyzeTrackers({ url: 'https://news.example/', scripts: [], resources: hosts.map(h => `https://${h}/x`) });
  assert.equal(r.counts.known, 11, r.trackers.map(t => t.name).join(', '));
});

test('signals: legit header-bidding ad frames do not trigger ad-redirect frame rule (seen: slickdeals)', () => {
  const s = analyzeSignals(base({ requests: ['https://acdn.adnxs.com/dmp/async_usersync.html', 'https://u.openx.net/w/1.0/pd?ph=1', 'https://eus.rubiconproject.com/usync.html',
    'https://ads.pubmatic.com/AdServer/js/user_sync.html?p=1', 'https://gum.criteo.com/syncframe?topUrl=slickdeals.net'].map(url => ({ url, type: 'iframe' })) }));
  assert.equal(s.counts.high + s.counts.medium, 0, titles(s).join('; '));
});

test('signals: WalletConnect noted at info level (seen: chinatimes)', () => {
  const s = analyzeSignals(base({ requests: [{ url: 'https://explorer-api.walletconnect.com/v3/wallets' }, { url: 'https://verify.walletconnect.com/x', type: 'iframe' }] }));
  const f = s.findings.find(x => x.title.startsWith('Crypto wallet'));
  assert.ok(f && f.severity === 'info');
  assert.equal(analyzeSignals(base({ requests: [{ url: 'https://notwalletconnect.com.evil.test/x' }] })).findings.filter(x => x.title.startsWith('Crypto')).length, 0);
});

test('sameOwner: store CDNs count as first party; short/unrelated names do not (seen: commerce captures)', async () => {
  const { sameOwner } = await import('../src/lib/trackers.js');
  for (const [h, p] of [['m.media-amazon.com', 'www.amazon.com'], ['i5.walmartimages.com', 'www.walmart.com'], ['c1.neweggimages.com', 'www.newegg.com'],
    ['shopify-assets.shopifycdn.com', 'www.shopify.com'], ['ensighten.bhphoto.com', 'www.bhphotovideo.com']]) assert.ok(sameOwner(h, p), `${h} on ${p}`);
  for (const [h, p] of [['pisces.bbystatic.com', 'www.bestbuy.com'], ['cdn.ab.com', 'www.abc.com'], ['google-analytics.com', 'www.amazon.com'], ['px-cloud.net', 'www.walmart.com']]) assert.ok(!sameOwner(h, p), `${h} on ${p}`);
  const n = analyzeNetwork({ url: 'https://www.walmart.com/', requests: [R('https://i5.walmartimages.com/a.jpg', 'img'), R('https://collector-x.px-cloud.net/api', 'xmlhttprequest', 2)] });
  assert.equal(n.counts.thirdPartyHosts, 1);
});

test('trackers: HAR regression (operator commerce captures 2026-12-07) — fingerprinting & monitoring vendors known', () => {
  const hosts = ['collector-pxu6b0qd2s.px-cloud.net', '07c0aec6173f.cdn4.forter.com', 'bf26528hhp.bf.dynatrace.com', 'beacon.speedcurve.com', 'nexus.ensighten.com'];
  const r = analyzeTrackers({ url: 'https://shop.example/', scripts: [], resources: hosts.map(h => `https://${h}/x`) });
  assert.equal(r.counts.known, 5);
  assert.ok(r.trackers.filter(t => /fingerprinting/.test(t.category)).length === 2);
});

// --- privacy of our own reports (seen: bank captures, CDN host embedding the visitor's public IP) ---
test('reports never contain an IP embedded in a CDN host name; IP literals are kept as evidence', async () => {
  const { redactEmbeddedIp } = await import('../src/lib/format.js');
  const leaky = '203-0-113-55_s-198-51-100-7_ts-1796707335-clienttons-s.akamaihd.net'; // RFC 5737 documentation IPs
  assert.ok(!/203-0-113-55|198-51-100-7/.test(redactEmbeddedIp(leaky)), redactEmbeddedIp(leaky));
  assert.equal(redactEmbeddedIp('127.0.0.1'), '127.0.0.1');
  assert.equal(redactEmbeddedIp('192.168.1.1'), '192.168.1.1');
  assert.equal(redactEmbeddedIp('cdn3.optimizely.com'), 'cdn3.optimizely.com');
  assert.equal(redactEmbeddedIp('a27988430061.cdn.optimizely.com'), 'a27988430061.cdn.optimizely.com');
  const snap = { url: 'https://bank.example/', title: 'Bank', text: EN, blocks: [], headings: [], tables: [], scripts: [], forms: [], iframes: [], markers: [], blank: { total: 0, noOpener: 0 }, metaRefresh: [],
    links: [{ href: `https://${leaky}/x` }], requests: [R(`https://${leaky}/beacon`, 'beacon')], resources: [`https://${leaky}/beacon`] };
  const r = buildPageReport(snap);
  const all = JSON.stringify(r) + exportHtml(r, REPORT_CSS) + renderReport(r, { interactive: true });
  assert.ok(!all.includes('203-0-113-55'), 'IP leaked into report');
});

test('trackers: HAR regression (operator bank captures 2026-12-07, host names only) — added vendors known', () => {
  const hosts = ['c.clicktale.net', 'srm.bf.contentsquare.net', 'tags.tiqcdn.com', 'd.agkn.com', 'cm.everesttech.net', 'cdn3.optimizely.com',
    'capitalone-resources.digital-cloud.medallia.com', 'siteintercept.qualtrics.com', 'c.go-mpulse.net', 'pixels.spotify.com', 'live.rezync.com', 'js.ipredictive.com'];
  const r = analyzeTrackers({ url: 'https://bank.example/', scripts: [], resources: hosts.map(h => `https://${h}/`) });
  assert.equal(r.counts.known, 11, r.trackers.map(t => t.name).join(', '));
  assert.ok(r.trackers.some(t => t.category === 'session replay'));
});

// --- AI detection v0.4 + scorecard ---------------------------------------
import { scorePage } from '../src/lib/score.js';
const RQ = (url, type = 'fetch') => ({ url, type, start: 1 });

test('AI: page that is itself an AI product is named (claude.ai, chatgpt.com); look-alike is not', () => {
  assert.equal(analyzeNetwork({ url: 'https://claude.ai/new', requests: [] }).aiSite, 'Claude (Anthropic)');
  assert.equal(analyzeNetwork({ url: 'https://chatgpt.com/', requests: [] }).aiSite, 'ChatGPT / OpenAI');
  assert.equal(analyzeNetwork({ url: 'https://notclaude.ai/', requests: [] }).aiSite, null);
});

test('AI: first-party model endpoints flagged by path; ordinary API paths are not', () => {
  const n = analyzeNetwork({ url: 'https://shop.example.com/', requests: [
    RQ('https://shop.example.com/proxy/v1/chat/completions'), RQ('https://claude.ai/api/organizations/abc/chat_conversations/x/completion'),
    RQ('https://shop.example.com/api/genai/answer'), RQ('https://shop.example.com/api/cart'), RQ('https://shop.example.com/v1/messages', 'img')] });
  const looks = n.ai.filter(a => a.kind === 'AI-looking endpoint').map(a => a.name);
  assert.equal(looks.length, 3);
  assert.ok(!n.ai.some(a => a.evidence.some(x => x.includes('/api/cart'))));
});

test('scorecard: clean page all green; trackers yellow; high signal red', () => {
  const clean = buildPageReport({ url: 'https://example.com/', title: 'x', text: 'Hello world.', headings: [], tables: [], links: [], images: [], scripts: [], requests: [] });
  const s0 = scorePage(clean.data);
  assert.equal(s0.overall, 'green');
  const d = structuredClone(clean.data);
  d.privacy.counts.known = 3;
  assert.equal(scorePage(d).cats.find(c => c.label === 'Trackers').level, 'yellow');
  d.signals.counts.high = 1;
  assert.equal(scorePage(d).overall, 'red');
  assert.match(renderReport(clean, {}), /class="score score-green"/);
});

test('network: AI site own chat calls detected, ids redacted (seen: claude.ai, live)', () => {
  const org = '1f2e3d4c-5b6a-4789-8abc-def012345678', conv = '20c56ea6-4b97-4641-8f6f-1032574360ca';
  const n = analyzeNetwork({ url: `https://claude.ai/chat/${conv}`, requests: [R(`https://claude.ai/api/organizations/${org}/chat_conversations/${conv}/completion`, 'fetch')] });
  const f = n.ai.find(a => a.name === 'Claude chat message sent');
  assert.ok(f, JSON.stringify(n.ai));
  assert.ok(!JSON.stringify(n).includes(org) || !JSON.stringify(n.ai).includes(org));
  assert.ok(!JSON.stringify(n.ai).includes(conv));
  assert.ok(analyzeNetwork({ url: 'https://news.example/', requests: [R('https://news.example/api/comments/completion', 'fetch')] }).ai.length === 0);
});

test('network: on claude.ai, api.anthropic.com is the site\'s own service, not a direct call (seen: live)', () => {
  const n = analyzeNetwork({ url: 'https://claude.ai/chat/x', requests: [R('https://api.anthropic.com/x', 'fetch')] });
  assert.equal(n.ai.filter(a => a.kind === 'direct AI API call').length, 0);
  assert.ok(n.ai.some(a => a.kind === "AI site's own service"));
  assert.equal(analyzeNetwork({ url: 'https://shop.example/', requests: [R('https://api.anthropic.com/v1/messages', 'fetch')] }).ai.filter(a => a.kind === 'direct AI API call').length, 1);
});

test('network: in-browser model downloads detected (seen: chat.webllm.ai, live)', () => {
  const n = analyzeNetwork({ url: 'https://chat.webllm.ai/', requests: [
    R('https://huggingface.co/mlc-ai/Llama-3.2-1B-Instruct-q4f32_1-MLC/resolve/main/params_shard_3.bin', 'fetch'),
    R('https://raw.githubusercontent.com/mlc-ai/binary-mlc-llm-libs/main/web-llm-models/v0_2_48/Llama-3.2-1B-Instruct-q4f32_1-ctx4k_cs1k-webgpu.wasm', 'fetch')] });
  const local = n.ai.filter(a => a.kind === 'in-browser AI model');
  assert.ok(local.length >= 2, JSON.stringify(n.ai));
  assert.equal(analyzeNetwork({ url: 'https://news.example/', requests: [R('https://news.example/app.wasm', 'script'), R('https://huggingface.co/papers', 'fetch')] })
    .ai.filter(a => a.kind === 'in-browser AI model').length, 0);
});

test('network: model cache names detected even when downloads ran in a worker', () => {
  const n = analyzeNetwork({ url: 'https://chat.webllm.ai/', requests: [], cacheNames: ['webllm/model', 'webllm/wasm', 'app-v3'] });
  assert.ok(n.ai.some(a => a.kind === 'in-browser AI model' && a.evidence.includes('cache: webllm/model')));
  assert.equal(analyzeNetwork({ url: 'https://x.example/', requests: [], cacheNames: ['workbox-precache-v2', 'images'] }).ai.length, 0);
});

// --- general in-browser / local AI detection (sites checked live 2026-12-07) ---
test('local AI engines: Ollama/LM Studio on localhost is medium + named, other local probes stay high', async () => {
  const { localAiEngine } = await import('../src/lib/network.js');
  assert.equal(localAiEngine('http://localhost:11434/api/chat'), 'Ollama');
  assert.equal(localAiEngine('http://127.0.0.1:1234/v1/chat/completions'), 'LM Studio');
  assert.equal(localAiEngine('http://localhost:3000/index.html'), null);
  assert.equal(localAiEngine('https://api.example.com:11434/api/chat'), null);
  const s = analyzeSignals(base({ url: 'https://openwebui.example/', requests: [{ url: 'http://localhost:11434/api/tags' }, { url: 'http://192.168.1.1/admin' }] }));
  assert.ok(s.findings.some(f => f.severity === 'medium' && /Ollama/.test(f.title)));
  const hi = s.findings.find(f => f.severity === 'high');
  assert.ok(hi && hi.evidence.includes('192.168.1.1') && !hi.evidence.includes('localhost'));
  const n = analyzeNetwork({ url: 'https://openwebui.example/', requests: [R('http://localhost:11434/api/chat', 'fetch')] });
  assert.ok(n.ai.some(a => a.kind === 'local AI engine' && a.name === 'Ollama'));
});

test('embedded AI demo frames (seen: Hugging Face Space wraps app in *.static.hf.space)', () => {
  const n = analyzeNetwork({ url: 'https://huggingface.co/spaces/webml-community/llama-3.2-webgpu', requests: [],
    iframes: [{ src: 'https://webml-community-llama-3-2-webgpu.static.hf.space/index.html' }, { src: 'https://www.youtube.com/embed/x' }] });
  const f = n.ai.filter(a => a.kind === 'embedded AI app');
  assert.equal(f.length, 1); assert.deepEqual(f[0].evidence, ['https://webml-community-llama-3-2-webgpu.static.hf.space']);
});

test('built-in browser AI calls come from the page probe; storage size reported with model caches (seen: chrome.dev demos, chat.webllm.ai 1453 MB)', () => {
  const n = analyzeNetwork({ url: 'https://chrome.dev/demo/', requests: [], aiProbe: { available: ['Summarizer', 'LanguageModel'], calls: { 'Summarizer (built-in browser AI)': 2 } } });
  assert.ok(n.ai.some(a => a.kind === 'built-in browser AI' && a.evidence[0].startsWith('2 calls')));
  assert.deepEqual(n.builtInAiAvailable, ['Summarizer', 'LanguageModel']);
  const w = analyzeNetwork({ url: 'https://chat.webllm.ai/', requests: [], cacheNames: ['webllm/model'], storageMB: 1453 });
  assert.ok(w.ai.some(a => a.name === 'stored on this device' && a.evidence[0] === '1,453 MB'));
  const plain = analyzeNetwork({ url: 'https://news.example/', requests: [], storageMB: 900 });
  assert.equal(plain.ai.length, 0, 'big storage alone is not AI');
});

test('wllama-style OPFS model storage detected by folder name', () => {
  const n = analyzeNetwork({ url: 'https://ghost.example/', requests: [], opfsNames: ['wllama_cache', 'notes'] });
  assert.ok(n.ai.some(a => a.kind === 'in-browser AI model' && a.evidence[0] === 'files: wllama_cache'));
  assert.equal(analyzeNetwork({ url: 'https://x.example/', requests: [], opfsNames: ['drafts', 'thumbnails'] }).ai.length, 0);
});

// --- obfuscated AI: one planted case per hiding technique ---
test('guard: opening a socket is caught even on an allow-marked line', async () => {
  const fs = await import('node:fs');
  const d = fs.mkdtempSync('/tmp/dnw-'); fs.writeFileSync(`${d}/x.js`, "const s = new WebSocket('wss://x'); // no-network-check: allow\n");
  assert.ok(scan(d).some(h => /opens a network connection/.test(h)));
});

test('obfuscation: disguised proxy streaming on first-party path -> remote AI via site server (likely/possible)', () => {
  const n = analyzeNetwork({ url: 'https://app.example/', requests: [
    { url: 'https://app.example/api/sync-state', type: 'fetch', start: 1, ct: 'text/event-stream', size: 8000, recv: 6400 }] });
  const k = n.aiKinds.find(x => /site's own server/.test(x.kind));
  assert.ok(k && k.confidence === 'possible', JSON.stringify(n.aiKinds));
  const quiet = analyzeNetwork({ url: 'https://app.example/', requests: [{ url: 'https://app.example/api/x', type: 'fetch', start: 1, ct: 'application/json', size: 900, recv: 40 }] });
  assert.equal(quiet.aiKinds.length, 0);
});

test('obfuscation: renamed/chunked model shards -> large-download clue; local engine behind custom domain -> Ollama-style API', () => {
  const shards = Array.from({ length: 6 }, (_, i) => ({ url: `https://cdn.game.example/textures/pack${i}.bin`, type: 'fetch', start: i, ct: 'application/octet-stream', size: 40e6, recv: 900 }));
  const n = analyzeNetwork({ url: 'https://game.example/', requests: shards });
  assert.ok(n.ai.some(a => a.kind === 'hidden-AI clue' && /240 MB/.test(a.name)));
  const imgs = analyzeNetwork({ url: 'https://photos.example/', requests: shards.map(s => ({ ...s, ct: 'image/jpeg' })) });
  assert.equal(imgs.ai.length, 0, 'big images are not a clue');
  const o = analyzeNetwork({ url: 'https://ui.example/', requests: [{ url: 'https://local-assets.example.com/api/tags', type: 'fetch', start: 1, ct: 'application/json', size: 500, recv: 5 }] });
  assert.ok(o.aiKinds.some(k => k.kind === 'AI engine on your computer' && k.confidence === 'possible'));
});

test('obfuscation: worker + wasm + shaders + cache pre-seeding read from probe/snapshot', () => {
  const n = analyzeNetwork({ url: 'https://x.example/', requests: [], storageMB: 1200,
    cachedModelUrls: ['https://cdn.x.example/a/b/params_shard_1.bin'],
    aiProbe: { available: [], calls: { 'WebGPU device (GPU compute)': 1 }, workers: [{ kind: 'Worker', src: 'blob (generated in the page)' }],
      wasm: [{ mb: 3.1, kinds: ['llama.cpp'], symbols: 220 }], shaders: { count: 40, nn: { matmul: 12, softmax: 3, rope: 2 } }, sockets: { 'localhost:11434': 1 }, streams: {}, rtc: 0 } });
  const names = n.ai.map(a => a.name).join(' | ');
  for (const want of ['AI runtime in WebAssembly: llama.cpp', 'GPU shaders doing neural-network math', 'model files in the browser cache', 'background worker', 'WebSocket to your computer'])
    assert.ok(names.includes(want), want + ' missing in ' + names);
  assert.ok(n.aiKinds.some(k => k.kind === 'AI model running in your browser' && k.confidence === 'likely'));
  const benign = analyzeNetwork({ url: 'https://game.example/', requests: [], aiProbe: { calls: {}, workers: [{ kind: 'Worker', src: 'game.example/physics.js' }], wasm: [{ mb: 2, kinds: [], symbols: 40 }], shaders: { count: 30, nn: {} }, sockets: {}, streams: {}, rtc: 0 } });
  assert.equal(benign.aiKinds.length, 0, 'a game with a worker and wasm is not called AI');
});

test('AI info button only for on-device AI (never for remote AI, where the question would leave the device)', () => {
  const local = buildPageReport({ url: 'https://chat.webllm.ai/', title: 'W', text: EN, blocks: [], headings: [], tables: [], links: [], scripts: [], resources: [], requests: [], cacheNames: ['webllm/model'] });
  assert.ok(renderReport(local, { interactive: true }).includes('data-act="ai-info"'));
  const remote = buildPageReport({ url: 'https://shop.example/', title: 'S', text: EN, blocks: [], headings: [], tables: [], links: [], scripts: [], resources: [], requests: [R('https://api.openai.com/v1/chat/completions', 'fetch')] });
  assert.ok(!renderReport(remote, { interactive: true }).includes('data-act="ai-info"'));
});

test('AI interview prompt covers the requested topics', async () => {
  const { AI_INTERVIEW_PROMPT: p } = await import('../src/lib/ai-interview.js');
  for (const w of ['Trainer', 'country', 'System prompt', 'RAG', 'fine-tuning', 'Censorship']) assert.ok(p.includes(w), w);
});

test('panel message listener is not async (a returned promise would answer background exec messages with nothing)', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../src/sidepanel.js', import.meta.url), 'utf8');
  assert.ok(!/onMessage\.addListener\(\s*async/.test(src));
});

// --- toolbar badge: green when clean, grey with a coloured number otherwise ---
test('badge: all-green report shows a green check', async () => {
  const { badgeFor } = await import('../src/lib/badge.js');
  const b = badgeFor({ overall: 'green', cats: [{ level: 'green', count: 0 }] });
  assert.equal(b.text, '✓'); assert.equal(b.bg, '#1e8e3e'); assert.equal(b.fg, '#ffffff');
});
test('badge: yellow report is grey with a yellow count of the yellow findings', async () => {
  const { badgeFor } = await import('../src/lib/badge.js');
  const b = badgeFor({ overall: 'yellow', cats: [{ level: 'yellow', count: 3 }, { level: 'yellow', count: 2 }, { level: 'green', count: 9 }] });
  assert.equal(b.text, '5'); assert.equal(b.bg, '#5f6368'); assert.equal(b.fg, '#fdd663');
});
test('badge: red report counts only red findings, red text on grey; caps at 99+', async () => {
  const { badgeFor } = await import('../src/lib/badge.js');
  const b = badgeFor({ overall: 'red', cats: [{ level: 'red', count: 120 }, { level: 'yellow', count: 4 }] });
  assert.equal(b.text, '99+'); assert.equal(b.bg, '#5f6368'); assert.equal(b.fg, '#f28b82');
  assert.equal(badgeFor({ overall: 'red', cats: [{ level: 'red', count: 0 }] }).text, '!');
});

// --- agentic review footer (scripts/check-review.mjs) ---
const FOOT = rows => `Body\n\n<!-- agentic-review -->\n| Review | Status | Evidence |\n|---|---|---|\n${rows.map(r => `| ${r.join(' | ')} |`).join('\n')}\n`;
test('review: required reviews come from the changed paths', async () => {
  const { requiredReviews } = await import('../scripts/check-review.mjs');
  assert.deepEqual(requiredReviews(['docs/TESTING.md']), ['docs']);
  assert.deepEqual(requiredReviews(['src/lib/network.js']), ['docs', 'feature', 'test']);
  assert.deepEqual(requiredReviews(['src/sidepanel.css']), ['design', 'docs', 'feature', 'test']);
  assert.deepEqual(requiredReviews(['manifest.json']), ['arch', 'docs', 'feature', 'privacy', 'test']);
  assert.deepEqual(requiredReviews(['package-lock.json']), ['dependency', 'docs', 'test']);
  assert.deepEqual(requiredReviews(['package-lock.json'], { cveFix: true }), ['cve', 'dependency', 'test']);
});
test('review: complete footer signs off; missing, incomplete, failing and unexplained omissions do not', async () => {
  const { checkReview } = await import('../scripts/check-review.mjs');
  const files = ['src/lib/network.js'];
  const ok = checkReview(FOOT([['feature', 'done', 'docs/review/FEATURE.md all items'], ['test', 'done', 'unit 77, e2e 43/43'], ['docs', 'omitted', 'no behaviour change visible to users']]), files);
  assert.equal(ok.signedOff, true, ok.problems.join('; '));
  assert.equal(checkReview('no footer', files).signedOff, false);
  const miss = checkReview(FOOT([['feature', 'done', 'x'], ['docs', 'done', 'x']]), files);
  assert.match(miss.problems.join(), /test: missing/);
  assert.match(checkReview(FOOT([['feature', 'incomplete', 'x'], ['test', 'done', 'x'], ['docs', 'done', 'x']]), files).problems.join(), /feature: incomplete/);
  assert.match(checkReview(FOOT([['feature', 'done', 'x'], ['test', 'failing', 'e2e 41/43'], ['docs', 'done', 'x']]), files).problems.join(), /test: failing/);
  assert.match(checkReview(FOOT([['feature', 'done', 'x'], ['test', 'done', 'x'], ['docs', 'omitted', '']]), files).problems.join(), /docs: omitted without a reason/);
  assert.match(checkReview(FOOT([['feature', 'done', ''], ['test', 'done', 'x'], ['docs', 'done', 'x']]), files).problems.join(), /feature: done without evidence/);
});
test('review: test and privacy reviews can never be omitted', async () => {
  const { checkReview } = await import('../scripts/check-review.mjs');
  const r = checkReview(FOOT([['feature', 'done', 'x'], ['test', 'omitted', 'trivial'], ['docs', 'done', 'x']]), ['src/lib/network.js']);
  assert.match(r.problems.join(), /test: cannot be omitted/);
});

// --- dependency policy (scripts/check-deps.mjs) ---
test('deps: real package.json passes; unlisted, banned and runtime dependencies fail', async () => {
  const { checkDeps } = await import('../scripts/check-deps.mjs');
  const fs = await import('node:fs');
  const policy = JSON.parse(fs.readFileSync(new URL('../deps-policy.json', import.meta.url), 'utf8'));
  const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.deepEqual(checkDeps(pkg, policy), []);
  assert.match(checkDeps({ ...pkg, devDependencies: { ...pkg.devDependencies, 'left-pad': '1' } }, policy).join(), /left-pad: not in deps-policy/);
  assert.match(checkDeps({ ...pkg, devDependencies: { ...pkg.devDependencies, jest: '1' } }, policy).join(), /jest: banned/);
  assert.match(checkDeps({ ...pkg, dependencies: { tiny: '1' } }, policy).join(), /tiny: runtime dependency/);
});

// --- runtime and CVE automation ---
test('runtime: supported LTS passes; EOL, near-EOL, non-LTS and unknown fail', async () => {
  const { checkRuntime } = await import('../scripts/check-runtime.mjs');
  const s = { v26: { lts: '2026-10-28', end: '2029-04-30' }, v22: { lts: '2024-10-29', end: '2027-04-30' }, v20: { lts: '2023-10-24', end: '2026-04-30' }, v27: { start: '2027-04-22', end: '2030-04-30' } };
  const today = new Date('2026-12-08');
  assert.deepEqual(checkRuntime('26', s, today), []);
  assert.match(checkRuntime('20', s, today).join(), /end of life since/);
  assert.match(checkRuntime('22', s, new Date('2027-03-01')).join(), /days/);
  assert.match(checkRuntime('27', s, today).join(), /not an LTS/);
  assert.match(checkRuntime('99', s, today).join(), /not in the release schedule/);
});
test('cve-diff: advisories gone in head are fixes; new or unchanged ones are not', async () => {
  const { fixedAdvisories } = await import('../scripts/cve-diff.mjs');
  const adv = (...urls) => ({ vulnerabilities: { pkg: { via: urls.map(url => ({ url, title: 't' })) }, other: { via: ['pkg'] } } });
  assert.deepEqual(fixedAdvisories(adv('GHSA-a', 'GHSA-b'), adv('GHSA-b')), ['GHSA-a']);
  assert.deepEqual(fixedAdvisories(adv('GHSA-b'), adv('GHSA-b', 'GHSA-c')), []);
  assert.deepEqual(fixedAdvisories({ vulnerabilities: {} }, { vulnerabilities: {} }), []);
});

test('cve-diff: an audit that did not run is an error, never "nothing found"', async () => {
  const { fixedAdvisories, advisories } = await import('../scripts/cve-diff.mjs');
  const ok = { vulnerabilities: { pkg: { via: [{ url: 'GHSA-a' }] } } };
  for (const bad of [{}, { error: { code: 'ENETUNREACH' } }, { message: 'audit endpoint returned an error' }, { vulnerabilities: {}, error: {} }, null,
    { vulnerabilities: [] }, { vulnerabilities: null }, { vulnerabilities: { pkg: {} } }, { vulnerabilities: { pkg: null } }]) {
    assert.throws(() => advisories(bad), /no usable result/);
    assert.throws(() => fixedAdvisories(ok, bad), /no usable result/);
    assert.throws(() => fixedAdvisories(bad, ok), /no usable result/);
  }
});
test('cve-diff: a pull request that fixes one advisory and adds another is not a CVE fix', async () => {
  const { spawnSync } = await import('node:child_process');
  const dir = mkdtempSync(join(tmpdir(), 'dor-diff-'));
  const save = (name, ...urls) => { const f = join(dir, name); writeFileSync(f, JSON.stringify({ vulnerabilities: { p: { via: urls.map(url => ({ url })) } } })); return f; };
  const run = (b, h) => spawnSync('node', [new URL('../scripts/cve-diff.mjs', import.meta.url).pathname, b, h], { encoding: 'utf8' });
  const [ab, b, bc] = [save('ab', 'GHSA-a', 'GHSA-b'), save('b', 'GHSA-b'), save('bc', 'GHSA-b', 'GHSA-c')];
  assert.equal(run(ab, b).stdout.trim(), 'GHSA-a');
  const swap = run(ab, bc);
  assert.equal(swap.status, 0);
  assert.equal(swap.stdout, '');
  assert.match(swap.stderr, /adds GHSA-c/);
});
test('daily watch: exit 3 only when a patch is needed; a failed audit or download is another failure', async () => {
  const { spawnSync } = await import('node:child_process');
  const script = new URL('../scripts/check-advisories.mjs', import.meta.url).pathname;
  const file = join(mkdtempSync(join(tmpdir(), 'dor-watch-')), 'audit.json');
  const run = text => { writeFileSync(file, text); return spawnSync('node', [script, file], { encoding: 'utf8' }); };
  assert.equal(run('{"vulnerabilities":{}}').status, 0);
  const hit = run(JSON.stringify({ vulnerabilities: { m: { via: [{ name: 'm', severity: 'low', title: 'T', url: 'GHSA-a' }] }, n: { via: ['m'] } } }));
  assert.equal(hit.status, 3);
  assert.equal(hit.stdout.trim(), 'm (low): T GHSA-a');
  assert.equal(run('{"vulnerabilities":{"m":{"via":[{"name":"m","severity":"info","title":"T","url":"GHSA-a"}]}}}').status, 0);
  for (const bad of ['', '{"error":{}}', 'not json', '{"vulnerabilities":[]}']) assert.equal(run(bad).status, 1, bad);
  // Runtime check: same codes. A preload stands in for the release schedule.
  const { readFileSync } = await import('node:fs');
  const v = 'v' + readFileSync(new URL('../.nvmrc', import.meta.url), 'utf8').trim().replace(/^v/, '').split('.')[0];
  const cli = body => spawnSync('node', ['--import', `data:text/javascript,globalThis.fetch=async()=>(${encodeURIComponent(body)})`, 'scripts/check-runtime.mjs'],
    { cwd: new URL('..', import.meta.url).pathname, encoding: 'utf8' }).status;
  assert.equal(cli(`{ok:true,json:async()=>({${v}:{lts:"2020-01-01",end:"2099-01-01"}})}`), 0);
  assert.equal(cli(`{ok:true,json:async()=>({${v}:{lts:"2020-01-01",end:"2021-01-01"}})}`), 3);
  assert.equal(cli('{ok:false,status:503,json:async()=>({})}'), 1);
  for (const bad of ['{}', '[]', 'null', `{${v}:{lts:"2020-01-01"}}`, `{${v}:{lts:"2020-01-01",end:null}}`, `{${v}:{lts:"soon",end:"2099-01-01"}}`]) assert.equal(cli(`{ok:true,json:async()=>(${bad})}`), 1, bad);
});
test('workflows: blocked trigger and hidden failures are caught, and the real workflows have none', async () => {
  const { checkWorkflow } = await import('../scripts/check-workflows.mjs');
  const fs = await import('node:fs');
  const dir = new URL('../.github/workflows/', import.meta.url);
  const files = fs.readdirSync(dir).filter(f => /\.ya?ml$/.test(f));
  assert.ok(files.length >= 5);
  for (const f of files) assert.deepEqual(checkWorkflow(fs.readFileSync(new URL(f, dir), 'utf8')), [], f);
  const bash = 'defaults:\n  run:\n    shell: bash\n';
  const caught = (src, re) => assert.match(checkWorkflow(src).join(), re, src);
  caught('on:\n  pull_request_target:\n', /pull_request_target/);
  caught('      - run: npm test | tee out.txt\n', /pipe/);
  caught('        run: |\n          npm test | tail -3\n', /pipe/);
  caught('        run: npm test || true\n', /hides/);
  caught('        run: npm test || :\n', /hides/);
  caught('        continue-on-error: true\n', /continue-on-error/);
  caught(bash + '      - run: npm test | tee out.txt\n        shell: sh\n', /shell: sh/);
  caught('        run: npm test || true # checked-by: nobody.mjs\n', /hides/);
  caught('        run: npm audit || true # checked-by: a.mjs\n          true # node scripts/a.mjs\n', /hides/);
  // The wiring GitHub evaluates and no local test can run: 3 opens the issue, and the verdict always runs.
  const watch = fs.readFileSync(new URL('security.yml', dir), 'utf8');
  assert.match(watch, /- name: open or update the cve issue\n {8}if: steps\.audit\.outputs\.code == '3' \|\| steps\.runtime\.outputs\.code == '3'\n/);
  assert.match(watch, / {8}id: audit\n {8}run: \|\n(?: {10}.*\n)*? {10}code=0; node scripts\/check-advisories\.mjs /);
  assert.match(watch, / {8}id: runtime\n {8}run: \|\n(?: {10}.*\n)*? {10}code=0; node scripts\/check-runtime\.mjs /);
  assert.equal(watch.split('|| code=$?\n').length - 1, 2);
  assert.equal(watch.split('echo "code=$code" >> "$GITHUB_OUTPUT"\n').length - 1, 2);
  assert.match(watch, /- name: verdict\n {8}if: \$\{\{ !cancelled\(\) \}\}\n/);
  for (const good of [bash + '      - run: npm test | tee out.txt\n', '# npm test | tee; pull_request_target\n', '        run: |\n          npm test\n',
    "        if: a == 'b' || c\n", '        run: npm audit --json > a.json || true # checked-by: cve-diff.mjs\n          node scripts/cve-diff.mjs a.json\n']) assert.deepEqual(checkWorkflow(good), [], good);
});

test('scorecard: one signal is singular', () => {
  const d = { privacy: { counts: { known: 0 } }, signals: { counts: { high: 0, medium: 1 }, findings: [] } };
  assert.match(scorePage(d).cats.find(c => c.id === 'signals').text, /^1 medium signal$/);
});

// --- store packaging rules (docs/STORE.md) ---
test('store: every file the manifest references exists with exact case; 128 px icon and short description required', async () => {
  const { checkStore } = await import('../scripts/check-manifest.mjs');
  const fs = await import('node:fs');
  const m = JSON.parse(fs.readFileSync(new URL('../manifest.json', import.meta.url), 'utf8'));
  const root = new URL('..', import.meta.url).pathname;
  assert.deepEqual(checkStore(m, root), []);
  assert.match(checkStore({ ...m, icons: { ...m.icons, 128: 'icons/Icon-128.png' } }, root).join(), /icons\/Icon-128.png: missing/);
  assert.match(checkStore({ ...m, icons: { 16: m.icons[16] } }, root).join(), /128 px icon/);
  assert.match(checkStore({ ...m, description: 'x'.repeat(133) }, root).join(), /description.*132/);
  assert.match(checkStore({ ...m, name: 'x'.repeat(76) }, root).join(), /name.*75/);
});

test('release: versions match and the version has release notes linked from the README', async () => {
  const { checkRelease } = await import('../scripts/check-release.mjs');
  const root = new URL('..', import.meta.url).pathname;
  assert.deepEqual(checkRelease(root), []);
  assert.match(checkRelease(root, { manifest: { version: '9.9.9' } }).join(), /package.json.*9.9.9|9.9.9.*package.json/);
  assert.match(checkRelease(root, { manifest: { version: '9.9.9' }, pkg: { version: '9.9.9' } }).join(), /docs\/releases\/v9.9.9.md: missing/);
});

test('review: template placeholders never count as evidence', async () => {
  const { checkReview } = await import('../scripts/check-review.mjs');
  const fs = await import('node:fs');
  const tpl = fs.readFileSync(new URL('../.github/pull_request_template.md', import.meta.url), 'utf8');
  const r = checkReview(tpl, ['docs/TESTING.md']);
  assert.equal(r.signedOff, false);
  assert.match(checkReview(FOOT([['docs', 'omitted', '<why not needed>']]), ['README.md']).problems.join(), /docs: placeholder/);
});

// --- Tabs feature removed in 0.8.0 (Chrome Web Store single-purpose rule, docs/STORE.md) ---
test('no Tabs feature: no tabs permission, no Tabs button; manifest check rejects asking for tabs', async () => {
  const fs = await import('node:fs');
  const m = JSON.parse(fs.readFileSync(new URL('../manifest.json', import.meta.url), 'utf8'));
  assert.ok(!(m.optional_permissions || []).includes('tabs') && !(m.permissions || []).includes('tabs'));
  assert.ok(!fs.readFileSync(new URL('../src/sidepanel.html', import.meta.url), 'utf8').includes('btn-tabs'));
  const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.match(checkManifest({ ...m, optional_permissions: ['tabs'] }, pkg).join(), /optional permission not in budget: tabs/);
});
test('old saved tab reports in History render a short note instead of failing', () => {
  const html = renderReport({ kind: 'tabs', title: 'Tab report', generatedAt: '2026-12-07T00:00:00Z', data: {} }, { interactive: true });
  assert.match(html, /no longer/);
});

// --- store review kit (scripts/build-review-kit.mjs) ---
test('review kit text matches the manifest; drift in name, summary or permissions is caught', async () => {
  const { kitProblems } = await import('../scripts/build-review-kit.mjs');
  const fs = await import('node:fs');
  const m = JSON.parse(fs.readFileSync(new URL('../manifest.json', import.meta.url), 'utf8'));
  const root = new URL('..', import.meta.url).pathname;
  assert.deepEqual(kitProblems(m, root), []);
  assert.match(kitProblems({ ...m, name: 'Other name' }, root).join(), /LISTING.md.*name/);
  assert.match(kitProblems({ ...m, description: 'Other summary' }, root).join(), /LISTING.md.*summary/);
  assert.match(kitProblems({ ...m, permissions: [...m.permissions, 'downloads'] }, root).join(), /PRIVACY-TAB.md.*downloads/);
  assert.match(kitProblems({ ...m, permissions: m.permissions.filter(p => p !== 'storage') }, root).join(), /PRIVACY-TAB.md.*storage.*not in the manifest/);
});

// --- AI sites by region (user-supplied list, 2026-12-08; addresses checked by HTTP the same day) ---
test('AI sites: chat apps and AI gateways worldwide are recognized as AI services', () => {
  const hosts = ['chat.deepseek.com', 'www.deepseek.com', 'chat.qwen.ai', 'kimi.moonshot.cn', 'www.kimi.com', 'www.kimi.ai',
    'www.doubao.com', 'yiyan.baidu.com', 'wenxin.baidu.com', 'chatglm.cn', 'hailuoai.com', 'yuanbao.tencent.com', 'yuewen.cn',
    'chat.mistral.ai', 'www.luzia.com', 'langdock.com', 'swissgpt.ch', 'ai.rakuten.co.jp', 'elyza.ai', 'sakana.ai',
    'plamo.preferredai.jp', 'rinna.co.jp', 'clova-x.naver.com', 'wrtn.ai', 'exaone.ai', 'console.upstage.ai',
    'openrouter.ai', 'www.together.ai', 'fireworks.ai', 'groq.com', 'poe.com', 'fal.ai', 'www.requesty.ai', 'www.litellm.ai',
    'portkey.ai', 'www.siliconflow.cn', 'www.siliconflow.com'];
  const missed = hosts.filter(h => !analyzeNetwork({ url: `https://${h}/`, requests: [], resources: [] }).aiSite);
  assert.deepEqual(missed, []);
  assert.equal(analyzeNetwork({ url: 'https://www.baidu.com/', requests: [], resources: [] }).aiSite, null, 'plain Baidu search is not an AI site');
  assert.equal(analyzeNetwork({ url: 'https://www.tencent.com/', requests: [], resources: [] }).aiSite, null);
});

// --- automated dependency PRs (Dependabot) ---
test('review: Dependabot version bumps sign off without a footer; anything wider or from others does not', async () => {
  const { checkReview } = await import('../scripts/check-review.mjs');
  const bot = { author: 'dependabot[bot]' };
  assert.equal(checkReview('Bumps actions/checkout from 4 to 7.', ['.github/workflows/ci.yml', '.github/workflows/review.yml'], bot).signedOff, true);
  assert.equal(checkReview('Bumps eslint.', ['package.json', 'package-lock.json'], bot).signedOff, true);
  const wide = checkReview('Bumps x.', ['package-lock.json', 'src/lib/network.js'], bot);
  assert.equal(wide.signedOff, false);
  assert.match(wide.problems.join(), /no review footer/);
  assert.equal(checkReview('Bumps x.', ['package.json'], { author: 'someone' }).signedOff, false);
  assert.equal(checkReview('Bumps x.', ['package.json'], { author: 'dependabot' }).signedOff, false, 'only the real bot account');
  assert.match(checkReview('Bumps x.', ['package.json'], bot).note, /automated dependency update/);
});

// --- found on real sites with the packed build (2026-12-08) ---
test('AI site whose provider API is on its own domain is not "calls X directly" (OpenRouter on openrouter.ai)', () => {
  const n = analyzeNetwork({ url: 'https://openrouter.ai/', requests: [{ url: 'https://openrouter.ai/api/v1/models', type: 'fetch' }], resources: [] });
  assert.ok(!n.ai.some(a => a.kind === 'direct AI API call'), JSON.stringify(n.ai));
  const other = analyzeNetwork({ url: 'https://blog.example/', requests: [{ url: 'https://openrouter.ai/api/v1/chat/completions', type: 'fetch' }], resources: [] });
  assert.ok(other.ai.some(a => a.kind === 'direct AI API call' && a.name === 'OpenRouter'), 'other sites calling it still count as direct');
});
test('a yellow or red scorecard row always has a count, so the badge shows a number (DeepSeek, Qwen)', () => {
  const d = buildPageReport({ url: 'https://www.deepseek.com/', title: 'DeepSeek', text: EN, blocks: [], headings: [], tables: [], links: [], scripts: [], resources: [], requests: [] }).data;
  const ai = scorePage(d).cats.find(c => c.label === 'AI');
  assert.equal(ai.level, 'yellow');
  assert.ok(ai.count >= 1, `count ${ai.count}`);
});

// --- AI sites, second list (2026-12-08): global/trial domains, privacy-first chats, arenas, inference gateways ---
test('AI sites: second list, including AI pages under a path on a general site', () => {
  const urls = ['chat.z.ai', 'z.ai', 'agent.minimaxi.com', 'chat.minimaxi.com', 'stepfun.com', 'platform.stepfun.com',
    'hunyuan.tencent.com', 'lingyiwanwu.com', 'platform.01.ai', 'ying.baichuan-ai.com', 'chat.sensetime.com', 'xinghuo.xfyun.cn',
    'platform.openai.com/playground', 'console.anthropic.com/workbench', 'lumo.proton.me', 'euria.infomaniak.com', 'greenpt.ai',
    'duck.ai', 'duckduckgo.com/aichat', 'search.brave.com/leo', 'sarvam.ai', 'chat.olakrutrim.com', 'arena.ai', 'lmarena.ai',
    'huggingface.co/chat/', 'sdk.vercel.ai', 'ai-sdk.dev/playground', 'build.nvidia.com', 'you.com', 'phind.com', 'typingmind.com',
    'chutes.ai', 'deepinfra.com', 'replicate.com', 'studio.nebius.ai', 'cloud.sambanova.ai', 'cloud.cerebras.ai', 'novita.ai',
    'app.hyperbolic.xyz', 'kluster.ai', 'featherless.ai', 'venice.ai', 'nano-gpt.com', 'straico.com', 'getmerlin.in', 'monica.im',
    'sider.ai', 'console.volcengine.com/ark', 'bailian.console.aliyun.com'];
  const missed = urls.filter(u => !analyzeNetwork({ url: `https://${u}${u.includes('/') ? '' : '/'}`, requests: [], resources: [] }).aiSite);
  assert.deepEqual(missed, []);
  // Controls: the rest of those general sites is not an AI site.
  for (const u of ['https://duckduckgo.com/?q=x', 'https://search.brave.com/search?q=x', 'https://huggingface.co/models', 'https://www.proton.me/mail',
    'https://www.tencent.com/', 'https://console.volcengine.com/billing', 'https://www.nvidia.com/', 'https://duckduckgo.com/aichatter'])
    assert.equal(analyzeNetwork({ url: u, requests: [], resources: [] }).aiSite, null, u);
});

// --- general AI-chat detection from what the page says about itself (seen on 12 live sites, 2026-12-08) ---
test('unlisted AI chat site: self-description + chat box → recognized; either alone → not', async () => {
  const { selfDescribedAiChat } = await import('../src/lib/network.js');
  /** @type {[string, string, string[]][]} */
  const seen = [ // title, meta description, input placeholders, as read from the live pages
    ['Z.ai - Advanced AI Chatbot & Agent powered by GLM', 'Meet Z.ai, the AI assistant powered by GLM-5.3-Flash.', ['Send a Message']],
    ['HuggingChat - Chat with AI models', "Making the community's best AI chat models available to everyone", ['Ask anything']],
    ['Venice | Private AI for Unlimited Creative Freedom', 'Try Venice.ai for free. Generate text, images, characters and video using private AI', ['Ask me anything privately...']],
    ['Qwen', 'Qwen is an official platform from Qwen that empowers both everyday users and developers', ['Ask Qwen']],
    ['豆包', '豆包 是你的 AI 聊天智能对话问答助手，写作文案翻译编程工具。', []], // region-block page: no chat box
  ];
  const missed = seen.filter(([title, metaDesc, placeholders]) => !selfDescribedAiChat({ title, metaDesc, placeholders }));
  assert.deepEqual(missed.map(x => x[0]), ['Qwen', '豆包'], 'Qwen does not call itself AI; Doubao showed no chat box here (both are in the list)');
  // Controls
  assert.equal(selfDescribedAiChat({ title: 'The Verge', metaDesc: 'The Verge is about technology and how it makes us feel.', placeholders: ['Search', 'Search vendors'] }), null);
  assert.equal(selfDescribedAiChat({ title: 'Review: the new AI assistant from Apple', metaDesc: 'We tried the AI chatbot for a week.', placeholders: ['Search'] }), null, 'article about AI, no chat box');
  assert.equal(selfDescribedAiChat({ title: 'Acme Support', metaDesc: 'Help center', placeholders: ['Ask anything'] }), null, 'chat box, no AI self-description');
  assert.equal(selfDescribedAiChat({ title: 'Paint store', metaDesc: 'Wall paint and more', placeholders: ['Type a message'] }), null);
});
test('unlisted AI chat site shows as an AI service in the report', () => {
  const n = analyzeNetwork({ url: 'https://chat.example-ai.test/', title: 'Example — AI chat assistant', metaDesc: 'Chat with AI models.', placeholders: ['Ask anything'], requests: [], resources: [] });
  assert.match(n.aiSite || '', /AI chat site/);
});

// --- Verified CRX uploads: signing key and signed package checks ---
test('CRX signing: key must live outside the repo; a CRX is accepted only if signed by our key', async () => {
  const { keyPathProblem, crxSignedBy } = await import('../scripts/crx.mjs');
  const { generateKeyPairSync } = await import('node:crypto');
  assert.match(keyPathProblem('/repo/keys/k.pem', '/repo') || '', /inside the repository/);
  assert.match(keyPathProblem('/repo/k.pem', '/repo') || '', /inside the repository/);
  assert.equal(keyPathProblem('/home/u/.config/doraemius/cws-signing-key.pem', '/repo'), null);
  const der = k => k.export({ type: 'spki', format: 'der' });
  const ours = generateKeyPairSync('rsa', { modulusLength: 2048 }).publicKey;
  const other = generateKeyPairSync('rsa', { modulusLength: 2048 }).publicKey;
  // Minimal CRX3 shape: "Cr24", version 3, header length, header bytes (holding the public key), then the ZIP.
  const crx = hdr => { const h = Buffer.alloc(12); h.write('Cr24'); h.writeUInt32LE(3, 4); h.writeUInt32LE(hdr.length, 8); return Buffer.concat([h, hdr, Buffer.from('PK\x03\x04zip')]); };
  assert.equal(crxSignedBy(crx(Buffer.concat([Buffer.from([0x12, 0x99]), der(ours)])), der(ours)), true);
  assert.equal(crxSignedBy(crx(der(other)), der(ours)), false, 'signed by another key');
  assert.equal(crxSignedBy(Buffer.from('PK\x03\x04 a zip'), der(ours)), false, 'not a CRX');
  const v2 = crx(der(ours)); v2.writeUInt32LE(2, 4);
  assert.equal(crxSignedBy(v2, der(ours)), false, 'old CRX2 format');
});

test('CRX key in the macOS Keychain: stored so that every read asks the user; no injection through the value', async () => {
  const { keychainAddCommand, KEYCHAIN_SERVICE } = await import('../scripts/crx.mjs');
  const cmd = keychainAddCommand('TUlJRXZ3SUJBREFO+/=');
  assert.match(cmd, / -T "" /, 'no trusted app, so even the security tool must ask (Touch ID / password)');
  assert.doesNotMatch(cmd, / -A /, '-A would let any app read it silently');
  assert.ok(cmd.includes(`-s ${KEYCHAIN_SERVICE} `));
  assert.ok(cmd.endsWith('"\n'));
  assert.throws(() => keychainAddCommand('abc" -A -w "x'), /base64/);
  assert.throws(() => keychainAddCommand('abc\nadd-generic-password'), /base64/);
});

test('ablation list still matches the code (each rule found exactly once)', async () => {
  const { ABLATIONS } = await import('../scripts/ablate.mjs');
  const { readFileSync } = await import('node:fs');
  const stale = ABLATIONS.filter(a => readFileSync(a.file, 'utf8').split(a.find).length !== 2).map(a => a.id);
  assert.deepEqual(stale, []);
  assert.equal(new Set(ABLATIONS.map(a => a.id)).size, ABLATIONS.length, 'ids unique');
});

// --- doc lint ---
test('doc lint: each rule fires on its planted defect and stays quiet on a clean doc', async () => {
  const { lintDocs } = await import('../scripts/check-docs.mjs');
  const clean = { 'README.md': '# Title\n\nSee [a](docs/a.md#part).\n', 'docs/a.md': '# A\n\n## Part\n\n```sh\nnpm test\n```\n' };
  assert.deepEqual(lintDocs(clean), []);
  const cases = {
    'broken link': { ...clean, 'README.md': '# T\n\n[x](docs/missing.md) [a](docs/a.md)\n' },
    'missing anchor': { ...clean, 'README.md': '# T\n\n[x](docs/a.md#nowhere)\n' },
    'unclosed code fence': { ...clean, 'docs/a.md': '# A\n\n```sh\nnpm test\n' },
    'no H1': { ...clean, 'docs/a.md': '## A only\n' },
    'more than one H1': { ...clean, 'docs/a.md': '# A\n\n# B\n' },
    'trailing whitespace': { ...clean, 'docs/a.md': '# A \n' },
    'no final newline': { ...clean, 'docs/a.md': '# A' },
    'tab character': { ...clean, 'docs/a.md': '# A\n\n\tindented\n' },
    'orphan doc': { ...clean, 'docs/b.md': '# B\n' },
    'table column count': { ...clean, 'docs/a.md': '# A\n\n| a | b |\n|---|---|\n| 1 | 2 | 3 |\n' },
  };
  for (const [rule, files] of Object.entries(cases)) {
    const p = lintDocs(files);
    assert.ok(p.some(x => x.includes(rule)), `${rule}: ${JSON.stringify(p)}`);
  }
  // Not defects: '#' inside code blocks; pipes inside inline code; front matter
  assert.deepEqual(lintDocs({ ...clean, 'docs/a.md': '---\ntitle: A\n---\n\n# A\n\n## Part\n\n```sh\n# comment\n```\n\n| a | b |\n|---|---|\n| `x \\| y` | 2 |\n' }), []);
});
