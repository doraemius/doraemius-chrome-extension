#!/usr/bin/env node
// Fits any image into a 1280x800 Chrome Web Store screenshot (contained, dark background), using Chrome.
// Usage: node scripts/fit-store-image.mjs in.png out.png
import { readFileSync, writeFileSync } from 'node:fs';
import { launch, session } from '../e2e/cdp.mjs';

const [src, out] = process.argv.slice(2);
const b64 = readFileSync(src).toString('base64');
const cdp = await launch({});
try {
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const s = await session(cdp, targetId);
  await s.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  const html = `<html><body style="margin:0;width:1280px;height:800px;background:#202124;display:flex;align-items:center;justify-content:center"><img style="max-width:1280px;max-height:800px" src="data:image/png;base64,${b64}"></body></html>`;
  await s.send('Page.navigate', { url: 'data:text/html;base64,' + Buffer.from(html).toString('base64') });
  await new Promise(r => setTimeout(r, 600));
  const { data } = await s.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: 1280, height: 800, scale: 1 } });
  writeFileSync(out, Buffer.from(data, 'base64'));
  console.log(out);
} finally { await cdp.close(); }
