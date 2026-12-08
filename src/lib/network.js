// Network section: where the page sent requests, direct AI-service calls, declared destinations.
// Input is the browser's own request log (Resource Timing), so it shows destinations, never contents.
import { siteOf, sameOwner } from './trackers.js';
import { redactEmbeddedIp } from './format.js';

export const RESOURCE_BUFFER_DEFAULT = 250;
const SCRIPTED = new Set(['fetch', 'xmlhttprequest', 'beacon']);

// [name, host suffixes or regexes]. Curated, incomplete; written for this project.
export const AI_PROVIDERS = [
  ['OpenAI', ['api.openai.com']],
  ['Azure OpenAI', [/\.openai\.azure\.com$/, /\.cognitiveservices\.azure\.com$/]],
  ['Anthropic', ['api.anthropic.com']],
  ['Google Gemini', ['generativelanguage.googleapis.com']],
  ['Google Vertex AI', [/(^|\.)aiplatform\.googleapis\.com$/]],
  ['AWS Bedrock', [/^bedrock-runtime\.[a-z0-9-]+\.amazonaws\.com$/]],
  ['Mistral', ['api.mistral.ai']],
  ['Cohere', ['api.cohere.com', 'api.cohere.ai']],
  ['Groq', ['api.groq.com']],
  ['DeepSeek', ['api.deepseek.com']],
  ['xAI', ['api.x.ai']],
  ['Perplexity', ['api.perplexity.ai']],
  ['OpenRouter', ['openrouter.ai']],
  ['Together AI', ['api.together.xyz', 'api.together.ai']],
  ['Fireworks AI', ['api.fireworks.ai']],
  ['Replicate', ['api.replicate.com']],
  ['Hugging Face Inference', ['api-inference.huggingface.co', 'router.huggingface.co']],
  ['ElevenLabs', ['api.elevenlabs.io']],
  ['Alibaba DashScope (Qwen)', ['dashscope.aliyuncs.com', 'dashscope-intl.aliyuncs.com']],
  ['Moonshot (Kimi)', ['api.moonshot.cn', 'api.moonshot.ai']],
  ['Zhipu (GLM)', ['open.bigmodel.cn']],
];

export const AI_WIDGETS = [
  ['Intercom (Fin AI agent)', ['intercom.io', 'intercomcdn.com']],
  ['Drift', ['drift.com', 'driftt.com']],
  ['Ada', ['ada.support']],
  ['Tidio (Lyro)', ['tidio.co', 'tidiochat.com']],
  ['Chatbase', ['chatbase.co']],
  ['Botpress', ['botpress.cloud']],
  ['Voiceflow', ['voiceflow.com']],
  ['Zendesk (AI agents)', ['zdassets.com', 'zendesk.com']],
  ['LivePerson', ['liveperson.net', 'lpsnmedia.net']],
  ['Kore.ai', ['kore.ai']],
  ['Forethought', ['forethought.ai']],
  ['Qualified (Piper AI SDR)', ['qualified.com']],
  ['Crisp', ['crisp.chat']],
  ['Sierra', ['sierra.chat']],
  ['Decagon', ['decagon.ai']],
  ['Salesforce Agentforce / Einstein', ['my.salesforce-scrt.com', /\.embeddedservice\.salesforce\.com$/]],
  ['HubSpot chat (Breeze)', ['usemessages.com']],
];

// Sites that ARE an AI product: their chat traffic goes to their own servers, so it never looks like a
// "direct call to a provider". Named here so the report says so instead of reporting nothing.
export const AI_SITES = [
  ['Claude (Anthropic)', ['claude.ai', 'anthropic.com']],
  ['ChatGPT / OpenAI', ['chatgpt.com', 'openai.com']],
  ['Google Gemini', ['gemini.google.com', 'aistudio.google.com', 'notebooklm.google.com']],
  ['Microsoft Copilot', ['copilot.microsoft.com']],
  ['Perplexity', ['perplexity.ai']],
  ['DeepSeek', ['chat.deepseek.com']],
  ['Grok', ['grok.com']],
  ['Mistral Le Chat', ['chat.mistral.ai']],
  ['Meta AI', ['meta.ai']],
  ['Character.AI', ['character.ai']],
  ['Poe', ['poe.com']],
];

