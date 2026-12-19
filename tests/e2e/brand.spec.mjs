// Brand mark: the same logo is used for the favicon, header, boot splash, PWA and extension icons.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const out = path.resolve('CHECK-OUT-Progress/evidence/brand');
fs.mkdirSync(out, { recursive: true });

test('[BRAND] logo: favicon, header mark, manifest icons (any + maskable) load in dark and light themes', async ({ page }) => {
  await page.goto('/');
  const fav = await page.request.get('/favicon.svg');
  expect(fav.status()).toBe(200);
  expect(await fav.text()).toContain('#0033DC');
  const man = await (await page.request.get('/manifest.webmanifest')).json();
  expect(man.icons.map((/** @type {any} */ i) => i.purpose).sort()).toEqual(['any', 'any', 'maskable']);
  for (const i of man.icons) {
    const r = await page.request.get(i.src);
    expect(r.status(), i.src).toBe(200);
    expect(r.headers()['content-type']).toContain('image/png');
  }
  const mark = page.locator('header .brand-mark');
  await expect(mark).toBeVisible();
  expect(await mark.evaluate((/** @type {HTMLImageElement} */ e) => e.complete && e.naturalWidth > 0)).toBe(true);
  for (const theme of ['dark', 'light']) {
    await page.evaluate((th) => { document.documentElement.dataset.theme = th; }, theme);
    await page.waitForTimeout(200);
    await page.locator('header').screenshot({ path: path.join(out, `header-${theme}.png`) });
  }
});
