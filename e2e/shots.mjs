// Store / README screenshots (1280x800): the page on the left, the real side panel on the right.
// Both are rendered at 1.25x so the panel text stays readable when the store shows the image at 640x400.
// Used by e2e/run.mjs when SHOTS=1. Output: store-assets/screenshots/<name>.png
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { session } from './cdp.mjs';

const W = 1280, H = 800, PANEL = 600, ZOOM = 1.25, PAGE_ZOOM = 1.6; // demo pages are short: zoom them to fill

/** Screenshot at width x height device pixels, laid out at 1/ZOOM of that in CSS pixels. */
async function grab(s, width, height, zoom = ZOOM) {
  await s.send('Emulation.setDeviceMetricsOverride', { width: Math.round(width / zoom), height: Math.round(height / zoom), deviceScaleFactor: zoom, mobile: false });
  await new Promise(r => setTimeout(r, 300));
  const { data } = await s.send('Page.captureScreenshot', { format: 'png' });
  await s.send('Emulation.clearDeviceMetricsOverride');
  return data;
}

/** @param {{cdp: any, panel: any}} env  @param {any} page session of the page tab  @param {string} name  @param {string} caption  @param {string} dir  @param {number} [pageZoom] */
export async function shot(env, page, name, caption, dir, pageZoom = PAGE_ZOOM) {
  const panelPng = await grab(env.panel, PANEL, H - 56);
  const pagePng = await grab(page, W - PANEL, H - 56, pageZoom);
  const html = `<html><head><meta charset="utf-8"></head><body style="margin:0;width:${W}px;height:${H}px;font:600 22px system-ui,sans-serif;background:#202124;color:#fff">
    <div style="height:56px;display:flex;align-items:center;padding:0 20px;gap:12px"><span style="color:#fdd663">●</span>${caption}</div>
    <div style="display:flex"><img src="data:image/png;base64,${pagePng}" style="width:${W - PANEL}px;height:${H - 56}px;display:block">
    <img src="data:image/png;base64,${panelPng}" style="width:${PANEL}px;height:${H - 56}px;display:block;border-left:1px solid #5f6368"></div></body></html>`;
  const { targetId } = await env.cdp.send('Target.createTarget', { url: 'about:blank', newWindow: true, background: true });
  const s = await session(env.cdp, targetId);
  await s.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  await s.send('Page.navigate', { url: 'data:text/html;base64,' + Buffer.from(html).toString('base64') });
  await new Promise(r => setTimeout(r, 500));
  const { data } = await s.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: W, height: H, scale: 1 } });
  await env.cdp.send('Target.closeTarget', { targetId });
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `${name}.png`), Buffer.from(data, 'base64'));
}