// URL paths that look like a model endpoint on any host (incl. the site's own server). Heuristic.
const AI_PATHS = [
  // First-party chat endpoints of AI sites (path shapes; heuristic, not an exhaustive list).
  [/\/chat_conversations\/[^/]+\/(retry_)?completion\b/, 'Claude chat message sent'],
  [/\/backend-api\/(f\/)?conversation\b/, 'ChatGPT chat message sent'],
  [/StreamGenerate\b/, 'Gemini chat message sent'],
  [/\/perplexity_ask\b/, 'Perplexity question sent'],
  [/\/api\/v0\/chat\/completion\b/, 'DeepSeek chat message sent'],
  [/\/v1\/chat\/completions\b/, 'OpenAI-style chat completions endpoint'],
  [/\/v1\/(responses|completions|embeddings)\b/, 'OpenAI-style model endpoint'],
  [/\/v1\/messages\b/, 'Anthropic-style messages endpoint'],
  [/:(stream)?generateContent\b/, 'Gemini-style generateContent endpoint'],
  [/\/backend-api\/(f\/)?conversation\b/, 'ChatGPT conversation endpoint'],
  [/\/api\/organizations\/[^/]+\/chat_conversations\/[^/]+\/completion\b/, 'Claude completion endpoint'],
  [/\/(api|v\d)\/(llm|genai|gen-ai|ai-assistant|copilot|chat-?completion|inference)(\/|$|\?)/i, 'AI-named API path'],
];

// Inline-script signals. Matching only; keys are masked before they leave this module.
const SDK_SIGNALS = [
  ['dangerouslyAllowBrowser', 'An AI SDK is configured to run in the browser (OpenAI/Anthropic SDK flag)'],
  ['api.openai.com', 'OpenAI API address in page script'],
  ['api.anthropic.com', 'Anthropic API address in page script'],
  ['generativelanguage.googleapis.com', 'Gemini API address in page script'],
  ['anthropic-dangerous-direct-browser-access', 'Anthropic direct-browser-access header in page script'],
];
const KEY_PATTERNS = [
  [/\bsk-ant-[A-Za-z0-9_-]{20,}/g, 'Anthropic API key'],
  [/\bsk-(?:proj-)?[A-Za-z0-9_-]{20,}/g, 'OpenAI-style secret key'],
  [/\bAIza[0-9A-Za-z_-]{35}\b/g, 'Google API key (often intended to be public, e.g. Maps)'],
  [/\bhf_[A-Za-z0-9]{30,}\b/g, 'Hugging Face token'],
  [/\bgsk_[A-Za-z0-9]{40,}\b/g, 'Groq API key'],
];

export function maskKey(k) {
  return k.length <= 10 ? '•••' : `${k.slice(0, 6)}…${k.slice(-2)} (${k.length} chars)`;
}

function parse(url) {
  try { return new URL(url); } catch { return null; }
}

function matchHost(host, pats) {
  return pats.some(p => typeof p === 'string' ? host === p || host.endsWith('.' + p) : p.test(host));
}

/** Hosts allowed by a CSP connect-src directive (meta tag only; header CSPs are not visible to the page). */
export function cspConnectSrc(csp) {
  const m = /(?:^|;)\s*connect-src\s+([^;]*)/i.exec(csp || '');
  return m ? m[1].trim().split(/\s+/).filter(Boolean) : [];
}

/**
 * @param {{url:string, requests?:{url,type,start,status}[], scripts?:{src?,inline?}[], metaCsp?:string, hints?:string[]}} snap
 */
/** Hide account / conversation ids in paths shown in reports (UUIDs, long hex or digit runs). */
export function redactIds(path) {
  return String(path).replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '…').replace(/\b[0-9a-f]{16,}\b|\b\d{6,}\b/gi, '…');
}

// AI engines people run on their own computer; web front-ends (Open WebUI, LibreChat…) call them on localhost.
export const LOCAL_AI_PORTS = { 11434: 'Ollama', 1234: 'LM Studio', 1337: 'Jan', 5001: 'KoboldCpp', 8080: 'llama.cpp / LocalAI', 8000: 'vLLM' };
const LOCAL_AI_PATH = /^\/(api\/(chat|generate|tags|embed|embeddings|show|version|ps)|v1\/(chat\/completions|completions|models|embeddings))\b/;
const LOCAL_HOST = /^(localhost|127\.\d+\.\d+\.\d+|\[::1\]|::1|0\.0\.0\.0)$/;
export function localAiEngine(url) {
  const u = parse(url);
  if (!u || !LOCAL_HOST.test(u.hostname)) return null;
  const name = LOCAL_AI_PORTS[u.port];
  if (name && (LOCAL_AI_PATH.test(u.pathname) || u.port === '11434')) return name;
  return LOCAL_AI_PATH.test(u.pathname) && /\/(chat|generate|completions)/.test(u.pathname) ? 'local AI server' : null;
}
// Hosts that serve embedded AI demo apps (the model runs inside the frame, which this report cannot read).
const AI_FRAME_HOSTS = [/\.hf\.space$/, /(^|\.)huggingface\.co$/, /\.gradio\.live$/, /\.streamlit\.app$/];
const MODEL_STORAGE_MB = 200;

