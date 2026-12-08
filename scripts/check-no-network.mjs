#!/usr/bin/env node
// Fails if extension code could send data off the device or load remote code.
// Usage: node scripts/check-no-network.mjs [dir]   (default: src)
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';

/** @type {[RegExp, string][]} */
const RULES = [
  [/\bfetch\s*\(/, 'fetch()'],
  [/\bXMLHttpRequest\b/, 'XMLHttpRequest'],
  [/\bWebSocket\b/, 'WebSocket'],
  [/\bEventSource\b/, 'EventSource'],
  [/\bsendBeacon\b/, 'navigator.sendBeacon'],
  [/\bRTCPeerConnection\b/, 'WebRTC'],
  [/\bimportScripts\s*\(/, 'importScripts()'],
  [/\bimport\s*\(\s*['"`]https?:/, 'remote dynamic import'],
  [/\bfrom\s+['"]https?:/, 'remote static import'],
  [/\beval\s*\(/, 'eval()'],
  [/\bnew\s+Function\s*\(/, 'new Function()'],
  [/<script[^>]+src\s*=\s*["']https?:/i, 'remote <script src>'],
  [/<link[^>]+href\s*=\s*["']https?:[^>]*rel\s*=\s*["']?stylesheet|<link[^>]+rel\s*=\s*["']?stylesheet[^>]*href\s*=\s*["']https?:/i, 'remote stylesheet'],
  [/<img[^>]+src\s*=\s*["']https?:/i, 'remote image (beacon)'],
  [/@import\s+(url\()?\s*['"]?https?:/i, 'remote CSS @import'],
  [/url\(\s*['"]?https?:/i, 'remote CSS url()'],
  [/chrome\.(identity|webRequest|cookies|history)\b/, 'sensitive chrome API'],
];
// Checked even on lines marked allow: actually opening a connection is never allowed.
/** @type {[RegExp, string][]} */
const STRICT = [
  [/\bnew\s+(window\.)?(WebSocket|EventSource|RTCPeerConnection|XMLHttpRequest)\b/, 'opens a network connection'],
  [/\.(send|connect)\s*\(\s*['"`]?wss?:/, 'socket send'],
];
const EXT = new Set(['.js', '.mjs', '.html', '.css', '.json']);

function walk(dir) {
  return readdirSync(dir).flatMap(f => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : EXT.has(extname(p)) ? [p] : [];
  });
}

export function scan(dir) {
  const hits = [];
  for (const file of walk(dir)) {
    readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
      for (const [re, what] of STRICT) if (re.test(line)) hits.push(`${file}:${i + 1}: ${what}: ${line.trim().slice(0, 120)}`);
      if (/no-network-check:\s*allow/.test(line)) return;
      for (const [re, what] of RULES) if (re.test(line)) hits.push(`${file}:${i + 1}: ${what}: ${line.trim().slice(0, 120)}`);
    });
  }
  return hits;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dir = process.argv[2] || 'src';
  const hits = scan(dir);
  if (hits.length) {
    console.error(`no-network check FAILED (${hits.length}):\n` + hits.join('\n'));
    process.exit(1);
  }
  console.log(`no-network check passed: ${walk(dir).length} files in ${dir}`);
}
