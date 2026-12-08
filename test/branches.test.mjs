// Branch-coverage tests: each test drives the paths the main suite leaves unexercised —
// sparse snapshots, unparsable URLs, singular/plural wording, and every AI-evidence kind.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { redactEmbeddedIp, escapeHtml, toCsv, tableToMarkdown, snapshotToMarkdown } from '../src/lib/format.js';
import { aiSiteFor, maskKey, localAiEngine, classifyAi, analyzeNetwork } from '../src/lib/network.js';
import { buildPageReport, linkStats } from '../src/lib/report.js';
import { scorePage } from '../src/lib/score.js';
import { analyzeSignals, isLocalHost, titleDomainMismatch, popupFinding } from '../src/lib/signals.js';
import { analyzeTrackers, sameOwner } from '../src/lib/trackers.js';
import { tokenize, readability, summarize } from '../src/lib/text.js';
import { networkBlock, scoreBlock, signalsTitle, signalsBlock, networkTitle, pageActions, renderPageReport } from '../src/lib/render.js';

const kinds = n => n.ai.map(a => `${a.kind}: ${a.name}`);

test('format: null inputs, empty tables, every block tag', () => {
  assert.equal(redactEmbeddedIp(null), '');
  assert.equal(redactEmbeddedIp(undefined), '');
  assert.equal(escapeHtml(undefined), '');
  assert.equal(toCsv([[null, undefined, 'a']]), ',,a\r\n');
  assert.equal(tableToMarkdown([]), '');
  assert.equal(tableToMarkdown([['a|b', null], ['x\ny']]), '| a\\|b |  |\n| --- | --- |\n| x y |  |');
  const md = snapshotToMarkdown({ url: 'https://ex.com/', blocks: [
    { tag: 'blockquote', text: 'quoted' }, { tag: 'pre', text: 'code' }, { tag: 'td', text: 'CELL' }, { tag: 'p', text: 'para' },
  ], tables: [{ rows: [['h']] }] });
  assert.match(md, /^# https:\/\/ex\.com\//);
  assert.match(md, /> quoted/);
  assert.match(md, /```\ncode\n```/);
  assert.doesNotMatch(md, /CELL/);
  assert.match(md, /\*\*Table 1\*\*/);
  assert.equal(snapshotToMarkdown({ url: 'u', title: 'T' }), '# T\n\nSource: <u>\n');
});

test('report: sparse snapshot and unparsable URLs still build and render', () => {
  const r = buildPageReport({ url: 'not a url' });
  assert.equal(r.title, 'not a url');
  assert.deepEqual(r.data.outline, []);
  assert.deepEqual(r.data.tables, []);
  assert.deepEqual(r.data.links, { total: 0, internal: 0, external: 0, topDomains: [] });
  assert.equal(r.data.network.counts.requests, 0);
  const html = renderPageReport(r);
  assert.match(html, /not a url/); // shortUrl falls back to the raw url
  assert.deepEqual(linkStats({ url: 'https://a.com/', links: [{ href: 'nope' }, { href: 'https://a.com/x' }] }),
    { total: 1, internal: 1, external: 0, topDomains: [] });
});

test('network: helpers on edge inputs', () => {
  assert.equal(aiSiteFor('::bad'), null);
  assert.equal(maskKey('short'), '•••');
  assert.equal(localAiEngine('http://localhost:8080/v1/models'), 'llama.cpp / LocalAI');
  assert.equal(localAiEngine('http://localhost:8080/'), null); // known port, not an engine path
  assert.equal(localAiEngine('http://localhost:9999/api/chat'), 'local AI server');
  assert.equal(localAiEngine('http://localhost:9999/api/tags'), null);
  assert.equal(localAiEngine('http://localhost:9999/'), null);
});

test('classifyAi: confidence levels and de-duplication', () => {
  const a = (kind, name) => ({ kind, name, evidence: [] });
  assert.deepEqual(classifyAi([a('streamed reply', 's'), a('AI-looking endpoint', 'AI-named API path')], null).map(x => x.confidence), ['likely']);
  assert.deepEqual(classifyAi([a('streamed reply', 's')], null).map(x => x.confidence), ['possible']);
  // A "sent" endpoint gives "seen"; the weaker stream verdict for the same kind is dropped.
  assert.deepEqual(classifyAi([a('AI-looking endpoint', 'Claude chat message sent')], null).map(x => x.confidence), ['seen']);
  assert.deepEqual(classifyAi([a('in-browser AI model', 'embedded thing')], null).map(x => x.confidence), ['possible']);
  assert.deepEqual(classifyAi([a('local AI engine', 'Ollama-style API under another name')], null).map(x => x.confidence), ['possible']);
  assert.deepEqual(classifyAi([a('hidden-AI clue', 'x'), a('hidden-AI clue', 'y')], null).map(x => x.kind), ['Possible hidden AI']);
  assert.deepEqual(classifyAi([a('hidden-AI clue', 'x')], null), []);
});

test('network: every evidence kind from one rich snapshot', () => {
  const big = 60e6;
  const n = analyzeNetwork({
    url: 'https://chat.example.com/',
    title: 'Example AI assistant', placeholders: ['Ask me anything'],
    requests: [
      { url: 'http://[bad', type: 'fetch' },
      { url: 'https://chat.example.com/api/chat', type: 'fetch', ct: 'application/x-ndjson', recv: 3000, size: 500 },
      { url: 'https://chat.example.com/stream', type: 'fetch', ct: 'text/event-stream', recv: 100, size: 10 },
      { url: 'https://chat.example.com/slow', type: 'xmlhttprequest', ct: '', recv: 4000, size: 900 },
      { url: 'https://chat.example.com/api/generate', type: 'fetch' },
      { url: 'https://img.example.com/a.png', type: 'image', size: 10 },
      { url: 'https://cdn.example.net/blob1', type: 'other', size: big },
      { url: 'https://cdn.example.net/blob2', type: 'fetch', size: big },
      { url: 'https://api.openai.com/v1/chat/completions', type: 'fetch' },
      { url: 'https://chat.example.com/v1/messages', type: 'fetch' },
    ],
    scripts: [{ src: 'not a url' }, { src: 'https://huggingface.co/org/m/resolve/main/w.bin' }, {}],
    opfsNames: ['wllama-cache', 'notes'],
    dbNames: ['webllm-db', 'prefs'],
    iframes: [{ src: 'https://x.hf.space/' }, {}],
    aiProbe: {
      available: ['Prompt API'],
      calls: { 'Prompt API (LanguageModel)': 1, 'WebGPU requestAdapter': 3 },
      wasm: [{ kinds: ['onnx'], mb: 12, symbols: 40 }, { kinds: ['ggml'], symbols: 9 }, { mb: 8 }, { mb: 1 }],
      shaders: { count: 4, nn: { matmul: 1, softmax: 1 } },
      workers: [{ kind: 'dedicated', src: 'w.js' }],
      sockets: { 'localhost:1234': 1, '[::1]:5': 2, 'ws.example.com': 1 },
      streams: { 'chat.example.com/sse': 2 },
      rtc: 1,
    },
    cachedModelUrls: ['https://cdn.example.net/m/model.onnx', 'bad'],
    cacheNames: ['transformers-cache', 'misc'],
    storageMB: 900,
    resources: ['chrome-extension://abc/x.js'],
  });
  const k = kinds(n);
  // aiSite is set, but openai.com is not the page's site and not this site's own provider → stays a direct call.
  assert.ok(!k.includes("AI site's own service: OpenAI"));
  for (const want of [
    'direct AI API call: OpenAI',
    'streamed reply: streamed NDJSON reply (Ollama-style)',
    'streamed reply: streamed text reply',
    'streamed reply: slow-streaming small reply',
    'streamed reply: server-sent event stream',
    'local AI engine: Ollama-style API under another name',
    'local AI engine: WebSocket to your computer',
    'hidden-AI clue: WebSocket (persistent channel)',
    'hidden-AI clue: WebRTC data channel',
    'hidden-AI clue: background worker',
    'hidden-AI clue: large WebAssembly program (unlabelled)',
    'hidden-AI clue: large data downloads (120 MB)',
    'GPU compute: WebGPU requestAdapter',
    'built-in browser AI: Prompt API (LanguageModel)',
    'in-browser AI model: AI runtime in WebAssembly: onnx',
    'in-browser AI model: AI runtime in WebAssembly: ggml',
    'in-browser AI model: GPU shaders doing neural-network math',
    "in-browser AI model: model files in this site's private file storage",
    "in-browser AI model: model data in this site's database",
    'in-browser AI model: model files in the browser cache',
    "in-browser AI model: model files stored in this site's cache",
    'in-browser AI model: model file',
    'in-browser AI model: stored on this device',
    'embedded AI app: embedded app (AI may run inside it)',
    'AI-looking endpoint: Anthropic-style messages endpoint',
  ]) assert.ok(k.includes(want), `missing ${want}\n${k.join('\n')}`);
  assert.equal(n.aiSite, 'AI chat site (says so on the page)');
  assert.equal(n.extensionsInPage, 1);
  assert.deepEqual(n.builtInAiAvailable, ['Prompt API']);
  assert.ok(n.ai.find(a => a.name === 'model files in the browser cache').evidence[0].startsWith('1 file,'));
  assert.ok(n.ai.find(a => a.name === 'Prompt API (LanguageModel)').evidence[0].startsWith('1 call '));
  assert.ok(n.ai.find(a => a.name === 'WebGPU requestAdapter').evidence[0].startsWith('3 calls '));
  assert.equal(n.ai.find(a => a.name === 'WebRTC data channel').evidence[0], '1 channel');
});

test('network: plural wording, storage clue without model names, site-own API, truncation, key cap', () => {
  const n = analyzeNetwork({
    url: 'https://openrouter.ai/chat',
    requests: Array.from({ length: 250 }, (_, i) => ({ url: `https://openrouter.ai/r${i}`, type: 'image' })),
    aiProbe: { rtc: 2, workers: [{ kind: 'shared', src: 's.js' }] },
    cachedModelUrls: ['https://a.com/m1.onnx', 'https://a.com/m2.onnx'],
    storageMB: 600,
    scripts: [{ inline: Array.from({ length: 12 }, (_, i) => `sk-${String(i).padStart(2, '0')}${'x'.repeat(30)}`).join(' ') }],
  });
  assert.equal(n.possiblyTruncated, true);
  assert.equal(n.exposedKeys.length, 10);
  assert.equal(n.ai.find(a => a.name === 'WebRTC data channel').evidence[0], '2 channels');
  assert.ok(n.ai.find(a => a.name === 'model files in the browser cache').evidence[0].startsWith('2 files,'));

  const clueOnly = analyzeNetwork({ url: 'https://a.com/', aiProbe: { rtc: 1 }, storageMB: 600 });
  assert.ok(kinds(clueOnly).includes('hidden-AI clue: large hidden storage (600 MB)'));
  assert.ok(!kinds(analyzeNetwork({ url: 'https://a.com/', storageMB: 600 })).some(x => /hidden storage/.test(x)));

  // Unparsable page URL: no page host, nothing counted as same-site.
  const bad = analyzeNetwork({ url: 'bad', requests: [{ url: 'https://api.openai.com/x', type: 'fetch' }] });
  assert.ok(kinds(bad).includes('direct AI API call: OpenAI'));
  assert.equal(bad.aiSite, null);
  assert.equal(bad.storageMB, null);
});

test('score: each AI kind decides the AI row, and red thresholds', () => {
  const base = (ai, extra = {}) => ({ privacy: { counts: { known: 0 } },
    network: { ai: ai.map(([kind, name]) => ({ kind, name, evidence: ['e'] })), exposedKeys: [], counts: { thirdPartyHosts: 0 }, aiKinds: [], ...extra } });
  const row = d => scorePage(d).cats.find(c => c.label === 'AI');
  assert.match(row(base([['AI-looking endpoint', 'Claude chat message sent']], { aiSite: 'Claude (Anthropic)' })).text, /your messages go to it/);
  assert.match(row(base([], { aiSite: 'X' })).text, /^this site is an AI service \(X\)$/);
  assert.match(row(base([['embedded AI app', 'f']])).text, /embedded app/);
  assert.match(row(base([['built-in browser AI', 'Prompt API']])).text, /built-in AI \(Prompt\)/);
  assert.match(row(base([['local AI engine', 'Ollama']])).text, /AI engine on your computer \(Ollama\)/);
  assert.match(row(base([['AI chat widget', 'Intercom Fin']])).text, /AI chat widget: Intercom Fin/);
  assert.match(row(base([['AI-looking endpoint', 'AI-named API path']])).text, /1 AI-looking endpoint$/);
  const kindsOnly = row(base([], { aiKinds: [{ kind: 'K', confidence: 'likely' }] }));
  assert.equal(kindsOnly.text, 'K (likely)');
  assert.equal(kindsOnly.count, 1);
  const red = row(base([], { exposedKeys: [{ kind: 'OpenAI-style secret key' }] }));
  assert.equal(red.level, 'red');
  const noKinds = base([]); delete noKinds.network.aiKinds;
  assert.equal(row(noKinds).level, 'green');
  const s = scorePage({ privacy: { counts: { known: 12 } }, network: { ...base([]).network, counts: { thirdPartyHosts: 25 } } });
  assert.deepEqual(s.cats.map(c => c.level), ['red', 'green', 'red']);
  assert.deepEqual(scorePage({ privacy: { counts: { known: 2 } }, network: { ...base([]).network, counts: { thirdPartyHosts: 8 } } }).cats.map(c => c.level), ['yellow', 'green', 'yellow']);
});

test('signals: sparse and edge snapshots', () => {
  assert.equal(isLocalHost(undefined), false);
  assert.equal(isLocalHost('172.20.0.1'), true);
  assert.equal(isLocalHost('172.40.0.1'), false);
  assert.equal(isLocalHost('169.254.1.1'), true);
  assert.equal(isLocalHost('0.0.0.0'), true);
  assert.equal(isLocalHost('8.8.8.8'), false);
  assert.deepEqual(titleDomainMismatch('x', 'bad'), []);
  assert.deepEqual(titleDomainMismatch(undefined, 'https://a.com/'), []);
  assert.deepEqual(analyzeSignals({ url: 'bad' }), { findings: [], counts: { high: 0, medium: 0, info: 0 } });

  const s = analyzeSignals({
    url: 'http://shop.example.com/',
    title: 'other.com mirror',
    requests: [{ url: 'http://localhost:11434/api/tags' }, { url: 'bad' }, { url: 'https://ads.x.com/d.php?z=1', type: 'iframe' }, { url: 'bad', type: 'iframe' }],
    forms: [{ action: 'http://[bad' }, { action: '/login', hasPassword: true }, { action: 'https://other.org/p', method: 'post' }],
    links: [{ href: 'https://ads.y.com/d.php?z=9' }, { href: 'bad?zoneid=1' }, { href: 'https://shop.x.com/?ref_id=1' }, { href: 'mailto:a@b.c' }],
    scripts: [{ src: 'https://cdn.z.com/a.js', integrity: false }, {}],
  });
  const titles = s.findings.map(f => f.title);
  for (const t of ['Talks to an AI engine on your computer (Ollama)', 'Page title names a different website', 'Password form sends to another site or insecurely',
    'Form posts to another site', 'Password field on an unencrypted page', 'Links that go through ad redirects', 'Affiliate / referral links',
    'Ad frames loaded through click redirects', 'Third-party scripts without integrity checks']) assert.ok(titles.includes(t), t);
  assert.ok(s.findings.find(f => f.title === 'Links that go through ad redirects').evidence.some(x => x.startsWith('? —')));
  // A local page is not flagged for contacting local hosts.
  assert.equal(analyzeSignals({ url: 'http://localhost:3000/', requests: [{ url: 'http://localhost:11434/api/tags' }] }).counts.medium, 0);
});

test('trackers: unparsable page URL and sameOwner edge cases', () => {
  const t = analyzeTrackers({ url: 'bad', scripts: [{ src: 'https://www.google-analytics.com/analytics.js' }] });
  assert.equal(t.counts.known, 1);
  assert.deepEqual(analyzeTrackers({ url: 'https://a.com/' }).counts, { known: 0, thirdPartyHosts: 0, byCategory: {} });
  assert.equal(sameOwner('.com', 'a.com'), false);
  assert.equal(sameOwner('x.a.com', 'a.com'), true);
});

test('text: digits, one-letter words, vowel-less words, empty CJK', () => {
  assert.deepEqual(tokenize('2024 a b solar'), ['solar']);
  assert.equal(readability('Tsktsk tsktsk.').words, 2);
});

test('render: every network section, plural titles, signal evidence', () => {
  const ai = [
    ['direct AI API call', 'OpenAI'], ['direct AI API call', 'Anthropic'], ['AI-looking endpoint', 'ep'], ['streamed reply', 's'],
    ['hidden-AI clue', 'h'], ['built-in browser AI', 'b'], ['local AI engine', 'l'], ['embedded AI app', 'f'], ['GPU compute', 'g'],
    ['in-browser AI model', 'm'], ['AI chat widget', 'w'],
  ].map(([kind, name]) => ({ kind, name, evidence: ['ev'] }));
  const n = {
    counts: { requests: 1, hosts: 2, thirdPartyHosts: 1, scripted: 1, byType: {} },
    hosts: Array.from({ length: 42 }, (_, i) => ({ host: `h${i}`, thirdParty: i % 2 === 0, scripted: 0, total: 1, types: { fetch: 1 } })),
    ai, aiSite: 'S', aiKinds: [{ kind: 'AI model running in your browser', confidence: 'likely', why: 'w' }],
    aiSignals: ['sig'], exposedKeys: [{ kind: 'k', masked: 'm' }], storageMB: 150, builtInAiAvailable: ['Prompt'],
    declaredConnectSrc: [], preconnectHosts: ['p.com'], possiblyTruncated: true,
  };
  const html = networkBlock(n, { interactive: true, watching: true });
  for (const want of ['Stop watching', 'about 250 request records', 'Direct AI calls', 'This site is an AI service', 'AI-looking endpoints',
    'What kind of AI', 'Streamed replies', 'Clues that can hide AI', 'Built-in browser AI used', 'AI engine on your computer', 'Embedded AI app',
    'GPU compute', 'AI model running in your browser', 'AI chat widgets', 'Possible API keys', 'Built-in AI available', '2 more hosts', 'pre-connect'])
    assert.ok(html.includes(want), want);
  assert.ok(!html.includes('stores 150 MB')); // an in-browser model is already shown
  assert.ok(networkBlock({ ...n, ai: [], aiKinds: [], aiSite: null, aiSignals: [], exposedKeys: [], builtInAiAvailable: undefined, hosts: [],
    declaredConnectSrc: ['c.com'], preconnectHosts: [] }).includes('stores 150 MB'));
  assert.ok(networkBlock({ ...n, ai: [], aiKinds: undefined, aiSite: null, aiSignals: [], exposedKeys: [], storageMB: null, hosts: [],
    declaredConnectSrc: [], preconnectHosts: [] }, { interactive: true }).includes('Watch live while'));
  assert.equal(networkTitle(n), 'Network — 2 hosts · 2 AI services');
  assert.equal(networkTitle({ ...n, counts: { ...n.counts, hosts: 1 }, ai: [ai[0]] }), 'Network — 1 host · 1 AI service');
  assert.equal(networkTitle(null), 'Network — 0 hosts');
  assert.equal(signalsTitle(null), 'Suspicious signals');
  assert.match(signalsBlock({ findings: [{ severity: 'info', title: 't', detail: 'd', evidence: ['a', 'b'] }] }), /a · b/);
  assert.match(pageActions({ network: n }), /AI info/);
  assert.doesNotMatch(pageActions({}), /AI info/);
  const sb = scoreBlock({ privacy: { counts: { known: 120, thirdPartyHosts: 0, byCategory: {} } } });
  assert.match(sb, /99\+/);
});

test('render: CJK stats, long tables, single tracker, no network', () => {
  const r = buildPageReport({ url: 'https://ex.jp/', title: 'T', text: '今日は晴れです。明日は雨が降るでしょう。' });
  r.data.tables = [{ rows: Array.from({ length: 10 }, (_, i) => [`r${i}`, 'x']) }];
  r.data.privacy = { counts: { known: 1, thirdPartyHosts: 0, byCategory: {} }, trackers: [{ name: 'GA', category: 'analytics', evidence: ['g.com'] }], thirdPartyHosts: [] };
  r.data.network = null;
  r.generatedAt = 'not a date';
  const html = renderPageReport(r);
  for (const want of ['Characters', '2 more rows', '1</strong> known tracker found', 'Re-run the report to see network activity', 'Invalid Date'])
    assert.ok(html.includes(want), want);
});

test('regressions: malformed affiliate link or script src no longer crash signals; bad page URL no longer crashes network', () => {
  const s = analyzeSignals({ url: 'https://a.com/', links: [{ href: 'http://[bad?ref_id=1' }, { href: 'https://b.com/?ref_id=2' }],
    scripts: [{ src: 'http://[bad', integrity: false }, { src: 'https://c.com/x.js', integrity: false }, { src: 'https://a.com/own.js', integrity: false }] });
  assert.deepEqual(s.findings.find(f => f.title === 'Affiliate / referral links').evidence, ['b.com']);
  assert.deepEqual(s.findings.find(f => f.title === 'Third-party scripts without integrity checks').evidence, ['c.com']);
  const n = analyzeNetwork({ url: 'bad', requests: [{ url: 'https://x.com/a', type: 'image' }] });
  assert.equal(n.hosts[0].thirdParty, true);
});

test('remaining edges: missing url, ? host for bulk, GPU-only storage clue, duplicates, popups, entities', () => {
  assert.equal(analyzeNetwork({}).aiSite, null);
  const bulk = analyzeNetwork({ url: 'https://a.com/', requests: [
    { url: 'http://[bad', type: 'fetch', size: 80e6 }, { url: 'https://a.com/x', type: 'fetch', size: 30e6 }, { url: 'https://a.com/y', type: 'fetch', size: 1e6 }] });
  assert.equal(bulk.ai.find(a => /large data downloads/.test(a.name)).evidence[0], '? 80 MB, a.com 31 MB');
  const gpu = analyzeNetwork({ url: 'https://a.com/', aiProbe: { calls: { 'WebGPU requestAdapter': 1 } }, storageMB: 700 });
  assert.ok(kinds(gpu).includes('hidden-AI clue: large hidden storage (700 MB)'));
  assert.deepEqual(linkStats({ url: 'https://a.com/', links: ['https://b.com/', 'https://c.com/', 'https://c.com/2', 'https://d.com/'].map(href => ({ href })) }).topDomains,
    [{ host: 'c.com', count: 2 }, { host: 'b.com', count: 1 }, { host: 'd.com', count: 1 }]);
  const rep = 'Solar panels convert sunlight into electricity for homes. ';
  assert.equal(summarize(rep + rep + 'Batteries store the extra electricity for the night time hours.').length, 2);
  assert.match(popupFinding(1).detail, /1 new tab was opened.*open it yourself/);
  assert.match(popupFinding(3).detail, /3 new tabs were opened.*open them yourself/);
  assert.equal(signalsBlock(null).includes('Re-run'), true);
  assert.doesNotMatch(signalsBlock({ findings: [{ severity: 'high', title: 't', detail: 'd', evidence: [] }] }), /mono muted/);
  const r = buildPageReport({ url: 'https://a.com/', text: 'Call us on 2026-01-05 about the $25 plan at help@a.com.' });
  assert.match(renderPageReport(r), /<strong>Emails:<\/strong> <span class="chip mono">help@a.com<\/span>/);
  const t = analyzeTrackers({ url: 'https://a.com/', resources: ['bad', 'ftp://www.google-analytics.com/x'] });
  assert.equal(t.counts.known, 0);
});
