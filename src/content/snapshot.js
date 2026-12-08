// Injected with chrome.scripting.executeScript({func: takeSnapshot}) on the active tab.
// Must stay self-contained (no imports, no outer variables): Chrome serializes the function.
// Reads the page only; changes nothing and sends nothing anywhere.

export async function takeSnapshot() {
  const MAX_TEXT = 400000;
  const clean = s => (s || '').replace(/\s+/g, ' ').trim();
  const visible = el => {
    if (!el.getClientRects().length) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none';
  };

  // Main content root: <article>/<main> if substantial, else body.
  const candidates = /** @type {HTMLElement[]} */ ([...document.querySelectorAll('article, main, [role="main"]')])
    .filter(visible)
    .sort((a, b) => (b.innerText || '').length - (a.innerText || '').length);
  const bodyLen = (document.body && document.body.innerText || '').length;
  const root = candidates[0] && (candidates[0].innerText || '').length > bodyLen * 0.3
    ? candidates[0] : document.body;

  const SKIP = 'nav, header, footer, aside, script, style, noscript, svg, form, [aria-hidden="true"]';
  const blocks = [];
  if (root) {
    root.querySelectorAll('h1, h2, h3, h4, h5, h6, p, li, blockquote, pre, td, dd, figcaption').forEach(/** @param {HTMLElement} el */ el => {
      if (el.closest(SKIP) && el.closest(SKIP) !== root) return;
      if (!visible(el)) return;
      // Avoid double-counting nested blocks (e.g. <p> inside <li>).
      if (el.parentElement && el.parentElement.closest('p, li, blockquote, pre') && !/^H\d$/.test(el.tagName)) return;
      const t = clean(el.innerText);
      if (t) blocks.push({ tag: el.tagName.toLowerCase(), text: t });
    });
  }
  let text = blocks.filter(b => !/^h\d$/.test(b.tag) && b.tag !== 'td').map(b => b.text).join('\n');
  if (text.length < 200 && root) text = clean(root.innerText); // fallback for div-only pages
  text = text.slice(0, MAX_TEXT);

  const headings = /** @type {HTMLElement[]} */ ([...document.querySelectorAll('h1, h2, h3, h4, h5, h6')])
    .filter(visible)
    .map((h, i) => {
      if (!h.id) h.dataset.doraemiusAnchor = String(i);
      return { level: +h.tagName[1], text: clean(h.innerText).slice(0, 200), id: h.id || '', index: i };
    })
    .filter(h => h.text)
    .slice(0, 300);

  const tables = [...document.querySelectorAll('table')]
    .filter(t => visible(t) && !t.closest('.navbox, .vertical-navbox, .metadata, [role="presentation"], [role="navigation"]') && !t.querySelector('table'))
    .slice(0, 50).map(t => {
    const rows = [...t.rows].slice(0, 2000).map(r => [...r.cells].map(c => clean(c.innerText)));
    const caption = clean(t.caption && t.caption.innerText) || '';
    return { caption, rows };
  }).filter(t => t.rows.length >= 2 && Math.max(...t.rows.map(r => r.length)) >= 2);

  const links = /** @type {HTMLAnchorElement[]} */ ([...document.querySelectorAll('a[href]')]).slice(0, 5000).map(a => ({
    href: a.href,
    text: clean(a.innerText).slice(0, 120),
  })).filter(l => /^https?:/.test(l.href));

  const images = [...document.images].slice(0, 2000);
  const scripts = [...document.scripts].slice(0, 500).map(s => s.src
    ? { src: s.src, integrity: !!s.integrity }
    : { inline: (s.textContent || '').slice(0, 4000) });
  const iframes = [...document.querySelectorAll('iframe')].slice(0, 200).map(f => {
    const r = f.getBoundingClientRect();
    return { src: f.src || '', sandbox: f.hasAttribute('sandbox'), w: Math.round(r.width), h: Math.round(r.height) };
  });
  const forms = [...document.forms].slice(0, 100).map(f => ({
    action: f.action || location.href,
    method: (f.method || 'get').toLowerCase(),
    hasPassword: !!f.querySelector('input[type="password"]'),
  }));
  const markers = [...document.querySelectorAll('[class*="popunder" i], [id*="popunder" i], [class*="pop-under" i], [id*="pop-under" i]')]
    .slice(0, 20).map(el => (el.id ? '#' + el.id : '') + (typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0, 3).join('.') : ''));
  const blankLinks = /** @type {HTMLAnchorElement[]} */ ([...document.querySelectorAll('a[target="_blank"]')]);
  const blank = { total: blankLinks.length, noOpener: blankLinks.filter(a => !/noopener|noreferrer/i.test(a.rel)).length };
  const metaRefresh = /** @type {HTMLMetaElement[]} */ ([...document.querySelectorAll('meta[http-equiv]')])
    .filter(m => /refresh/i.test(m.httpEquiv)).map(m => (m.content || '').slice(0, 200));
  const entries = /** @type {PerformanceResourceTiming[]} */ (performance.getEntriesByType('resource'));
  const resources = entries.slice(0, 3000).map(r => r.name);
  const requests = entries.slice(0, 3000).map(r => ({
    url: r.name.slice(0, 500),
    type: r.initiatorType || 'other',
    start: Math.round(r.startTime),
    status: typeof r.responseStatus === 'number' ? r.responseStatus : null,
    ct: (r.contentType || '').slice(0, 60),
    size: r.decodedBodySize || 0,
    recv: r.responseEnd && r.responseStart ? Math.round(r.responseEnd - r.responseStart) : 0,
  }));
  const metaCsp = /** @type {HTMLMetaElement[]} */ ([...document.querySelectorAll('meta[http-equiv]')])
    .filter(m => /content-security-policy/i.test(m.httpEquiv))
    .map(m => m.content || '').join('; ');
  const hints = /** @type {HTMLLinkElement[]} */ ([...document.querySelectorAll('link[rel~="preconnect"], link[rel~="dns-prefetch"]')])
    .map(l => l.href).filter(Boolean).slice(0, 100);

  // Cache Storage names (same origin). In-browser AI (WebLLM, Transformers.js) keeps model files here,
  // and its downloads often run in a worker, invisible to the page's request log. Names only.
  let cacheNames = [];
  try {
    if (self.caches) cacheNames = await Promise.race([caches.keys(), new Promise(r => setTimeout(() => r([]), 500))]);
  } catch { /* storage blocked */ }

  // Addresses stored in the browser cache that look like model files (names only; other entries are not kept).
  const cachedModelUrls = [];
  let cachedEntries = 0;
  try {
    const MODEL = /\.(onnx|gguf|safetensors|tflite|task)(\?|$)|params_shard_\d+|ndarray-cache|tensor-cache|mlc-chat-config|tokenizer\.json|\/resolve\/main\//i;
    const scan = (async () => {
      for (const name of cacheNames.slice(0, 30)) {
        const reqs = await (await caches.open(name)).keys();
        cachedEntries += reqs.length;
        for (const q of reqs) if (MODEL.test(q.url) && cachedModelUrls.length < 40) cachedModelUrls.push(q.url.slice(0, 300));
        if (cachedEntries > 5000) break;
      }
    })();
    await Promise.race([scan, new Promise(r => setTimeout(r, 800))]);
  } catch {}
  let storageMB = null, dbNames = [];
  try { const est = await Promise.race([navigator.storage.estimate(), new Promise(r => setTimeout(() => r(null), 500))]); if (est) storageMB = Math.round(est.usage / 1e6); } catch {}
  try { if (indexedDB.databases) dbNames = (await Promise.race([indexedDB.databases(), new Promise(r => setTimeout(() => r([]), 500))])).map(d => d.name).filter(Boolean); } catch {}

  // Origin private file system (OPFS) top-level names: wllama / llama.cpp-in-browser apps keep models here.
  let opfsNames = [];
  try {
    if (navigator.storage?.getDirectory) {
      const list = (async () => { const out = []; const dir = await navigator.storage.getDirectory(); for await (const k of dir.keys()) { out.push(k); if (out.length >= 30) break; } return out; })();
      opfsNames = await Promise.race([list, new Promise(r => setTimeout(() => r([]), 500))]);
    }
  } catch {}

  return {
    cacheNames: cacheNames.slice(0, 30),
    cachedModelUrls,
    cachedEntries,
    opfsNames,
    storageMB,
    dbNames: dbNames.slice(0, 30),
    url: location.href,
    title: document.title,
    metaDesc: (document.querySelector('meta[name=description],meta[property="og:description"]')?.getAttribute('content') || '').slice(0, 300),
    placeholders: [...document.querySelectorAll('textarea,[contenteditable="true"],input:not([type]),input[type=text],input[type=search]')]
      .map(e => e.getAttribute('placeholder') || e.getAttribute('aria-label') || e.getAttribute('data-placeholder') || '').filter(Boolean).slice(0, 8).map(s => s.slice(0, 80)),
    lang: document.documentElement.lang || '',
    capturedAt: new Date().toISOString(),
    text,
    blocks: blocks.slice(0, 5000),
    headings,
    tables,
    links,
    imageCount: images.length,
    imagesMissingAlt: images.filter(i => !i.hasAttribute('alt')).length,
    scripts,
    resources,
    requests,
    metaCsp,
    hints,
    iframes,
    forms,
    markers,
    blank,
    metaRefresh,
  };
}

