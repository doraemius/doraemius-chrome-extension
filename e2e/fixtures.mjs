// Local fixture web: every host name is routed here by Chrome's --host-resolver-rules, so pages can load
// "trackers", "AI providers" and "CDNs" without touching the internet. A fake Ollama listens on
// 127.0.0.1:11434 (localhost is excluded from the routing rule). Nothing here is reachable from outside.
import http from 'node:http';
import { createHash } from 'node:crypto';

export const MAIN_PORT = 8765;
export const OLLAMA_PORT = 11434;
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS' };

// Tiny WebAssembly module whose only export is named "ggml_init" (what a llama.cpp build exposes).
export const GGML_WASM = Buffer.from([0x00, 0x61, 0x73, 0x6d, 0x01, 0, 0, 0, 0x01, 0x04, 0x01, 0x60, 0, 0, 0x03, 0x02, 0x01, 0,
  0x07, 0x0d, 0x01, 0x09, ...Buffer.from('ggml_init'), 0x00, 0x00, 0x0a, 0x04, 0x01, 0x02, 0x00, 0x0b]);

const TEXT = 'Solar panels convert sunlight into electricity. The city council approved a new solar program on March 3, 2026. ' +
  'Homeowners can apply for a rebate of $1,200 per installation. Contact energy@example.org for details. ' +
  'Installers expect demand to grow quickly because electricity prices keep rising. Battery storage lets homes keep power at night. ' +
  'Critics say the program favors wealthy neighborhoods, while supporters point to lower bills for everyone. ';

const page = (title, body, head = '') => `<!doctype html><html><head><meta charset="utf-8"><title>${title}</title>${head}</head><body>${body}</body></html>`;

const PAGES = {
  '/article.html': () => page('Solar program approved — Daily News', `
    <h1>Solar program approved</h1><h2>What changes</h2><p>${TEXT.repeat(3)}</p>
    <h2>Rebates by county</h2>
    <table><thead><tr><th>County</th><th>Rebate</th><th>Homes</th></tr></thead><tbody>
      <tr><td>Alpha</td><td>$1,200</td><td>340</td></tr><tr><td>Beta</td><td>$900</td><td>210</td></tr>
      <tr><td>Gamma</td><td>$1,500</td><td>95</td></tr><tr><td>Delta</td><td>=SUM(1,2)</td><td>12</td></tr></tbody></table>
    <h2>Reactions</h2><p>${TEXT}</p><a href="/other.html">More news</a> <a href="http://partner-site.com/x">Partner</a>
    <script src="http://www.google-analytics.com/analytics.js"></script>
    <img src="http://connect.facebook.net/tr.gif" width="1" height="1">
    <img src="http://203-0-113-55_s-198-51-100-7_ts-1-clienttons-s.akamaihd.net/beacon.gif" width="1" height="1">`),

  '/ai-remote.html': () => page('Helpdesk', `<h1>Ask support</h1><p>${TEXT}</p><button id="go">Ask</button>
    <script>
      document.getElementById('go').onclick = async () => {
        await fetch('http://api.mistral.ai/v1/chat/completions', { method: 'POST', body: '{"model":"x"}' }).then(r => r.text()).catch(() => {});
        const r = await fetch('/api/sync-state', { method: 'POST' }); await r.text();
        document.title = 'Helpdesk (done)';
      };
    </script>`),

  '/ai-local.html': () => page('Notes', `<h1>Offline notes</h1><p>${TEXT}</p><button id="go">Summarize</button>
    <div style="position:fixed;bottom:0;left:0;right:0"><textarea id="chat" style="width:500px;height:60px"></textarea><button id="send" aria-label="Send">➤</button><button id="mask">Mask settings</button></div>
    <div id="log" style="max-width:780px;font:15px system-ui;line-height:1.45"></div>
    <script>document.getElementById('send').onclick = () => {
        const q = document.getElementById('chat').value; window.__asked = q;
        const log = document.getElementById('log');
        const bubble = (who, text, bg) => { const d = document.createElement('div'); d.style.cssText = 'margin:10px 0;padding:10px 14px;border-radius:12px;white-space:pre-wrap;background:' + bg; d.textContent = who + ': ' + text; log.appendChild(d); };
        bubble('You', q.split('\\n').slice(0, 3).join('\\n') + '\\n…', '#e8f0fe');
        bubble('Demo model (answers are self-reported)', '1. Model: demo-1B, 4-bit\\n2. Trainer: [vendor], [country]\\n3. System prompt: "You are a helpful note assistant."\\n4. RAG / tools: none\\n5. Customization: fine-tuned for summaries\\n6. Censorship: avoids medical advice\\n7. Data: stays in this browser', '#f1f3f4');
        document.getElementById('chat').value = '';
      };
      document.getElementById('mask').onclick = () => { window.__wrong = true; };</script>
    <script>
      document.getElementById('go').onclick = async () => {
        await fetch('http://localhost:${OLLAMA_PORT}/api/tags').then(r => r.text());
        await fetch('http://localhost:${OLLAMA_PORT}/api/chat', { method: 'POST', body: '{}' }).then(r => r.text());
        const ws = new WebSocket('ws://localhost:${OLLAMA_PORT}/ws'); await new Promise(r => { ws.onopen = r; ws.onerror = r; });
        new Worker(URL.createObjectURL(new Blob(['onmessage=()=>{}'], { type: 'text/javascript' })));
        const bytes = await (await fetch('/runtime.wasm')).arrayBuffer(); await WebAssembly.instantiate(bytes);
        const c = await caches.open('webllm/model'); await c.put('http://huggingface.co/org/m/resolve/main/params_shard_0.bin', new Response('x'));
        for (let i = 0; i < 3; i++) await (await fetch('/assets/pack' + i + '.bin')).arrayBuffer();
        await fetch('/api/chat', { method: 'POST', body: '{}' }).then(r => r.text());
        document.title = 'Notes (done)';
      };
    </script>`),

  '/ai-onload.html': () => page('Model at load', `<h1>Loads a model at page load</h1><p>${TEXT}</p>
    <script>
      new Worker(URL.createObjectURL(new Blob(['onmessage=()=>{}'], { type: 'text/javascript' })));
      fetch('/runtime.wasm').then(r => r.arrayBuffer()).then(b => WebAssembly.instantiate(b)).then(() => { document.title = 'Model at load (ready)'; });
    </script>`),

  '/shady.html': () => page('Free movies — watch at streamfree-original.net', `<h1>Free movies</h1><p>${TEXT}</p>
    <form action="http://collector-login.net/post" method="post"><input type="password" name="p"></form>
    <iframe src="http://ads-cdn-x.com/frame.html" width="1" height="1" style="border:0"></iframe>
    <a href="http://ads-cdn-x.com/d.php?z=1234">Download HD</a>
    <a id="pop" href="/other.html" target="_blank">Play</a>`),

  '/spa.html': () => page('SPA home', `<h1 id="h">Home</h1><p>${TEXT}</p><button id="nav">Next</button>
    <script>document.getElementById('nav').onclick = () => { history.pushState({}, '', '/spa/page2'); document.getElementById('h').textContent = 'Page two'; document.title = 'SPA page two'; };</script>`),

  '/clean.html': () => page('Clean', `<h1>Plain page</h1><p>${TEXT}</p>`),
  '/other.html': () => page('Other', `<h1>Other</h1><p>${TEXT}</p>`),
  '/frame.html': () => page('ad', 'ad'),
};

