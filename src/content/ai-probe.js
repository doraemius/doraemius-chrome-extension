// Runs in the PAGE's own JavaScript world (world: 'MAIN'). Some AI use leaves no readable network trace:
// built-in browser AI makes no request, WebSockets/WebRTC/EventSource streams are not in the request log, // no-network-check: allow (observes the page's own use; opens nothing)
// and in-browser models load through WebAssembly and WebGPU. This installs light wrappers once and keeps
// COUNTS, host names and short classifications in memory on the page. Never prompt text, never message
// contents, never shader source. Only activity after the first Analyze click is seen.
// Self-contained: Chrome serializes this function.

export function aiProbe() {
  const KEY = Symbol.for('doraemius.aiProbe');
  const S = window[KEY] || (window[KEY] = {
    since: Date.now(), installed: false, calls: {}, sockets: {}, streams: {}, rtc: 0, workers: [], wasm: [], shaders: { count: 0, nn: {} },
  });
  const bump = (obj, k, n = 1) => { obj[k] = (obj[k] || 0) + n; };
  const hostOf = u => { try { return new URL(u, location.href).host; } catch { return '?'; } };
  const APIS = ['LanguageModel', 'Summarizer', 'Translator', 'LanguageDetector', 'Writer', 'Rewriter', 'Proofreader'];
  const available = APIS.filter(a => typeof window[a] === 'function' || typeof window[a] === 'object');
  if (window.ai && typeof window.ai === 'object') available.push('window.ai');

  if (!S.installed) {
    S.installed = true;
    const wrap = (obj, method, after) => {
      try {
        const orig = obj && obj[method];
        if (typeof orig !== 'function' || orig.__doraemius) return;
        const w = function (...args) {
          const out = orig.apply(this, args);
          try { after(args, out, this); } catch { /* never break the page */ }
          return out;
        };
        w.__doraemius = true;
        obj[method] = w;
      } catch { /* frozen */ }
    };
    const wrapCtor = (name, after) => {
      const Orig = /** @type {any} */ (window)[name];
      if (typeof Orig !== 'function' || Orig.__doraemius) return;
      try {
        const W = new Proxy(Orig, { construct(t, args, nt) { const o = Reflect.construct(t, args, nt); try { after(args, o); } catch {} return o; } });
        W.__doraemius = true;
        /** @type {any} */ (window)[name] = W;
      } catch {}
    };

    // Built-in browser AI.
    for (const api of APIS) if (window[api]) wrap(window[api], 'create', () => bump(S.calls, `${api} (built-in browser AI)`));
    if (window.ai) for (const k of ['languageModel', 'summarizer', 'translator', 'writer', 'rewriter']) if (window.ai[k]) wrap(window.ai[k], 'create', () => bump(S.calls, `window.ai.${k} (built-in browser AI)`));

    // Persistent channels that can carry AI traffic invisibly.
    wrapCtor('WebSocket', args => bump(S.sockets, hostOf(args[0]))); // no-network-check: allow (counts the page's own connections; opens none)
    wrapCtor('EventSource', args => { let p = ''; try { p = new URL(args[0], location.href).pathname.slice(0, 60); } catch {} bump(S.streams, hostOf(args[0]) + p); }); // no-network-check: allow (counts the page's own connections; opens none)
    if (window.RTCPeerConnection) wrap(RTCPeerConnection.prototype, 'createDataChannel', () => { S.rtc++; }); // no-network-check: allow (counts the page's own connections; opens none)

    // Background workers (where in-browser models usually run).
    for (const name of ['Worker', 'SharedWorker']) wrapCtor(name, args => {
      if (S.workers.length >= 20) return;
      const raw = String((args[0] && args[0].href) || args[0] || '');
      let src = raw.startsWith('blob:') ? 'blob (generated in the page)' : raw.startsWith('data:') ? 'data URL' : '';
      if (!src) { try { const u = new URL(raw, location.href); src = u.host + '/' + u.pathname.split('/').pop().slice(0, 50); } catch { src = '?'; } }
      S.workers.push({ kind: name, src });
    });

    // WebAssembly: size + what the module's import/export NAMES say it is (names survive minification
    // because JavaScript has to call them).
    const classify = mod => {
      let names = '';
      try { names = WebAssembly.Module.exports(mod).concat(WebAssembly.Module.imports(mod)).map(x => x.name).join(' '); } catch {}
      const kinds = [];
      if (/ggml|llama|gguf|wllama/i.test(names)) kinds.push('llama.cpp');
      if (/whisper/i.test(names)) kinds.push('whisper.cpp');
      if (/\bOrt[A-Z]|onnx/i.test(names)) kinds.push('ONNX Runtime');
      if (/TVM|tvmjs|mlc/i.test(names)) kinds.push('WebLLM / MLC (TVM)');
      if (/tflite|xnn|mediapipe/i.test(names)) kinds.push('TensorFlow Lite / MediaPipe');
      if (/sentencepiece|tokeniz/i.test(names)) kinds.push('tokenizer');
      return { kinds, symbols: names ? names.split(' ').length : 0 };
    };
    const recordWasm = (bytes, out) => {
      Promise.resolve(out).then(res => {
        const mod = res instanceof WebAssembly.Module ? res : res && res.module;
        if (!mod || S.wasm.length >= 20) return;
        S.wasm.push({ mb: bytes ? Math.round(bytes / 1e5) / 10 : null, ...classify(mod) });
      }).catch(() => {});
    };
    const size = src => (src && (src.byteLength || (src.buffer && src.buffer.byteLength))) || 0;
    if (window.WebAssembly) {
      wrap(WebAssembly, 'compile', (args, out) => recordWasm(size(args[0]), out));
      wrap(WebAssembly, 'instantiate', (args, out) => { if (!(args[0] instanceof WebAssembly.Module)) recordWasm(size(args[0]), out); });
      wrap(WebAssembly, 'compileStreaming', (args, out) => recordWasm(0, out));
      wrap(WebAssembly, 'instantiateStreaming', (args, out) => recordWasm(0, out));
    }

    // WebGPU: count compute shaders and look for neural-network math words in them (counts only).
    const NN = ['matmul', 'gemm', 'softmax', 'attention', 'rms_norm', 'rmsnorm', 'layer_norm', 'rope', 'dequant', 'gelu', 'silu', 'kv_cache'];
    const wrapDevice = dev => wrap(dev, 'createShaderModule', args => {
      S.shaders.count++;
      const code = String((args[0] && args[0].code) || '').toLowerCase();
      for (const w of NN) if (code.includes(w)) bump(S.shaders.nn, w);
    });
    const wrapAdapter = ad => ad && wrap(ad, 'requestDevice', (a, out) => { bump(S.calls, 'WebGPU device (GPU compute)'); Promise.resolve(out).then(d => d && wrapDevice(d)).catch(() => {}); });
    if (navigator.gpu) wrap(navigator.gpu, 'requestAdapter', (a, out) => Promise.resolve(out).then(wrapAdapter).catch(() => {}));
  }
  return {
    available, since: S.since, calls: { ...S.calls }, sockets: { ...S.sockets }, streams: { ...S.streams }, rtc: S.rtc,
    workers: S.workers.slice(), wasm: S.wasm.slice(), shaders: { count: S.shaders.count, nn: { ...S.shaders.nn } },
  };
}
