// @ts-check
/**
 * UI evidence: home → scan → result → new scan at 360/390/768/1440 px, screenshots + one short video.
 * Usage: node tools/ui-shots.mjs <out-dir> [--video]
 * Local server with a throw-away data dir; synthetic input only; every non-local request is aborted.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { startServer } from '../apps/api/server.js';

const out = path.resolve(process.argv[2] || 'CHECK-OUT-Progress/evidence/UI/after');
const video = process.argv.includes('--video');
fs.mkdirSync(out, { recursive: true });
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'checkout ui '));
const srv = await startServer({ port: 0, dataDir, quiet: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const MSG = 'Assalomu alaykum! Telefon 300 000 so‘m. Avval 100% oldindan to‘lov qiling, kartaga 8600 1234 5678 9012 ga tashlang. Bugun ulgurmasangiz boshqasiga sotaman.';

/** @param {number} w @param {number} hgt */
async function flow(w, hgt) {
  const ctx = await browser.newContext({ viewport: { width: w, height: hgt }, locale: 'uz-UZ', timezoneId: 'Asia/Tashkent', ...(video && w === 1440 ? { recordVideo: { dir: out, size: { width: 1440, height: 900 } } } : {}) });
  const page = await ctx.newPage();
  await page.route('**/*', (r) => (r.request().url().startsWith(srv.origin) || /^(data|blob):/.test(r.request().url()) ? r.continue() : r.abort()));
  await page.addInitScript(() => { if (!sessionStorage.getItem('__i')) { localStorage.clear(); localStorage.setItem('checkout.prefs.v2', JSON.stringify({ lang: 'uz', palette: 'cyber', theme: 'dark' })); sessionStorage.setItem('__i', '1'); } });
  await page.goto(srv.origin + '/#/');
  await page.locator('#boot').waitFor({ state: 'detached', timeout: 10_000 });
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(out, `home-${w}.png`) });
  await page.goto(srv.origin + '/#/scan');
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(out, `scan-${w}.png`) });
  await page.locator('main textarea').first().fill(MSG);
  await page.locator('main form button[type="submit"]').first().click();
  await page.locator('.verdict h2').waitFor({ timeout: 15_000 });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: path.join(out, `result-${w}.png`) });
  await page.screenshot({ path: path.join(out, `result-${w}-full.png`), fullPage: true });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  // «New check» returns to an empty card (recorded in the video)
  await page.getByRole('button', { name: 'Yangi tekshiruv' }).click();
  await page.waitForTimeout(700);
  const vid = page.video();
  await ctx.close();
  if (vid) fs.renameSync(await vid.path(), path.join(out, `flow-${w}.webm`));
  return { w, overflow };
}

const rows = [];
for (const [w, hgt] of [[360, 780], [390, 844], [768, 1024], [1440, 900]]) rows.push(await flow(w, hgt));
await browser.close();
await srv.close();
fs.rmSync(dataDir, { recursive: true, force: true });
console.log(JSON.stringify(rows));
