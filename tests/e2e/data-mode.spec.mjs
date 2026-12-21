// MVP-003 E2E: in production data mode the web app shows no demo entry point and no DEMO-labelled result.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const shots = path.resolve('CHECK-OUT-Progress/evidence/MVP-003');
fs.mkdirSync(shots, { recursive: true });
const PROD = process.env.PROD_BASE_URL || '';

/** @param {import('@playwright/test').Page} page @param {string} base @param {string} hash */
async function open(page, base, hash) {
  await page.addInitScript(() => { if (!sessionStorage.getItem('__init')) { localStorage.clear(); localStorage.setItem('checkout.prefs.v2', JSON.stringify({ lang: 'uz', palette: 'cyber', theme: 'dark' })); sessionStorage.setItem('__init', '1'); } });
  await page.goto(base + '/' + hash);
  await expect(page.locator('#boot')).toHaveCount(0, { timeout: 10_000 });
}

test('[MVP-003] demo server (control): demo entry points are visible', async ({ page, baseURL }) => {
  await open(page, String(baseURL).replace(/\/$/, ''), '#/');
  await expect(page.locator('a[href="#/demo"]').first()).toBeVisible();
});

test('[MVP-003][T38] production server: no demo entry, demo route closed, no DEMO tag on a fixture domain', async ({ page }) => {
  test.skip(!PROD, 'PROD_BASE_URL is set by tools/e2e.mjs');
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  const health = await (await page.request.get(PROD + '/api/health')).json();
  expect(health.dataMode).toBe('production');

  await open(page, PROD, '#/');
  await expect(page.locator('a[href="#/demo"]')).toHaveCount(0);
  await page.waitForTimeout(800); // let the view transition finish before the evidence shot
  await page.screenshot({ path: path.join(shots, 'prod-home.png') });

  await page.goto(PROD + '/#/profile');
  await expect(page.locator('a[href="/classic.html"]')).toHaveCount(0);
  await expect(page.locator('a[href="#/demo"]')).toHaveCount(0);

  await page.goto(PROD + '/#/demo');
  await expect(page.getByText('Bu muhitda demo rejim o‘chirilgan')).toBeVisible();
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(shots, 'prod-demo-closed.png') });

  // The same domain is a DEMO fixture on the demo server; here the result must not say DEMO.
  const r = await (await page.request.post(PROD + '/api/scan', { data: { kind: 'link', input: 'http://paymee.uz/login' }, headers: { origin: PROD } })).json();
  expect(r.result.demo).toBe(false);
  expect(r.result.signals.filter((s) => s.source === 'demo')).toEqual([]);
  expect(errors).toEqual([]);
});

test('Production web link checks keep URL credentials, path, query and fragment on-device', async ({ page }) => {
  test.skip(!PROD, 'PROD_BASE_URL is set by tools/e2e.mjs');
  await open(page, PROD, '#/scan/link');
  const requests = [];
  page.on('request', (req) => {
    if (req.url().includes('/api/') && req.method() === 'POST') requests.push(req.postData() || '');
  });
  await page.getByLabel('Havola', { exact: true }).fill('https://example.com/private-path?token=private-query#private-fragment');
  await page.getByRole('button', { name: 'Tekshirish', exact: true }).click();
  await expect(page.locator('.verdict h2')).toHaveText('Ma’lumot yetarli emas');
  expect(requests.some((s) => s.includes('example.com'))).toBe(true);
  expect(requests.join(' ')).not.toContain('private-path');
  expect(requests.join(' ')).not.toContain('private-query');
  expect(requests.join(' ')).not.toContain('private-fragment');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('checkout.history.v2') || '')).not.toContain('private-path');
});