function mainHandler(req, res) {
  const url = new URL(req.url, 'http://x');
  if (req.method === 'OPTIONS') { res.writeHead(204, CORS); return res.end(); }
  if (PAGES[url.pathname] || url.pathname.startsWith('/spa/')) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', ...CORS });
    return res.end((PAGES[url.pathname] || PAGES['/spa.html'])());
  }
  if (url.pathname === '/v1/chat/completions') { res.writeHead(200, { 'Content-Type': 'application/json', ...CORS }); return res.end('{"choices":[{"message":{"content":"hi"}}]}'); }
  if (url.pathname === '/api/sync-state') {
    // A disguised first-party AI proxy: streams an answer slowly as server-sent events.
    res.writeHead(200, { 'Content-Type': 'text/event-stream', ...CORS });
    let n = 0; const t = setInterval(() => { res.write(`data: {"token":"w${n}"}\n\n`); if (++n >= 14) { clearInterval(t); res.end(); } }, 220);
    return;
  }
  if (url.pathname === '/api/chat') { // the site's own Ollama-compatible proxy under a custom name
    res.writeHead(200, { 'Content-Type': 'application/x-ndjson', ...CORS });
    let n = 0; const t = setInterval(() => { res.write(JSON.stringify({ message: { content: 'w' + n } }) + '\n'); if (++n >= 14) { clearInterval(t); res.end(); } }, 220);
    return;
  }
  if (url.pathname === '/runtime.wasm') { res.writeHead(200, { 'Content-Type': 'application/wasm', ...CORS }); return res.end(GGML_WASM); }
  if (url.pathname.startsWith('/assets/pack')) { res.writeHead(200, { 'Content-Type': 'application/octet-stream', ...CORS }); return res.end(Buffer.alloc(40e6, 7)); }
  if (/\.(js)$/.test(url.pathname)) { res.writeHead(200, { 'Content-Type': 'text/javascript', ...CORS }); return res.end('/* fixture */'); }
  if (/\.(gif)$/.test(url.pathname)) { res.writeHead(200, { 'Content-Type': 'image/gif', ...CORS }); return res.end(Buffer.from('R0lGODlhAQABAAAAACw=', 'base64')); }
  res.writeHead(200, { 'Content-Type': 'text/plain', ...CORS }); res.end('ok');
}

function ollamaHandler(req, res) {
  const url = new URL(req.url, 'http://x');
  if (req.method === 'OPTIONS') { res.writeHead(204, CORS); return res.end(); }
  if (url.pathname === '/api/tags') { res.writeHead(200, { 'Content-Type': 'application/json', ...CORS }); return res.end('{"models":[{"name":"fixture:1b"}]}'); }
  if (url.pathname === '/api/chat') {
    res.writeHead(200, { 'Content-Type': 'application/x-ndjson', ...CORS });
    let n = 0; const t = setInterval(() => { res.write(JSON.stringify({ message: { content: 'w' + n } }) + '\n'); if (++n >= 5) { clearInterval(t); res.end(); } }, 100);
    return;
  }
  res.writeHead(404, CORS); res.end();
}

function acceptWebSocket(req, socket) {
  const key = req.headers['sec-websocket-key'];
  const accept = createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  socket.on('error', () => {});
}

export async function startFixtures() {
  const main = http.createServer(mainHandler);
  const ollama = http.createServer(ollamaHandler);
  ollama.on('upgrade', acceptWebSocket);
  await new Promise(r => main.listen(MAIN_PORT, '127.0.0.1', () => r(null)));
  await new Promise(r => ollama.listen(OLLAMA_PORT, '127.0.0.1', () => r(null)));
  return () => { main.close(); ollama.close(); };
}
