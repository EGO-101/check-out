// MVP-026 / MVP-040: the real MV3 extension (dist/extension) loaded into a clean, throw-away
// browser profile (Microsoft Edge by default; branded Google Chrome no longer accepts --load-extension).
// Checks: worker starts, popup, side panel paste → result, the same QuickScan level as the web
// app for the same text, screenshot OCR, OCR cancel, and that page scan is refused without the
// toolbar-icon grant (activeTab).
import { test, expect, chromium } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ext = path.resolve('dist/extension');
const shots = path.resolve('CHECK-OUT-Progress/evidence/MVP-026');
fs.mkdirSync(shots, { recursive: true });
const BASE = process.env.BASE_URL || 'http://127.0.0.1:5178';

/** @type {import('@playwright/test').BrowserContext} */ let ctx;
let extId = '';
let profile = '';

// Browsers that still load unpacked extensions: Edge, or Playwright's own Chromium. Branded
// Google Chrome (137+) ignores --load-extension, so it is never tried. Where none is installed
// (e.g. CI with only Chrome), the tests are skipped with the reason instead of failing silently.
let launchError = '';
test.beforeAll(async () => {
  const channels = [...new Set([process.env.EXT_CHANNEL, 'msedge', 'chromium'].filter(Boolean))];
  for (const channel of channels) {
    profile = fs.mkdtempSync(path.join(os.tmpdir(), 'checkout-ext-'));
    try {
      ctx = await chromium.launchPersistentContext(profile, {
        channel, headless: true, locale: 'uz-UZ', viewport: { width: 420, height: 860 },
        args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
      });
      let [sw] = ctx.serviceWorkers();
      if (!sw) sw = await ctx.waitForEvent('serviceworker', { timeout: 15_000 });
      extId = new URL(sw.url()).host;
      launchError = '';
      return;
    } catch (e) {
      launchError += `${channel}: ${String(/** @type {any} */ (e).message).split('\n')[0]}; `;
      await ctx?.close().catch(() => {}); ctx = /** @type {any} */ (undefined);
      fs.rmSync(profile, { recursive: true, force: true });
    }
  }
});
test.beforeEach(() => { test.skip(!ctx, `no browser that loads unpacked extensions: ${launchError}`); });
test.afterAll(async () => { await ctx?.close(); if (profile) fs.rmSync(profile, { recursive: true, force: true }); });

const FIXTURES = [
  'АВАНСНИ ҲОЗИР ТАШЛАНГ!',
  'Kanal narxi 450 000 so‘m. Oldin pul, keyin admin.',
  'Payme bonus: http://paymee.uz/login kartangizni kiriting, kod keladi, kodni ayting',
  'Срочно переведите предоплату, иначе отдам другому',
  'Avans haqida keyin gaplashamiz, avval tovarni ko‘rsating',
  'Salom, ertaga uchrashamiz, tovarni ko‘rib keyin to‘layman.',
];

test('[EXT-1] clean profile: worker, popup and side panel load; manifest is the built one', async () => {
  expect(extId).toMatch(/^[a-p]{32}$/);
  const popup = await ctx.newPage();
  await popup.goto(`chrome-extension://${extId}/popup.html`);
  await expect(popup.getByRole('button', { name: 'Sahifani skanerlash' })).toBeVisible();
  await expect(popup.getByRole('button', { name: 'Ilovani ochish' })).toBeVisible();
  const manifest = await popup.evaluate(() => /** @type {any} */ (globalThis).chrome.runtime.getManifest());
  expect(manifest.manifest_version).toBe(3);
  expect(manifest.permissions.sort()).toEqual(['activeTab', 'scripting', 'sidePanel']);
  expect(manifest.host_permissions).toBeUndefined();
  await popup.close();
});

