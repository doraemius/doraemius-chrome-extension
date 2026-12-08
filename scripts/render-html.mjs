#!/usr/bin/env node
// Renders an HTML file to a PNG of an exact size with Chrome for Testing (no image library).
// Usage: node scripts/render-html.mjs in.html WIDTH HEIGHT out.png
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { launch, session } from '../e2e/cdp.mjs';

const [src, w, h, out] = process.argv.slice(2);
const width = +w, height = +h;
const cdp = await launch({});
try {
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const s = await session(cdp, targetId);
  await s.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await s.send('Page.navigate', { url: 'file://' + resolve(src) });
  await new Promise(r => setTimeout(r, 800));
  const { data } = await s.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width, height, scale: 1 } });
  writeFileSync(out, Buffer.from(data, 'base64'));
  console.log(`${out} (${width}x${height}) from ${src}; ${readFileSync(src).length} bytes of HTML`);
} finally { await cdp.close(); }
