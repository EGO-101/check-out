// UI-2: navigation, scan card, button states, result layout and motion — in a real browser, synthetic data only.
import { test as base, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const shots = path.resolve('CHECK-OUT-Progress/evidence/UI/e2e');
fs.mkdirSync(shots, { recursive: true });

const test = base.extend({
  external: async ({ page, baseURL }, use) => {
    const origin = new URL(baseURL).origin;
    const out = [];
    const errors = [];
    await page.route('**/*', (route) => {
      const u = route.request().url();
      if (u.startsWith(origin) || u.startsWith('data:') || u.startsWith('blob:')) return route.fallback();
      out.push(u.split('?')[0]);
      return route.abort();
    });
    page.on('pageerror', (e) => errors.push(String(e)));
    await use({ out, errors });
    expect(out, 'no request leaves 127.0.0.1').toEqual([]);
    expect(errors).toEqual([]);
  },
});

async function open(page, hash = '#/', prefs = {}) {
  await page.addInitScript((p) => { if (!sessionStorage.getItem('__init')) { localStorage.clear(); localStorage.setItem('checkout.prefs.v2', JSON.stringify({ lang: 'uz', palette: 'cyber', theme: 'dark', ...p })); sessionStorage.setItem('__init', '1'); } }, prefs);
  await page.goto('/' + hash);
  await expect(page.locator('#boot')).toHaveCount(0, { timeout: 10_000 });
}
const box = (loc) => loc.boundingBox();
const MSG = 'Avval 100% oldindan to‘lov qiling, kartaga 8600 1234 5678 9012 ga tashlang. Bugun ulgurmasangiz boshqasiga sotaman.';

test('[UI-2.01] desktop: logo left, sections centre, tools right; active item has background and a line', async ({ page, external }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, '#/scan');
  const logo = await box(page.locator('.brand'));
  const nav = await box(page.locator('#nav'));
  const tools = await box(page.locator('.top-tools'));
  expect(logo.x).toBeLessThan(nav.x);
  expect(nav.x + nav.width).toBeLessThan(tools.x);
  expect(Math.abs(nav.x + nav.width / 2 - 720)).toBeLessThan(40);
  expect(nav.y).toBeLessThan(40); // in the top bar, not a side rail
  const active = page.locator('#nav [aria-current="page"]');
  await expect(active).toHaveText('Tekshirish');
  const look = await active.evaluate((el) => ({ bg: getComputedStyle(el).backgroundColor, line: getComputedStyle(el, '::after').height }));
  expect(look.bg).not.toBe('rgba(0, 0, 0, 0)');
  expect(look.line).toBe('2px');
  for (const n of ['Asosiy', 'Tekshirish', 'Bitim', 'Tarix']) await expect(page.locator('#nav').getByRole('link', { name: n })).toBeVisible();
  await expect(page.locator('.top-tools').getByRole('link', { name: /Bildirishnomalar|Profil/ }).first()).toBeVisible();
});