export function scrollToHeading(index, id) {
  const el = id ? document.getElementById(id) : document.querySelector(`[data-doraemius-anchor="${index}"]`);
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  return !!el;
}

/**
 * Live watch: installs a PerformanceObserver (once) that records new requests, and returns
 * everything recorded after `since`. Passive: reads the browser's own request log, changes nothing.
 */
export function collectRequests(since) {
  const KEY = '__doraemiusNet';
  if (!window[KEY]) {
    const log = [];
    window[KEY] = log;
    try {
      new PerformanceObserver(list => {
        for (const r of /** @type {PerformanceResourceTiming[]} */ (list.getEntries())) {
          if (log.length >= 5000) break;
          log.push({ url: r.name.slice(0, 500), type: r.initiatorType || 'other', start: Math.round(r.startTime),
            status: typeof r.responseStatus === 'number' ? r.responseStatus : null,
            ct: (r.contentType || '').slice(0, 60), size: r.decodedBodySize || 0,
            recv: r.responseEnd && r.responseStart ? Math.round(r.responseEnd - r.responseStart) : 0 });
        }
      }).observe({ type: 'resource', buffered: true });
    } catch { /* PerformanceObserver unavailable */ }
  }
  return { url: location.href, items: window[KEY].slice(since) };
}

/**
 * "AI info" for page-run AI: types the question into the page's own chat box and sends it.
 * Only offered when the AI runs on this device (in-browser model or local engine), so the text stays local.
 * Self-contained (serialized by Chrome).
 */