// Downloads of model weights / runtimes for AI that runs inside the browser (WebLLM, Transformers.js, ONNX, MediaPipe).
// Nothing is sent to an AI service, but the page pulls large files and uses your GPU. Heuristic.
const MODEL_FILES = [
  [/\.(onnx|gguf|safetensors|tflite|task)(\?|$)/i, 'model file'],
  [/params_shard_\d+\.bin|ndarray-cache\.json|mlc-chat-config\.json|tokenizer\.json/i, 'model weights (WebLLM / MLC)'],
  [/web-llm|binary-mlc-llm-libs|[-_]webgpu\.wasm/i, 'WebLLM runtime'],
  [/@huggingface\/transformers|@xenova\/transformers|onnxruntime-web|ort-wasm/i, 'Transformers.js / ONNX runtime'],
  [/mediapipe-models|@mediapipe\/tasks-genai/i, 'MediaPipe model'],
];
const MODEL_HOSTS = [/(^|\.)huggingface\.co$/, /(^|\.)hf\.co$/];

export function analyzeNetwork(snap) {
  const page = parse(snap.url);
  const pageSite = page ? siteOf(page.hostname) : '';
  const reqs = (snap.requests || []).filter(r => /^https?:|^wss?:/.test(r.url));

  const hosts = new Map();
  const byType = {};
  for (const r of reqs) {
    const u = parse(r.url);
    if (!u) continue;
    const h = redactEmbeddedIp(u.hostname.toLowerCase());
    if (!hosts.has(h)) hosts.set(h, { host: h, thirdParty: siteOf(h) !== pageSite && !sameOwner(h, page.hostname), total: 0, scripted: 0, types: {} });
    const e = hosts.get(h);
    e.total++;
    if (SCRIPTED.has(r.type)) e.scripted++;
    e.types[r.type] = (e.types[r.type] || 0) + 1;
    byType[r.type] = (byType[r.type] || 0) + 1;
  }
  const hostList = [...hosts.values()].sort((a, b) =>
    b.scripted - a.scripted || Number(b.thirdParty) - Number(a.thirdParty) || b.total - a.total || a.host.localeCompare(b.host));

  const ai = [];
  const addAi = (name, kind, ev) => {
    let f = ai.find(x => x.name === name && x.kind === kind);
    if (!f) ai.push(f = { name, kind, evidence: [] });
    if (!f.evidence.includes(ev) && f.evidence.length < 5) f.evidence.push(ev);
  };
  const pageHost = page ? page.hostname.toLowerCase() : '';
  const models = new Map();
  for (const url of [...reqs.map(r => r.url), ...(snap.scripts || []).map(x => x.src).filter(Boolean)]) {
    const u = parse(url);
    if (!u) continue;
    const h = u.hostname.toLowerCase();
    const hit = MODEL_FILES.find(([re]) => re.test(u.pathname)) || (MODEL_HOSTS.some(re => re.test(h)) && /\/resolve\//.test(u.pathname) ? [null, 'model file'] : null);
    if (!hit) continue;
    const what = hit[1];
    if (!models.has(what)) models.set(what, new Set());
    const set = models.get(what);
    if (set.size < 5) set.add(h + redactIds(u.pathname).slice(0, 70));
  }
  const aiSite = (AI_SITES.find(([, pats]) => matchHost(pageHost, pats)) || [null])[0];
  // On an AI company's own site, its own API hosts are the product, not "a page calling AI directly".
  const OWN = { 'Claude (Anthropic)': ['Anthropic'], 'ChatGPT / OpenAI': ['OpenAI'], 'Google Gemini': ['Google Gemini', 'Google Vertex AI'],
    'Mistral Le Chat': ['Mistral'], 'DeepSeek': ['DeepSeek'], 'Grok': ['xAI'], 'Perplexity': ['Perplexity'] };
  const own = new Set(OWN[aiSite] || []);
  const scriptSrcs = (snap.scripts || []).map(s => s.src).filter(Boolean);
  for (const url of [...reqs.map(r => r.url), ...scriptSrcs]) {
    const u = parse(url);
    if (!u) continue;
    const h = u.hostname.toLowerCase();
    for (const [name, pats] of AI_PROVIDERS) if (matchHost(h, pats)) addAi(name, own.has(name) ? "AI site's own service" : 'direct AI API call', h);
    for (const [name, pats] of AI_WIDGETS) if (matchHost(h, pats)) addAi(name, 'AI chat widget', h);
  }
  for (const [what, set] of models) for (const ev of set) addAi(what, 'in-browser AI model', ev);
  for (const name of snap.opfsNames || []) {
    if (/wllama|llama|gguf|model|onnx|mlc|transformers/i.test(name)) addAi('model files in this site\'s private file storage', 'in-browser AI model', `files: ${String(name).slice(0, 60)}`);
  }
  for (const name of snap.dbNames || []) {
    if (/webllm|transformers|onnx|mlc|wllama|llama|gguf|model/i.test(name)) addAi('model data in this site\'s database', 'in-browser AI model', `db: ${String(name).slice(0, 60)}`);
  }
  for (const r of reqs) { const eng = localAiEngine(r.url); if (eng) { const u = parse(r.url); addAi(eng, 'local AI engine', `${u.host}${u.pathname.slice(0, 40)}`); } }
  for (const f of snap.iframes || []) {
    const u = parse(f.src || '');
    if (u && AI_FRAME_HOSTS.some(re => re.test(u.hostname.toLowerCase())) && u.hostname !== page?.hostname) addAi('embedded app (AI may run inside it)', 'embedded AI app', u.origin);
  }
  const probe = snap.aiProbe || { available: [], calls: {} };
  for (const [label, count] of Object.entries(probe.calls || {})) addAi(label, label.startsWith('WebGPU') ? 'GPU compute' : 'built-in browser AI', `${count} call${count === 1 ? '' : 's'} since analysis started`);
  for (const name of snap.cacheNames || []) {
    if (/webllm|web-llm|mlc|transformers-cache|onnx|mediapipe|tfjs|gguf|wllama/i.test(name)) addAi('model files stored in this site\'s cache', 'in-browser AI model', `cache: ${String(name).slice(0, 60)}`);
  }
  if (snap.storageMB >= MODEL_STORAGE_MB && ai.some(a => a.kind === 'in-browser AI model')) addAi('stored on this device', 'in-browser AI model', `${snap.storageMB.toLocaleString('en-US')} MB`);
  for (const r of reqs) {
    if (!SCRIPTED.has(r.type) && r.type !== 'other') continue;
    const u = parse(r.url);
    if (!u || AI_PROVIDERS.some(([, pats]) => matchHost(u.hostname.toLowerCase(), pats))) continue;
    for (const [re, what] of AI_PATHS) {
      if (re.test(u.pathname)) { addAi(what, 'AI-looking endpoint', redactEmbeddedIp(u.hostname.toLowerCase()) + redactIds(u.pathname).slice(0, 80)); break; }
    }
  }

  const inline = (snap.scripts || []).map(s => s.inline || '').join('\n');
  const signals = SDK_SIGNALS.filter(([sig]) => inline.includes(sig)).map(([, what]) => what);
  const exposedKeys = [];
  const seenKeys = new Set();
  for (const [re, what] of KEY_PATTERNS) {
    for (const m of inline.matchAll(re)) {
      if (seenKeys.has(m[0])) continue;
      seenKeys.add(m[0]);
      exposedKeys.push({ kind: what, masked: maskKey(m[0]) });
      if (exposedKeys.length >= 10) break;
    }
  }

  const declared = cspConnectSrc(snap.metaCsp);
  const hints = [...new Set((snap.hints || []).map(h => parse(h)?.hostname).filter(Boolean))].sort();
  const possiblyTruncated = reqs.length >= RESOURCE_BUFFER_DEFAULT;

  return {
    counts: {
      requests: reqs.length,
      hosts: hosts.size,
      thirdPartyHosts: hostList.filter(h => h.thirdParty).length,
      scripted: reqs.filter(r => SCRIPTED.has(r.type)).length,
      byType,
    },
    hosts: hostList,
    ai: ai.sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name)),
    aiSite,
    builtInAiAvailable: (snap.aiProbe && snap.aiProbe.available) || [],
    storageMB: snap.storageMB ?? null,
    aiSignals: signals,
    exposedKeys,
    declaredConnectSrc: declared,
    preconnectHosts: hints,
    possiblyTruncated,
  };
}

/** Merge live-watch items into a request list, de-duplicating by url+start. */
export function mergeRequests(existing, items) {
  const seen = new Set(existing.map(r => r.url + '|' + r.start));
  const out = existing.slice();
  for (const r of items) {
    const k = r.url + '|' + r.start;
    if (!seen.has(k)) { seen.add(k); out.push(r); }
  }
  return out;
}
