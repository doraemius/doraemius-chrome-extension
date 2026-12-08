#!/usr/bin/env node
// Downloads the current Stable Chrome for Testing with built-in fetch (no dependency), into
// ~/.cache/puppeteer/chrome/<platform>-<version>/ where e2e/cdp.mjs looks for it.
// Source: https://github.com/GoogleChromeLabs/chrome-for-testing (JSON API).
import { mkdirSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const API = 'https://googlechromelabs.github.io/chrome-for-testing/last-known-good-versions-with-downloads.json';
const PLATFORM = { 'darwin-arm64': 'mac-arm64', 'darwin-x64': 'mac-x64', 'linux-x64': 'linux64' }[`${process.platform}-${process.arch}`];
if (!PLATFORM) throw new Error(`no Chrome for Testing build for ${process.platform}-${process.arch}`);

const stable = (await (await fetch(API)).json()).channels.Stable;
const dl = stable.downloads.chrome.find(d => d.platform === PLATFORM);
const dir = join(process.env.HOME || '', '.cache', 'puppeteer', 'chrome', `${PLATFORM.replace('mac-arm64', 'mac_arm')}-${stable.version}`);
if (existsSync(dir)) { console.log(`already installed: Chrome for Testing ${stable.version} in ${dir}`); process.exit(0); }
console.log(`downloading Chrome for Testing ${stable.version} (${PLATFORM})`);
const res = await fetch(dl.url);
if (!res.ok) throw new Error(`download failed: HTTP ${res.status}`);
mkdirSync(dir, { recursive: true });
const zip = join(dir, 'chrome.zip');
writeFileSync(zip, Buffer.from(await res.arrayBuffer()));
execFileSync('unzip', ['-q', zip, '-d', dir], { stdio: 'inherit' });
rmSync(zip);
console.log(`installed in ${dir}`);