export function askPageAi(prompt) {
  const vis = el => { const r = el.getBoundingClientRect(); return r.width > 80 && r.height > 16 && getComputedStyle(el).visibility !== 'hidden'; };
  const cands = /** @type {(HTMLInputElement | HTMLTextAreaElement)[]} */ ([...document.querySelectorAll('textarea, [contenteditable="true"], [contenteditable=""], input[type="text"], input:not([type])')])
    .filter(el => !el.disabled && !el.readOnly && vis(el))
    .sort((a, b) => b.getBoundingClientRect().bottom - a.getBoundingClientRect().bottom);
  const box = cands[0];
  if (!box) return { ok: false, why: 'No chat box found on this page.' };
  box.focus();
  if (box.isContentEditable) {
    box.textContent = prompt;
  } else {
    const proto = box.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(box, prompt);
  }
  box.dispatchEvent(new InputEvent('input', { bubbles: true, data: prompt, inputType: 'insertText' }));
  // Prefer a clearly labelled send button closest to the box; otherwise press Enter.
  const br = box.getBoundingClientRect();
  const label = b => ((b.getAttribute('aria-label') || '') + ' ' + (b.title || '') + ' ' + (b.innerText || '')).trim();
  const send = /** @type {HTMLButtonElement[]} */ ([...document.querySelectorAll('button, [role="button"]')])
    .filter(b => !b.disabled && b.getClientRects().length && (/\b(send|submit)\b|发送|送信|傳送/i.test(label(b)) || (b.type === 'submit' && box.form && b.form === box.form)))
    .map(b => { // gap between the two boxes (0 when touching or overlapping)
      const r = b.getBoundingClientRect();
      const dx = Math.max(0, r.left - br.right, br.left - r.right), dy = Math.max(0, r.top - br.bottom, br.top - r.bottom);
      return { b, d: Math.hypot(dx, dy) };
    })
    .filter(x => x.d < 400)
    .sort((x, y) => x.d - y.d)[0]?.b;
  setTimeout(() => {
    if (send) send.click();
    else box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
  }, 150);
  return { ok: true, via: send ? 'send button' : 'Enter key' };
}

/** "AI info" for the browser's built-in AI: asks it directly in the page world. Returns the answer text. */
export async function askBuiltInAi(prompt) {
  if (typeof LanguageModel === 'undefined') return { ok: false, why: 'The built-in Prompt API is not available in this browser.' };
  try {
    if ((await LanguageModel.availability()) === 'unavailable') return { ok: false, why: 'The built-in model is unavailable on this device.' };
    const s = await LanguageModel.create();
    const text = await s.prompt(prompt);
    s.destroy && s.destroy();
    return { ok: true, text: String(text).slice(0, 6000) };
  } catch (e) { return { ok: false, why: String(e && e.message || e) }; }
}