test('[UI-2.02] phone: bottom bar with icon + label; «More» keeps every secondary section; Escape returns focus', async ({ page, external }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  const nav = page.locator('#nav');
  expect((await box(nav)).y).toBeGreaterThan(700);
  for (const n of ['Asosiy', 'Tekshirish', 'Bitim', 'Tarix']) await expect(nav.getByRole('link', { name: n })).toBeVisible();
  const more = nav.getByRole('button', { name: 'Ko‘proq' });
  for (const el of await nav.locator('.nav-item').all()) { const b = await box(el); expect(b.height).toBeGreaterThanOrEqual(44); expect(b.width).toBeGreaterThanOrEqual(44); }
  await more.click();
  const dlg = page.getByRole('dialog', { name: 'Ko‘proq' });
  for (const n of ['Ogohlantirishlar', 'Profil', 'Xarid sessiyalari', 'Chekni tekshirish', 'APK va QR skaneri', 'Shikoyat yuborish', 'Ilova haqida']) await expect(dlg.getByRole('link', { name: n })).toBeVisible();
  await expect(dlg.getByRole('link').first()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dlg).toHaveCount(0);
  await expect(more).toBeFocused();
  await more.press('Enter');
  await page.getByRole('dialog').getByRole('link', { name: 'Ogohlantirishlar' }).click();
  await expect(page).toHaveURL(/#\/alerts/);
  await expect(more).toHaveAttribute('aria-current', 'page');
  await page.screenshot({ path: path.join(shots, 'phone-alerts-more-active.png') });
});

test('[UI-2.03] scan card: name + guidance on top, attach left, Check right; on a phone Check is full width', async ({ page, external }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, '#/scan');
  const card = page.locator('.scan-card');
  await expect(card.locator('.scan-card-head')).toContainText('Aqlli kiritish');
  const attach = await box(card.getByRole('button', { name: 'Skrinshot biriktirish' }));
  const run = await box(card.getByRole('button', { name: 'Tekshirish', exact: true }));
  expect(attach.x).toBeLessThan(run.x);
  expect(Math.abs(attach.y - run.y)).toBeLessThan(4);
  await page.setViewportSize({ width: 360, height: 780 });
  const cardBox = await box(card);
  const runM = await box(card.getByRole('button', { name: 'Tekshirish', exact: true }));
  expect(runM.width).toBeGreaterThan(cardBox.width - 2 * 24 - 2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

test('[UI-2.04] empty submit, keyboard Clear, error keeps the text, retry works', async ({ page, external }) => {
  await open(page, '#/scan/link');
  const input = page.getByLabel('Havola', { exact: true });
  await page.getByRole('button', { name: 'Tekshirish', exact: true }).click();
  await expect(page.locator('.field-error')).toHaveText('Majburiy maydon');
  await expect(input).toBeFocused();
  await expect(input).toHaveAttribute('aria-invalid', 'true');
  // Clear: hidden while empty, reachable with Tab, clears with Enter and returns focus to the field
  await input.fill('olx.uz.secure-pay.top/login');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Kiritilgan matnni tozalash' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(input).toHaveValue('');
  await expect(input).toBeFocused();
  // server error → its own state, text still there
  await page.route('**/api/scan', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{"code":"boom","message":"boom"}' }));
  await input.fill('olx.uz.secure-pay.top/login');
  await input.press('Enter');
  await expect(page.locator('.reveal')).toHaveAttribute('data-state', 'error');
  await expect(page.locator('.state-line')).toHaveText('Tekshiruv bajarilmadi');
  await expect(input).toHaveValue('olx.uz.secure-pay.top/login');
  await expect(input).not.toHaveAttribute('readonly', '');
  await page.screenshot({ path: path.join(shots, 'error-state.png') });
  await page.unroute('**/api/scan');
  await page.getByRole('button', { name: 'Qayta urinish' }).click();
  await expect(page.locator('.reveal')).toHaveAttribute('data-state', 'ready');
  await expect(page.locator('.verdict h2')).toHaveText('Yuqori xavf');
});

test('[UI-2.05] slow network: Check keeps its size, shows loading, blocks repeats (one request)', async ({ page, external }) => {
  await open(page, '#/scan/link');
  let calls = 0;
  let release;
  const gate = new Promise((r) => { release = r; });
  await page.route('**/api/scan', async (r) => { calls++; await gate; await r.fallback(); });
  await page.getByLabel('Havola', { exact: true }).fill('olx.uz.secure-pay.top/login');
  const btn = page.getByRole('button', { name: 'Tekshirish', exact: true });
  const before = await box(btn);
  await btn.click();
  await expect(btn).toHaveAttribute('aria-busy', 'true');
  await expect(page.locator('.reveal')).toHaveAttribute('data-state', 'checking');
  await expect(page.locator('.state-line')).toHaveText('Tekshirilmoqda');
  const during = await box(btn);
  expect(Math.round(during.width)).toBe(Math.round(before.width));
  expect(Math.round(during.height)).toBe(Math.round(before.height));
  await expect(btn).toBeFocused(); // focus is not dropped to <body>
  await btn.click({ force: true });
  await page.keyboard.press('Enter');
  await page.getByLabel('Havola', { exact: true }).press('Enter');
  await page.screenshot({ path: path.join(shots, 'loading-state.png') });
  release();
  await expect(page.locator('.verdict h2')).toHaveText('Yuqori xavf');
  await expect(btn).not.toHaveAttribute('aria-busy', 'true');
  expect(calls).toBe(1);
});

test('[UI-2.06] result: summary + recommendation left, evidence right (desktop); summary → recommendation → evidence (phone); New check', async ({ page, external }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, '#/scan/message');
  await page.getByLabel('Sotuvchi xabari').fill(MSG);
  await page.getByRole('button', { name: 'Tekshirish', exact: true }).click();
  await expect(page.locator('.verdict h2')).toHaveText('Yuqori xavf');
  await expect(page.locator('.state-line')).toHaveText('Natija tayyor');
  await expect(page.locator('.verdict h2 svg')).toHaveCount(1); // level carries an icon, not colour alone
  const side = await box(page.locator('.reveal-side'));
  const recs = await box(page.locator('.reveal-side .recs'));
  const sig = await box(page.locator('.reveal-body .signals'));
  expect(recs.x).toBeGreaterThanOrEqual(side.x);
  expect(sig.x).toBeGreaterThan(side.x + side.width);
  await page.setViewportSize({ width: 390, height: 844 });
  const v = await box(page.locator('.verdict'));
  const r = await box(page.locator('.reveal-side .recs'));
  const s = await box(page.locator('.reveal-body .signals'));
  expect(v.y).toBeLessThan(r.y);
  expect(r.y).toBeLessThan(s.y);
  // the last control is never hidden under the bottom bar
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  const last = await box(page.locator('main .reveal-body > *').last());
  const bar = await box(page.locator('#nav'));
  expect(last.y + last.height).toBeLessThanOrEqual(bar.y);
  await page.getByRole('button', { name: 'Yangi tekshiruv' }).click();
  await expect(page.locator('.reveal')).toHaveCount(0);
  await expect(page.getByLabel('Sotuvchi xabari')).toHaveValue('');
  await expect(page.getByLabel('Sotuvchi xabari')).toBeFocused();
});

test('[UI-2.07] indicator: ring and number start together and stop together on the real value', async ({ page, external }) => {
  await open(page, '#/scan/message');
  await page.getByLabel('Sotuvchi xabari').fill(MSG);
  await page.evaluate(() => {
    /** @type {any} */ (window).__frames = [];
    const tick = () => { const m = document.querySelector('.meter.done'); if (m) { const n = m.querySelector('.num')?.textContent; /** @type {any} */ (window).__frames.push([performance.now(), Number(getComputedStyle(m).getPropertyValue('--p')), Number(n)]); } if (/** @type {any} */ (window).__frames.length < 120) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  });
  await page.getByRole('button', { name: 'Tekshirish', exact: true }).click();
  await expect(page.locator('.verdict h2')).toHaveText('Yuqori xavf');
  await page.waitForTimeout(900);
  const frames = await page.evaluate(() => /** @type {any} */ (window).__frames);
  const final = frames[frames.length - 1];
  expect(final[1]).toBe(final[2]); // ring value === number
  expect(final[2]).toBeGreaterThan(0);
  for (const [, ring, num] of frames) expect(Math.abs(ring - num)).toBeLessThanOrEqual(1); // same curve every frame
  const moving = frames.filter(([, ring]) => ring > 0 && ring < final[1]);
  expect(moving.length).toBeGreaterThan(3); // it animates…
  const end = frames.find(([, ring]) => ring === final[1]);
  const start = frames.find(([, ring]) => ring > 0);
  expect(end[0] - start[0]).toBeLessThan(700); // …within ~550 ms
  // resizing does not replay it
  await page.setViewportSize({ width: 800, height: 700 });
  await page.waitForTimeout(100);
  expect(await page.locator('.meter .num').textContent()).toBe(String(final[2]));
});

test('[UI-2.08] reduced motion: final value at once, no movement', async ({ page, external }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, '#/scan/message');
  await page.getByLabel('Sotuvchi xabari').fill(MSG);
  await page.getByRole('button', { name: 'Tekshirish', exact: true }).click();
  await expect(page.locator('.verdict h2')).toHaveText('Yuqori xavf');
  const p = await page.locator('.meter').evaluate((m) => [Number(getComputedStyle(m).getPropertyValue('--p')), Number(m.querySelector('.num')?.textContent)]);
  expect(p[0]).toBe(p[1]);
  const dur = await page.locator('.signal').first().evaluate((el) => parseFloat(getComputedStyle(el).animationDuration));
  expect(dur).toBeLessThan(0.01);
});

test('[UI-2.09] attach a screenshot from the smart card: switches to Screenshot with the preview', async ({ page, external }) => {
  await open(page, '#/scan');
  // a synthetic image drawn in the page (no real chat)
  const png = Buffer.from(await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 480; c.height = 200; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 480, 200); x.fillStyle = '#000'; x.font = '28px sans-serif'; x.fillText('Avval oldindan to‘lov qiling', 20, 100); return c.toDataURL('image/png').split(',')[1]; }), 'base64');
  await page.locator('.scan-card input[type="file"]').setInputFiles({ name: 'synthetic.png', mimeType: 'image/png', buffer: png });
  await expect(page.locator('.kinds').getByRole('button', { name: 'Skrinshot' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.shot-preview')).toBeVisible();
});

for (const w of [360, 390, 768, 1440]) {
  test(`[UI-2.10] ${w}px: no horizontal scroll, Check visible above the bar, title not cut`, async ({ page, external }) => {
    await page.setViewportSize({ width: w, height: w < 800 ? 780 : 900 });
    await open(page, '#/scan');
    const of = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(await of()).toBeLessThanOrEqual(0);
    const run = page.getByRole('button', { name: 'Tekshirish', exact: true });
    await run.scrollIntoViewIfNeeded();
    const rb = await box(run);
    const nb = await box(page.locator('#nav'));
    if (w < 1024) expect(rb.y + rb.height).toBeLessThanOrEqual(nb.y);
    await page.locator('main textarea').fill(MSG);
    await run.click();
    await expect(page.locator('.verdict h2')).toBeVisible();
    expect(await of()).toBeLessThanOrEqual(0);
    const cut = await page.evaluate(() => [...document.querySelectorAll('.nav-item span, .btn, .verdict h2, .scan-card-head h2')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent));
    expect(cut).toEqual([]);
    await page.goto('/#/');
    expect(await of()).toBeLessThanOrEqual(0);
  });
}
