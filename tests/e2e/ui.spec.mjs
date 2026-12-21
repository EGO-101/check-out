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

test('[UI-2.01] desktop: header and left glass sidebar; active item has background and a line', async ({ page, external }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, '#/scan');
  const logo = await box(page.locator('.brand'));
  const nav = await box(page.locator('#nav'));
  const tools = await box(page.locator('.top-tools'));
  const main = await box(page.locator('main'));
  expect(logo.x).toBeLessThan(tools.x);
  expect(nav.x + nav.width).toBeLessThanOrEqual(main.x);
  expect(nav.y).toBeGreaterThan(logo.y + logo.height);
  expect(nav.height).toBeGreaterThan(nav.width);
  const active = page.locator('#nav [aria-current="page"]');
  await expect(active).toHaveText('Tekshirish');
  const look = await active.evaluate((el) => ({ bg: getComputedStyle(el).backgroundColor, line: getComputedStyle(el, '::after').height }));
  expect(look.bg).not.toBe('rgba(0, 0, 0, 0)');
  expect(look.line).toBe('20px');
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
  await page.route('**/api/reputation', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{"code":"boom","message":"boom"}' }));
  await input.fill('olx.uz.secure-pay.top/login');
  await input.press('Enter');
  await expect(page.locator('.reveal')).toHaveAttribute('data-state', 'error');
  await expect(page.locator('.state-line')).toHaveText('Tekshiruv bajarilmadi');
  await expect(page.locator('.collapser')).not.toHaveClass(/is-collapsed/);
  await expect(input).toHaveValue('olx.uz.secure-pay.top/login');
  await expect(input).toBeVisible();
  await page.screenshot({ path: path.join(shots, 'error-state.png') });
  await page.unroute('**/api/reputation');
  await page.getByRole('button', { name: 'Qayta urinish' }).click();
  await expect(page.locator('.reveal')).toHaveAttribute('data-state', 'ready');
  await expect(page.locator('.verdict h2')).toHaveText('Yuqori xavf');
});

test('[UI-2.05] slow network: the card folds into one line, the verdict card shows «checking», repeats are ignored (one request)', async ({ page, external }) => {
  await open(page, '#/scan/link');
  let calls = 0;
  let release;
  const gate = new Promise((r) => { release = r; });
  await page.route('**/api/reputation', async (r) => { calls++; await gate; await r.fallback(); });
  const input = page.getByLabel('Havola', { exact: true });
  await input.fill('olx.uz.secure-pay.top/login');
  const btn = page.getByRole('button', { name: 'Tekshirish', exact: true });
  await btn.click();
  await expect(page.locator('.checked-row')).toBeVisible();
  await expect(page.locator('.checked-row')).toContainText('Tekshirilgan havola');
  await expect(page.locator('.checked-row')).toContainText('olx.uz.secure-pay.top/login');
  await expect(page.locator('.collapser')).toHaveClass(/is-collapsed/);
  await expect(page.locator('.reveal')).toHaveAttribute('data-state', 'checking');
  await expect(page.locator('.state-line')).toHaveText('Tekshirilmoqda');
  await expect(page.locator('.verdict-card')).toBeFocused(); // keyboard / screen reader land on the verdict
  await btn.click({ force: true }).catch(() => {}); // inert: not clickable
  await page.keyboard.press('Enter');
  await page.locator('[data-scan="edit"]').click(); // ignored while busy
  await expect(page.locator('.collapser')).toHaveClass(/is-collapsed/);
  await page.screenshot({ path: path.join(shots, 'loading-state.png') });
  release();
  await expect(page.locator('.verdict h2')).toHaveText('Yuqori xavf');
  expect(calls).toBe(1);
  // Edit opens the card again with the text in it
  await page.locator('[data-scan="edit"]').click();
  await expect(page.locator('.collapser')).not.toHaveClass(/is-collapsed/);
  await expect(input).toHaveValue('olx.uz.secure-pay.top/login');
  await expect(input).toBeFocused();
});

