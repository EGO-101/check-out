// Screenshots of the real built extension (dist/extension) side panel at narrow widths.
// Loads it unpacked into a throw-away profile (Edge or Playwright Chromium; branded Chrome
// ignores --load-extension). Usage: node tools/ext-shots.mjs [outDir]
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ext = path.resolve('dist/extension');
const out = path.resolve(process.argv[2] || 'CHECK-OUT-Progress/evidence/EXT-1.1/shots');
fs.mkdirSync(out, { recursive: true });
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'checkout-extshots-'));
let ctx;
for (const channel of [process.env.EXT_CHANNEL, 'msedge', 'chromium'].filter(Boolean)) {
  try {
    ctx = await chromium.launchPersistentContext(profile, { channel, headless: true, locale: 'uz-UZ', args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`] });
    break;
  } catch { /* next */ }
}
if (!ctx) throw new Error('no browser loads unpacked extensions');
let [sw] = ctx.serviceWorkers();
if (!sw) sw = await ctx.waitForEvent('serviceworker');
const id = new URL(sw.url()).host;
const report = [];
/** @type {[string, (p: import('@playwright/test').Page) => Promise<void>][]} */
const flows = [
  ['entry', async () => { /* as opened */ }],
  ['input', async (p) => { await p.locator('#msg').fill('Kanal narxi 450 000 so‘m. Oldin pul, keyin admin.'); }],
  ['result-high', async (p) => { await p.locator('#msg').fill('Kanal narxi 450 000 so‘m. Oldin pul, keyin admin.'); await p.getByRole('button', { name: 'Tekshirish', exact: true }).click(); await p.locator('.sp-verdict').waitFor(); await p.waitForTimeout(700); }],
  ['result-link', async (p) => { await p.locator('#msg').fill('http://paymee.uz/login'); await p.getByRole('button', { name: 'Tekshirish', exact: true }).click(); await p.locator('.sp-verdict').waitFor(); await p.waitForTimeout(700); }],
  ['result-low', async (p) => { await p.locator('#msg').fill('Salom, ertaga uchrashamiz, tovarni ko‘rib keyin to‘layman.'); await p.getByRole('button', { name: 'Tekshirish', exact: true }).click(); await p.locator('.sp-verdict').waitFor(); await p.waitForTimeout(700); }],
  ['result-unknown', async (p) => { await p.locator('#msg').fill('salom'); await p.getByRole('radio', { name: 'Xabar' }).check(); await p.getByRole('button', { name: 'Tekshirish', exact: true }).click(); await p.locator('.sp-verdict').waitFor(); await p.waitForTimeout(300); }],
  ['more', async (p) => { await p.getByRole('button', { name: 'Ko‘proq' }).click(); await p.locator('dialog[open]').waitFor(); }],
];
for (const w of [320, 360, 420]) {
  for (const [name, fn] of flows) {
    const p = await ctx.newPage();
    await p.setViewportSize({ width: w, height: 760 });
    await p.goto(`chrome-extension://${id}/sidepanel.html`);
    await p.locator('#msg').waitFor();
    await fn(p);
    const overflow = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    const small = await p.evaluate(() => [...document.querySelectorAll('button, summary, label.sp-seg')].filter((e) => {
      const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (r.height < 38 || r.width < 38);
    }).map((e) => `${e.tagName}.${e.className}:${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`));
    report.push(`${w}\t${name}\toverflow=${overflow}\tsmall=${small.join(',') || '-'}`);
    await p.screenshot({ path: path.join(out, `${w}-${name}.png`), fullPage: true });
    await p.close();
  }
}
fs.writeFileSync(path.join(out, 'layout.txt'), report.join('\n') + '\n');
console.log(report.join('\n'));
await ctx.close();
fs.rmSync(profile, { recursive: true, force: true });
