// Runs in the PAGE's own JavaScript world (world: 'MAIN'), because built-in browser AI (Prompt, Summarizer,
// Translator… APIs) makes no network requests: the only way to see it is to notice the calls.
// Installs light wrappers once, counts calls in memory on the page, and reports counts only (never text).
// Self-contained: Chrome serializes this function.

export function aiProbe() {
  const KEY = Symbol.for('doraemius.aiProbe');
  const state = window[KEY] || (window[KEY] = { since: Date.now(), calls: {}, installed: false });
  const bump = name => { state.calls[name] = (state.calls[name] || 0) + 1; };
  const available = [];
  const APIS = ['LanguageModel', 'Summarizer', 'Translator', 'LanguageDetector', 'Writer', 'Rewriter', 'Proofreader'];
  for (const api of APIS) if (typeof window[api] === 'function' || typeof window[api] === 'object') available.push(api);
  if (window.ai && typeof window.ai === 'object') available.push('window.ai');
  if (!state.installed) {
    state.installed = true;
    const wrap = (obj, method, label) => {
      try {
        const orig = obj && obj[method];
        if (typeof orig !== 'function' || orig.__doraemius) return;
        const w = function (...args) { bump(label); return orig.apply(this, args); };
        w.__doraemius = true;
        obj[method] = w;
      } catch { /* frozen or not writable */ }
    };
    for (const api of APIS) if (window[api]) wrap(window[api], 'create', `${api} (built-in browser AI)`);
    if (window.ai) for (const k of ['languageModel', 'summarizer', 'translator', 'writer', 'rewriter']) if (window.ai[k]) wrap(window.ai[k], 'create', `window.ai.${k} (built-in browser AI)`);
    if (navigator.gpu) wrap(navigator.gpu, 'requestAdapter', 'WebGPU (GPU compute, often used to run AI models)');
  }
  return { available, calls: { ...state.calls }, since: state.since };
}