test('[UI-2.06] phone: the first screen says what to do; order Summary → Evidence → indicator → Details; New check top right', async ({ page, external }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, '#/scan/message');
  await page.getByLabel('Sotuvchi xabari').fill(MSG);
  await page.getByRole('button', { name: 'Tekshirish', exact: true }).click();
  await expect(page.locator('.verdict h2')).toHaveText('Yuqori xavf');
  await expect(page.locator('.verdict-do')).toHaveText('Hozircha pul o‘tkazmang.');
  await expect(page.locator('.verdict h2 svg')).toHaveCount(1); // icon + words, not colour alone
  await page.waitForTimeout(400);
  const bar = await box(page.locator('#nav'));
  const doIt = await box(page.locator('.verdict-do'));
  expect(doIt.y + doIt.height, 'the action is on the first screen, above the bottom bar').toBeLessThanOrEqual(bar.y);
  const again = await box(page.getByRole('button', { name: 'Yangi tekshiruv' }));
  const state = await box(page.locator('.state-line'));
  expect(again.x).toBeGreaterThan(state.x + state.width);
  expect(again.y).toBeLessThan(doIt.y);
  const ys = await Promise.all(['.verdict-card', '.reveal-evidence .signals >> nth=0', '.meter-card', '.details-card'].map(async (sel) => (await box(page.locator(sel))).y));
  expect([...ys].sort((a, b) => a - b)).toEqual(ys);
  await expect(page.locator('.details-card')).not.toHaveAttribute('open', ''); // technical details folded away
  // the report is secondary
  await expect(page.locator('.meter-card').getByRole('button', { name: 'Shikoyat yuborish' })).not.toHaveClass(/btn-primary/);
  await page.screenshot({ path: path.join(shots, 'phone-first-screen.png') });
  // the last control is never hidden under the bottom bar
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  const last = await box(page.locator('.details-card'));
  expect(last.y + last.height).toBeLessThanOrEqual((await box(page.locator('#nav'))).y);
  await page.getByRole('button', { name: 'Yangi tekshiruv' }).click();
  await expect(page.locator('.reveal')).toHaveCount(0);
  await expect(page.getByLabel('Sotuvchi xabari')).toHaveValue('');
  await expect(page.getByLabel('Sotuvchi xabari')).toBeFocused();
});

test('[UI-2.06b] desktop: summary and indicator left, evidence right; evidence = highlighted phrase + explanation + source badge', async ({ page, external }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, '#/scan/message');
  await page.getByLabel('Sotuvchi xabari').fill(MSG);
  await page.getByRole('button', { name: 'Tekshirish', exact: true }).click();
  await expect(page.locator('.verdict h2')).toHaveText('Yuqori xavf');
  const hero = await box(page.locator('.verdict-card'));
  const meterB = await box(page.locator('.meter-card'));
  const ev = await box(page.locator('.reveal-evidence'));
  expect(meterB.y).toBeGreaterThan(hero.y);
  expect(Math.abs(meterB.x - hero.x)).toBeLessThan(2);
  expect(ev.x).toBeGreaterThan(hero.x + hero.width);
  const first = page.locator('.reveal-evidence .signal').first();
  await expect(first.locator('.ev-quote mark')).toContainText('oldindan to‘lov');
  await expect(first.locator('strong')).toHaveText('Shoshiltirib oldindan to‘lov so‘ralmoqda');
  await expect(first.locator('.src-badge')).toHaveText('Xabar tahlili');
  // soft yellow, not red, behind the phrase
  const bg = await first.locator('mark').evaluate((m) => getComputedStyle(m).backgroundImage);
  expect(bg).toContain('gradient');
});

test('[UI-2.06c] smart input first; the seven types wait under «Choose the type manually»', async ({ page, external }) => {
  await open(page, '#/scan');
  const toggle = page.getByRole('button', { name: 'Turni qo‘lda tanlash' });
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('.kinds')).toBeHidden();
  await expect(page.getByLabel('Aqlli kiritish')).toBeVisible();
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('.kinds button')).toHaveCount(8);
  await page.locator('.kinds').getByRole('button', { name: 'Telefon' }).click();
  await expect(page.getByLabel('Telefon raqami')).toBeVisible();
  // a direct link to one type opens the list
  await page.goto('/#/scan/card');
  await expect(page.locator('.kinds')).toBeVisible();
});

test('[UI-2.07] indicator: ring and number start together and stop together on the real value', async ({ page, external }) => {
  await open(page, '#/scan/message');
  await page.getByLabel('Sotuvchi xabari').fill(MSG);
  await page.evaluate(() => {
    /** @type {any} */ (window).__frames = [];
    const tick = () => { const m = document.querySelector('.meter.done'); if (m) { const n = m.querySelector('.num')?.textContent; /** @type {any} */ (window).__frames.push([performance.now(), Number(getComputedStyle(m).getPropertyValue('--p')), Number(n)]); } if (/** @type {any} */ (window).__frames.length < 600) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  });
  await page.getByRole('button', { name: 'Tekshirish', exact: true }).click();
  await expect(page.locator('.verdict h2')).toHaveText('Yuqori xavf');
  await page.waitForTimeout(1500);
  const frames = await page.evaluate(() => /** @type {any} */ (window).__frames);
  const final = frames[frames.length - 1];
  expect(final[1], 'settled on the real value').toBe(Number(await page.locator('.meter .num').textContent()));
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
    await page.waitForTimeout(400);
    const vb = await box(page.locator('.verdict-card'));
    expect(vb.y, 'verdict starts on the first screen').toBeLessThan(w < 800 ? 400 : 450);
    expect(await of()).toBeLessThanOrEqual(0);
    const cut = await page.evaluate(() => [...document.querySelectorAll('.nav-item span, .btn, .verdict h2, .scan-card-head h2')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent));
    expect(cut).toEqual([]);
    await page.goto('/#/');
    expect(await of()).toBeLessThanOrEqual(0);
  });
}
