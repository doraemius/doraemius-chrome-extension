import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { tokenize, keywords, summarize, readability, entities, cjkRatio } from '../src/lib/text.js';
import { analyzeTrackers, siteOf } from '../src/lib/trackers.js';
import { tabReport, normalizeUrl } from '../src/lib/tabs.js';
import { toCsv, tableToMarkdown, snapshotToMarkdown, escapeHtml } from '../src/lib/format.js';
import { buildPageReport, buildTabReport } from '../src/lib/report.js';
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

// --- tabs -------------------------------------------------------------------
const T = (id, title, url, daysAgo = 0) => ({ id, windowId: 1, title, url, lastAccessed: Date.UTC(2026, 11, 7) - daysAgo * 86400000 });

test('tabs: duplicates ignore hash and utm params; stale detected; chrome:// ignored', () => {
  const tabs = [
    T(1, 'Solar guide', 'https://ex.com/solar?utm_source=x#top'),
    T(2, 'Solar guide', 'https://ex.com/solar'),
    T(3, 'Old thing', 'https://old.com/', 30),
    T(4, 'Settings', 'chrome://settings'),
  ];
  const r = tabReport(tabs, Date.UTC(2026, 11, 7));
  assert.equal(r.duplicateExtra, 1);
  assert.equal(r.stale.length, 1);
  assert.equal(r.web, 3);
  assert.equal(normalizeUrl('https://a.com/x/?b=2&a=1#h'), 'https://a.com/x?a=1&b=2');
});

test('tabs: topic groups put related tabs together, unrelated apart', () => {
  const tabs = [
    T(1, 'Rust borrow checker explained', 'https://blog.a.com/rust-borrow'),
    T(2, 'Rust borrow checker errors', 'https://forum.b.com/t/1'),
    T(3, 'Banana bread recipe', 'https://food.c.com/banana'),
  ];
  const g = tabReport(tabs).groups;
  const rust = g.find(x => x.tabs.some(t => t.id === 1));
  assert.ok(rust.tabs.some(t => t.id === 2));
  assert.ok(!rust.tabs.some(t => t.id === 3));
});

test('tabs: 500 tabs cluster under 500 ms', () => {
  const tabs = Array.from({ length: 500 }, (_, i) => T(i, `Topic ${i % 40} article number ${i} about subject${i % 40}`, `https://site${i % 60}.com/p/${i}`));
  const t0 = performance.now();
  tabReport(tabs);
  assert.ok(performance.now() - t0 < 500);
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
  assert.equal(r.warnings.length, 2);
  assert.doesNotThrow(() => renderReport(r));
});

test('snapshotToMarkdown keeps structure', () => {
  const md = snapshotToMarkdown({ url: 'https://ex.com', title: 'T', blocks: [{ tag: 'h2', text: 'Sec' }, { tag: 'p', text: 'Para' }, { tag: 'li', text: 'item' }], tables: [] });
  assert.ok(md.includes('### Sec') && md.includes('Para') && md.includes('- item'));
});

test('tab report renders', () => {
  const r = buildTabReport([T(1, 'A', 'https://a.com'), T(2, 'A', 'https://a.com')]);
  assert.ok(renderReport(r, { interactive: true }).includes('Close 1 duplicate tab'));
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
