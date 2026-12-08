#!/usr/bin/env node
// Renders icons/icon-{16,32,48,128}.png from store-assets/src/icon.svg with Chrome for Testing
// (transparent background). No image library needed. Run after editing the SVG: npm run icons
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { launch, session } from '../e2e/cdp.mjs';

const svg = readFileSync('store-assets/src/icon.svg', 'utf8');
const cdp = await launch({});
try {
  mkdirSync('icons', { recursive: true });
  for (const size of [16, 32, 48, 128]) {
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const s = await session(cdp, targetId);
    await s.send('Emulation.setDeviceMetricsOverride', { width: size, height: size, deviceScaleFactor: 1, mobile: false });
    await s.send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
    const html = `<html><body style="margin:0;background:transparent"><img style="display:block;width:${size}px;height:${size}px" src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}"></body></html>`;
    await s.send('Page.navigate', { url: 'data:text/html;base64,' + Buffer.from(html).toString('base64') });
    await new Promise(r => setTimeout(r, 400));
    const { data } = await s.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: size, height: size, scale: 1 } });
    writeFileSync(`icons/icon-${size}.png`, Buffer.from(data, 'base64'));
    console.log(`icons/icon-${size}.png`);
  }
} finally { await cdp.close(); }