test('[EXT-2][MVP-040] same text → same QuickScan level in the extension and in the web app', async () => {
  const panel = await ctx.newPage();
  await panel.goto(`chrome-extension://${extId}/sidepanel.html`);
  const web = await ctx.newPage();
  await web.goto(BASE);
  await web.evaluate(() => { localStorage.setItem('checkout.prefs.v2', JSON.stringify({ lang: 'uz', palette: 'cyber', theme: 'dark' })); });
  const seen = [];
  for (const text of FIXTURES) {
    await panel.bringToFront();
    const ta = panel.locator('#msg');
    if (!(await ta.isVisible())) await panel.getByRole('button', { name: 'Tozalash' }).click();
    await ta.fill(text);
    await panel.getByRole('button', { name: 'Tekshirish', exact: true }).click();
    const q = panel.locator('[data-quick-level]');
    await expect(q).toHaveAttribute('data-quick-contract', 'quickscan/1');
    const extLevel = await q.getAttribute('data-quick-level');
    // never "nothing found" next to a HIGH/CAUTION level
    if (extLevel === 'high' || extLevel === 'caution') await expect(panel.locator('#res-h')).not.toHaveText('Belgi topilmadi');

    await web.goto(`${BASE}/#/history`); // the result stays on #/scan/message: change route first
    await web.goto(`${BASE}/#/scan/message`);
    await web.getByLabel('Sotuvchi xabari').fill(text);
    await web.getByRole('button', { name: 'Tekshirish', exact: true }).click();
    const v = web.locator('[data-quick-level]');
    await expect(v).toHaveAttribute('data-quick-contract', 'quickscan/1', { timeout: 15_000 });
    const webLevel = await v.getAttribute('data-quick-level');
    expect(extLevel, text).toBe(webLevel);
    seen.push(`${extLevel}\t${text}`);
    if (seen.length === 3) await panel.screenshot({ path: path.join(shots, 'extension-result.png'), fullPage: true });
  }
  expect(new Set(seen.map((s) => s.split('\t')[0])).size).toBeGreaterThanOrEqual(2);
  fs.writeFileSync(path.join(shots, 'cross-surface.txt'), `extension = web (QuickScan quickscan/1)\n${seen.join('\n')}\n`);
  await web.close(); await panel.close();
});

test('[EXT-3] page scan is refused without the toolbar-icon grant (activeTab), nothing captured', async () => {
  const panel = await ctx.newPage();
  await panel.goto(`chrome-extension://${extId}/sidepanel.html`);
  await panel.locator('#scan-page').click();
  await expect(panel.getByText('Ruxsat yo‘q: kengaytma ikonkasini tekshirmoqchi bo‘lgan sahifada bosing.')).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Davom etish' })).toHaveCount(0);
  await panel.close();
});

test('[EXT-4] screenshot OCR on the device → confirm → result; OCR can be cancelled', async () => {
  const panel = await ctx.newPage();
  await panel.goto(`chrome-extension://${extId}/sidepanel.html`);
  const png = await panel.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 1000; c.height = 220;
    const g = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#111'; g.font = '52px Arial';
    g.fillText('Kanal narxi 450 000 som.', 24, 78); g.fillText('Oldin pul, keyin admin.', 24, 160);
    return c.toDataURL('image/png').split(',')[1];
  });
  const file = { name: 'skrinshot.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') };
  // cancel first: start OCR, then cancel
  await panel.locator('input[type=file]').first().setInputFiles(file);
  await panel.getByRole('button', { name: 'Matnni o‘qish (OCR)' }).click();
  await panel.getByRole('button', { name: 'Bekor qilish' }).click();
  await expect(panel.getByText('O‘qish bekor qilindi.')).toBeVisible();
  // then a full run
  await panel.getByRole('button', { name: 'Matnni o‘qish (OCR)' }).click();
  const raw = panel.locator('pre.raw');
  await raw.waitFor({ timeout: 60_000 });
  await expect(raw).toContainText(/Oldin pul, keyin admin/i);
  for (const cb of await panel.getByRole('checkbox').all()) await cb.check();
  await panel.getByRole('button', { name: 'Tasdiqlash va tahlil qilish' }).click();
  await expect(panel.getByRole('heading', { name: 'Pulni hozircha yubormang' })).toBeVisible();
  await expect(panel.locator('[data-quick-level]')).toHaveAttribute('data-quick-contract', 'quickscan/1');
  await panel.screenshot({ path: path.join(shots, 'extension-ocr.png'), fullPage: true });
  await panel.close();
});
