// MVP-026 / MVP-040 / EXT-1.1: the real MV3 extension (dist/extension) loaded into a clean,
// throw-away browser profile (Microsoft Edge by default; branded Google Chrome no longer accepts
// --load-extension). Release package: manifest, one-click flow wiring, side panel input → verdict,
// same QuickScan level as the web app, OCR, errors, links, keyboard, narrow widths.
//
// Page scan: automation cannot press the toolbar icon, so it cannot receive activeTab. The scan
// flow (confirm → cancel / tab switch / capture → OCR) runs against a TEST-ONLY copy of the build
// (dist/extension-e2e) whose manifest adds "tabs" + <all_urls> to stand in for activeTab. The click
// handler itself is the real one (worker.js onAction via its test hook). The release manifest is
// asserted separately and never gets those permissions.
import { test, expect, chromium } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ext = path.resolve('dist/extension');
const extE2E = path.resolve('dist/extension-e2e');
const shots = path.resolve('CHECK-OUT-Progress/evidence/EXT-1.1');
fs.mkdirSync(shots, { recursive: true });
const BASE = process.env.BASE_URL || 'http://127.0.0.1:5178';
const SITE = 'https://check-out-jbv6.onrender.com';

/** @param {string} dir */
async function launch(dir) {
  let lastError = '';
  for (const channel of [...new Set([process.env.EXT_CHANNEL, 'msedge', 'chromium'].filter(Boolean))]) {
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'checkout-ext-'));
    try {
      const ctx = await chromium.launchPersistentContext(profile, {
        channel, headless: true, locale: 'uz-UZ', viewport: { width: 360, height: 860 },
        args: [`--disable-extensions-except=${dir}`, `--load-extension=${dir}`],
      });
      // No real network from the extension's links: record the request, answer locally.
      await ctx.route(/^https:\/\/check-out-jbv6\.onrender\.com\//, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>site</title>' }));
      let [sw] = ctx.serviceWorkers();
      if (!sw) sw = await ctx.waitForEvent('serviceworker', { timeout: 15_000 });
      return { ctx, sw, id: new URL(sw.url()).host, profile, error: '' };
    } catch (e) {
      lastError += `${channel}: ${String(/** @type {any} */ (e).message).split('\n')[0]}; `;
      fs.rmSync(profile, { recursive: true, force: true });
    }
  }
  return { ctx: /** @type {any} */ (null), sw: /** @type {any} */ (null), id: '', profile: '', error: lastError };
}

/** @type {Awaited<ReturnType<typeof launch>>} */ let R;
/** @type {Awaited<ReturnType<typeof launch>>} */ let T;
test.beforeAll(async () => {
  fs.rmSync(extE2E, { recursive: true, force: true });
  fs.cpSync(ext, extE2E, { recursive: true });
  const m = JSON.parse(fs.readFileSync(path.join(extE2E, 'manifest.json'), 'utf8'));
  m.name = 'CHECK-OUT (e2e test build)';
  m.permissions = [...m.permissions, 'tabs'];
  m.host_permissions = ['<all_urls>'];
  fs.writeFileSync(path.join(extE2E, 'manifest.json'), JSON.stringify(m, null, 2));
  R = await launch(ext);
});
test.beforeEach(() => { test.skip(!R?.ctx, `no browser that loads unpacked extensions: ${R?.error}`); });
test.afterAll(async () => {
  for (const x of [R, T]) { await x?.ctx?.close(); if (x?.profile) fs.rmSync(x.profile, { recursive: true, force: true }); }
  fs.rmSync(extE2E, { recursive: true, force: true });
});

/** @param {Awaited<ReturnType<typeof launch>>} X @param {number} [width] */
async function openPanel(X, width = 360) {
  const p = await X.ctx.newPage();
  await p.setViewportSize({ width, height: 860 });
  await p.goto(`chrome-extension://${X.id}/sidepanel.html`);
  await expect(p.locator('#msg')).toBeVisible();
  return p;
}
/** @param {import('@playwright/test').Page} p @param {string} text */
async function check(p, text) {
  await p.locator('#msg').fill(text);
  await p.getByRole('button', { name: 'Tekshirish', exact: true }).click();
  await expect(p.locator('.sp-verdict')).toBeVisible();
}
/**
 * Runs the real toolbar-click handler for the tab showing `page`, the way Chrome calls it:
 * with the active tab (id, windowId, url). Returns what the handler returned.
 * @param {Awaited<ReturnType<typeof launch>>} X @param {import('@playwright/test').Page} page @param {string|undefined} [url]
 */
async function iconClick(X, page, url = page.url()) {
  await page.bringToFront();
  return X.sw.evaluate(async (u) => {
    const c = /** @type {any} */ (globalThis).chrome;
    const [tab] = await c.tabs.query({ active: true, lastFocusedWindow: true });
    return /** @type {any} */ (globalThis).__checkoutAction({ id: tab.id, windowId: tab.windowId, url: u });
  }, url);
}

const FIXTURES = [
  'АВАНСНИ ҲОЗИР ТАШЛАНГ!',
  'Kanal narxi 450 000 so‘m. Oldin pul, keyin admin.',
  'Payme bonus: http://paymee.uz/login kartangizni kiriting, kod keladi, kodni ayting',
  'Срочно переведите предоплату, иначе отдам другому',
  'Avans haqida keyin gaplashamiz, avval tovarni ko‘rsating',
  'Salom, ertaga uchrashamiz, tovarni ko‘rib keyin to‘layman.',
];

test('[EXT-1] release manifest 1.1.0: no popup in the main flow, no new permissions, fallback popup has one button', async () => {
  expect(R.id).toMatch(/^[a-p]{32}$/);
  const p = await openPanel(R);
  const manifest = await p.evaluate(() => /** @type {any} */ (globalThis).chrome.runtime.getManifest());
  expect(manifest.version).toBe('1.1.0');
  expect(manifest.manifest_version).toBe(3);
  expect(manifest.action.default_popup).toBeUndefined();
  expect(manifest.permissions.slice().sort()).toEqual(['activeTab', 'scripting', 'sidePanel']);
  expect(manifest.host_permissions).toBeUndefined();
  expect(manifest.content_scripts).toBeUndefined();
  // no localhost / 127.0.0.1 link anywhere in the release package (vendor excluded)
  const own = fs.readdirSync(ext, { recursive: true }).map(String).filter((f) => /\.(js|html|json|css)$/.test(f) && !f.startsWith('vendor'));
  for (const f of own) expect(fs.readFileSync(path.join(ext, f), 'utf8'), f).not.toMatch(/https?:\/\/(?:127\.0\.0\.1|localhost)/);
  const popup = await R.ctx.newPage();
  await popup.goto(`chrome-extension://${R.id}/popup.html`);
  await expect(popup.getByRole('button')).toHaveCount(1);
  await expect(popup.getByRole('button', { name: 'Panelni ochish' })).toBeVisible();
  await popup.close(); await p.close();
});

test('[EXT-2] icon click runs the real handler: grant recorded, nothing read; refused panel → one-button fallback popup', async () => {
  const site = await R.ctx.newPage();
  await site.goto(`${BASE}/#/`);
  const res = await iconClick(R, site);
  // Without a real user gesture Chrome refuses sidePanel.open → the fallback popup is set for this tab.
  const popup = await R.sw.evaluate(async () => {
    const c = /** @type {any} */ (globalThis).chrome;
    const [tab] = await c.tabs.query({ active: true, lastFocusedWindow: true });
    return c.action.getPopup({ tabId: tab.id });
  });
  if (res.ok) expect(popup).toBe('');
  else expect(popup).toMatch(/popup\.html$/);
  fs.writeFileSync(path.join(shots, 'icon-click-headless.txt'), `sidePanel.open from automation: ${res.ok ? 'opened' : 'refused (no user gesture) → fallback popup set'}\npopup for tab: ${popup || '(none)'}\n`);
  await site.close();
});

test('[EXT-3][MVP-040] same text → same QuickScan level in the extension and in the web app', async () => {
  const panel = await openPanel(R);
  const web = await R.ctx.newPage();
  await web.goto(BASE);
  await web.evaluate(() => { localStorage.setItem('checkout.prefs.v2', JSON.stringify({ lang: 'uz', palette: 'cyber', theme: 'dark' })); });
  const seen = [];
  for (const text of FIXTURES) {
    await panel.bringToFront();
    if (!(await panel.locator('#msg').isVisible())) await panel.getByRole('button', { name: 'Yangi tekshiruv' }).click();
    await check(panel, text);
    const q = panel.locator('[data-quick-level]');
    await expect(q).toHaveAttribute('data-quick-contract', 'quickscan/1');
    const extLevel = await q.getAttribute('data-quick-level');
    // the shown level is never milder than QuickScan; "no signal" never next to HIGH/CAUTION
    const shown = await panel.locator('.sp-verdict').getAttribute('data-level');
    if (extLevel === 'high') expect(shown).toBe('high');
    if (extLevel === 'caution') expect(['caution', 'high']).toContain(shown);

    await web.goto(`${BASE}/#/history`);
    await web.goto(`${BASE}/#/scan/message`);
    await web.getByLabel('Sotuvchi xabari').fill(text);
    await web.getByRole('button', { name: 'Tekshirish', exact: true }).click();
    const v = web.locator('[data-quick-level]');
    await expect(v).toHaveAttribute('data-quick-contract', 'quickscan/1', { timeout: 15_000 });
    expect(extLevel, text).toBe(await v.getAttribute('data-quick-level'));
    seen.push(`${extLevel}\t${shown}\t${text}`);
  }
  expect(new Set(seen.map((s) => s.split('\t')[0])).size).toBeGreaterThanOrEqual(2);
  fs.writeFileSync(path.join(shots, 'cross-surface.txt'), `quickscan(ext=web)\tshown\ttext\n${seen.join('\n')}\n`);
  await web.close(); await panel.close();
});

test('[EXT-4] verdict first: high risk → "do not pay" → the phrase; input folds; evidence/details fold', async () => {
  const p = await openPanel(R);
  await expect(p.getByRole('button', { name: 'Ko‘proq' })).toBeVisible();
  await expect(p.getByText('Pul yuborishdan oldin tekshiring')).toBeVisible();
  await p.screenshot({ path: path.join(shots, '1-panel.png') });
  await p.locator('#msg').fill('Kanal narxi 450 000 so‘m. Oldin pul, keyin admin.');
  await expect(p.getByRole('radio', { name: 'Xabar' })).toBeChecked();
  await expect(p.locator('#kind-note')).toHaveText('Avtomatik aniqlandi');
  await p.screenshot({ path: path.join(shots, '2-input.png') });
  await p.getByRole('button', { name: 'Tekshirish', exact: true }).click();
  const v = p.locator('.sp-verdict');
  await expect(v).toBeFocused();
  await expect(v).toHaveAttribute('data-level', 'high');
  await expect(v.locator('.sp-level')).toHaveText('Yuqori xavf');
  await expect(p.locator('#res-h')).toHaveText('Hozircha pul yubormang.');
  await expect(p.locator('.sp-quote')).toHaveText('Oldin pul, keyin admin');
  await expect(p.locator('.sp-badge').first()).toHaveText('Xabar matni');
  await expect(p.locator('.sp-meter')).toHaveAttribute('aria-label', 'Xavf indikatori 70 / 100');
  await expect(p.locator('.sp-meter-num')).toHaveText('70');
  // announced once to screen readers
  await expect(p.locator('[aria-live="polite"]')).toContainText('Yuqori xavf. Hozircha pul yubormang.');
  // the long form is gone: one compact "checked message" row
  await expect(p.locator('#msg')).toHaveCount(0);
  await expect(p.locator('.sp-checked')).toContainText('Tekshirilgan xabar');
  // verdict, step and key evidence are on the first screen (360 × 640)
  await p.setViewportSize({ width: 360, height: 640 });
  for (const sel of ['.sp-verdict', '.sp-key']) {
    const box = await p.locator(sel).boundingBox();
    expect(box && box.y + box.height, sel).toBeLessThanOrEqual(640);
  }
  await p.setViewportSize({ width: 360, height: 860 });
  await p.screenshot({ path: path.join(shots, '3-result.png') });
  const folds = p.locator('details.sp-fold');
  await expect(folds).toHaveCount(2);
  await expect(folds.nth(0)).not.toHaveAttribute('open', '');
  await p.getByText('Dalillar', { exact: true }).click();
  await expect(p.locator('.original mark')).toHaveText('Oldin pul, keyin admin');
  await p.getByText('Tafsilotlar', { exact: true }).click();
  await expect(p.locator('.sp-fold .facts')).toContainText('Bu firibgarlik ehtimoli emas');
  await expect(p.locator('.sp-fold .facts')).toContainText('Xabar matni:');
  await p.close();
});

test('[EXT-5] "no signal" is not "trusted"; too little text → "not enough information"; unsure type → user picks', async () => {
  const p = await openPanel(R);
  await check(p, 'Salom, ertaga uchrashamiz, tovarni ko‘rib keyin to‘layman.');
  await expect(p.locator('.sp-verdict')).toHaveAttribute('data-level', 'low');
  await expect(p.locator('.sp-level')).toHaveText('Xavf belgisi aniqlanmadi');
  await expect(p.locator('#res-h')).toHaveText('Bu sotuvchi ishonchli degani emas.');
  await expect(p.locator('.sp-key')).toContainText('Bu kafolat emas');
  await p.getByRole('button', { name: 'Yangi tekshiruv' }).click();
  await expect(p.locator('#msg')).toBeFocused();
  await expect(p.locator('#msg')).toHaveValue('');
  // two words: not detected → the user has to choose; Tekshirish waits
  await p.locator('#msg').fill('salom aka');
  await expect(p.locator('#kind-note')).toHaveText('Turini tanlang: xabarmi yoki havola?');
  await expect(p.getByRole('button', { name: 'Tekshirish', exact: true })).toBeDisabled();
  await p.getByRole('radio', { name: 'Xabar' }).check();
  await p.getByRole('button', { name: 'Tekshirish', exact: true }).click();
  await expect(p.locator('.sp-verdict')).toHaveAttribute('data-level', 'unknown');
  await expect(p.locator('.sp-level')).toHaveText('Ma’lumot yetarli emas');
  await expect(p.locator('.sp-meter')).toHaveCount(0);
  await p.close();
});

test('[EXT-6] link: detected as "Havola", based on the link, local catalogue only; edit invalidates the old verdict', async () => {
  const p = await openPanel(R);
  await p.locator('#msg').fill('http://paymee.uz/login');
  await expect(p.getByRole('radio', { name: 'Havola' })).toBeChecked();
  await p.getByRole('button', { name: 'Tekshirish', exact: true }).click();
  await expect(p.locator('.sp-verdict')).toHaveAttribute('data-level', 'high');
  await expect(p.locator('#res-h')).toHaveText('Havolani ochmang va karta ma’lumotini kiritmang.');
  await expect(p.locator('.sp-badge').first()).toHaveText('Havola');
  await expect(p.locator('.sp-checked')).toContainText('Tekshirilgan havola');
  await p.getByText('Dalillar', { exact: true }).click();
  await expect(p.locator('.sp-source .source-block')).toBeVisible();
  await expect(p.locator('.sp-source')).toContainText('lokal namuna katalogi');
  await p.screenshot({ path: path.join(shots, 'link-result.png'), fullPage: true });
  // edit → change → the old verdict is gone, the new one is about the new text
  await p.getByRole('button', { name: 'Tahrirlash' }).click();
  await expect(p.locator('#msg')).toBeFocused();
  await expect(p.locator('#msg')).toHaveValue('http://paymee.uz/login');
  await p.locator('#msg').fill('Kanal narxi 450 000 so‘m. Oldin pul, keyin admin.');
  await p.getByRole('radio', { name: 'Xabar' }).check();
  await expect(p.locator('.sp-verdict')).toHaveCount(0);
  await p.getByRole('button', { name: 'Tekshirish', exact: true }).click();
  await expect(p.locator('.sp-verdict')).toHaveAttribute('data-level', 'high');
  await expect(p.locator('.sp-checked')).toContainText('Oldin pul');
  await p.close();
});

test('[EXT-7] screenshot OCR on the device → confirm → verdict based on OCR; OCR cancel; wrong file; empty image', async () => {
  const p = await openPanel(R);
  const make = (/** @type {string[]} */ lines) => p.evaluate((ls) => {
    const c = document.createElement('canvas'); c.width = 1000; c.height = 220;
    const g = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#111'; g.font = '52px Arial';
    ls.forEach((l, i) => g.fillText(l, 24, 78 + i * 82));
    return c.toDataURL('image/png').split(',')[1];
  }, lines);
  const png = await make(['Kanal narxi 450 000 som.', 'Oldin pul, keyin admin.']);
  const file = { name: 'skrinshot.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') };
  // wrong type: content is checked, not the name
  await p.locator('#img-file').setInputFiles({ name: 'x.png', mimeType: 'image/png', buffer: Buffer.from('not an image at all') });
  await expect(p.locator('.msg')).toContainText('PNG, JPEG yoki WebP rasm emas');
  await p.getByRole('button', { name: 'Matnni qo‘lda kiritish' }).click();
  // cancel first, then a full run
  await p.locator('#img-file').setInputFiles(file);
  await p.getByRole('button', { name: 'Matnni o‘qish (OCR)' }).click();
  await p.getByRole('button', { name: 'Bekor qilish' }).click();
  await expect(p.getByText('O‘qish bekor qilindi.')).toBeVisible();
  await expect(p.locator('.sp-verdict')).toHaveCount(0);
  await p.getByRole('button', { name: 'Matnni o‘qish (OCR)' }).click();
  const raw = p.locator('pre.raw');
  await raw.waitFor({ timeout: 60_000 });
  await expect(raw).toContainText(/Oldin pul, keyin admin/i);
  for (const cb of await p.getByRole('checkbox').all()) await cb.check();
  await p.getByRole('button', { name: 'Tasdiqlash va tahlil qilish' }).click();
  await expect(p.locator('#res-h')).toHaveText('Hozircha pul yubormang.');
  await expect(p.locator('.sp-badge').first()).toHaveText('Rasm (OCR)');
  await expect(p.locator('.sp-checked')).toContainText('Rasmdan o‘qilgan matn');
  await expect(p.locator('[data-quick-level]')).toHaveAttribute('data-quick-contract', 'quickscan/1');
  // an image with no text: no verdict, a clear message
  await p.getByRole('button', { name: 'Yangi tekshiruv' }).click();
  const blank = await make([]);
  await p.locator('#img-file').setInputFiles({ name: 'bo‘sh.png', mimeType: 'image/png', buffer: Buffer.from(blank, 'base64') });
  await p.getByRole('button', { name: 'Matnni o‘qish (OCR)' }).click();
  await expect(p.locator('pre.raw')).toHaveText('(matn aniqlanmadi)', { timeout: 60_000 });
  await expect(p.locator('[aria-live="polite"]')).toContainText('Rasmda matn aniqlanmadi');
  await expect(p.getByRole('button', { name: 'Tasdiqlash va tahlil qilish' })).toBeDisabled();
  await p.close();
});

test('[EXT-8] page check without the icon grant: explained, nothing captured, manual paths stay open', async () => {
  const p = await openPanel(R);
  await expect(p.locator('#scan-state')).toHaveText('Avval sahifada CHECK-OUT belgisini bosing');
  await p.locator('#scan-page').click();
  await expect(p.getByRole('alert')).toContainText('Ruxsat yo‘q: tekshirmoqchi bo‘lgan sahifada brauzer panelidagi CHECK-OUT belgisini bir marta bosing.');
  await expect(p.getByRole('button', { name: 'Ruxsat beraman, tasvirni olish' })).toHaveCount(0);
  await p.getByRole('button', { name: 'Matnni qo‘lda kiritish' }).click();
  await check(p, 'Kanal narxi 450 000 so‘m. Oldin pul, keyin admin.');
  await p.close();
});

test('[EXT-9] internal browser page: the icon click says why the page check cannot work; manual input works', async () => {
  const internal = await R.ctx.newPage();
  await internal.goto('about:blank');
  const p = await openPanel(R);
  // Chrome passes no URL for chrome:// pages; about:blank stands in (no URL → internal page).
  await iconClick(R, internal, undefined);
  await expect(p.locator('#scan-state')).toHaveText('Bu sahifada ishlamaydi (ichki sahifa)');
  await p.locator('#scan-page').click();
  await expect(p.getByRole('alert')).toContainText('Chrome ichki sahifalari (chrome://, Web Store)');
  await p.getByRole('button', { name: 'Matnni qo‘lda kiritish' }).click();
  await check(p, 'Avans haqida keyin gaplashamiz, avval tovarni ko‘rsating');
  await internal.close(); await p.close();
});

test('[EXT-10] "Ko‘proq": live site and sandbox deal open in a new tab at the public address; accent; no localhost', async () => {
  const p = await openPanel(R);
  await p.getByRole('button', { name: 'Ko‘proq' }).click();
  const dlg = p.locator('dialog[open]');
  await expect(dlg).toBeVisible();
  await p.screenshot({ path: path.join(shots, 'more.png') });
  let tab = R.ctx.waitForEvent('page');
  await dlg.getByRole('button', { name: /Saytni ochish/ }).click();
  let t = await tab;
  await t.waitForLoadState();
  expect(t.url()).toBe(`${SITE}/`);
  await t.close();
  await p.getByRole('button', { name: 'Ko‘proq' }).click();
  tab = R.ctx.waitForEvent('page');
  await p.locator('dialog[open]').getByRole('button', { name: /Sinov bitimi/ }).click();
  t = await tab;
  await t.waitForLoadState();
  expect(t.url()).toBe(`${SITE}/#/pay`);
  await t.close();
  // accent lives in "Ko‘proq" and only tints the background
  await p.getByRole('button', { name: 'Ko‘proq' }).click();
  await p.locator('dialog[open]').getByRole('radio', { name: 'Premium Red' }).check();
  await expect(p.locator('html')).toHaveAttribute('data-accent', 'red');
  await p.keyboard.press('Escape');
  await expect(p.locator('dialog[open]')).toHaveCount(0);
  await expect(p.getByRole('button', { name: 'Ko‘proq' })).toBeFocused();
  const btnBg = await p.evaluate(() => { const b = document.createElement('button'); b.className = 'btn btn-primary'; document.querySelector('.panel')?.append(b); const c = getComputedStyle(b).backgroundColor; b.remove(); return c; });
  expect(btnBg).toBe('rgb(78, 171, 245)');
  await p.evaluate(() => localStorage.removeItem('checkout.accent'));
  await p.close();
});

test('[EXT-11] keyboard order, focus, reduced motion, 320/360/420 px without horizontal scroll, ≥44 px targets', async () => {
  const p = await openPanel(R);
  await p.locator('#msg').fill('Kanal narxi 450 000 so‘m. Oldin pul, keyin admin.');
  const order = [];
  for (let i = 0; i < 5; i++) {
    await p.keyboard.press('Tab');
    order.push(await p.evaluate(() => { const a = /** @type {HTMLElement} */ (document.activeElement); return a.getAttribute('aria-label') || (a instanceof HTMLInputElement ? `radio:${a.value}` : '') || a.textContent?.trim().split('\n')[0] || a.tagName; }));
  }
  expect(order[0]).toBe('Maydonni tozalash');
  expect(order[1]).toBe('radio:message');
  expect(order[2]).toBe('Tekshirish');
  expect(order[3]).toMatch(/^Sahifani tekshirish/);
  expect(order[4]).toMatch(/^Skrinshot tanlash/);
  fs.writeFileSync(path.join(shots, 'tab-order.txt'), `${order.join('\n')}\n`);
  await p.locator('#msg').focus();
  await p.keyboard.press('Tab'); await p.keyboard.press('Tab'); await p.keyboard.press('Tab');
  await p.keyboard.press('Enter');
  await expect(p.locator('.sp-verdict')).toBeFocused();
  await p.close();

  for (const width of [320, 360, 420]) {
    const q = await openPanel(R, width);
    await q.emulateMedia({ reducedMotion: 'reduce' });
    await check(q, 'Kanal narxi 450 000 so‘m. Oldin pul, keyin admin.');
    await expect(q.locator('.sp-meter-num')).toHaveText('70'); // no count-up
    expect(await q.locator('.sp-verdict').evaluate((e) => getComputedStyle(e).animationName)).toBe('none');
    await q.getByText('Dalillar', { exact: true }).click();
    await q.getByText('Tafsilotlar', { exact: true }).click();
    expect(await q.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${width}px`).toBe(0);
    const small = await q.evaluate(() => [...document.querySelectorAll('.panel button, .panel summary')].filter((e) => {
      const r = e.getBoundingClientRect(); return r.width > 0 && r.height < 44;
    }).map((e) => e.textContent));
    expect(small, `${width}px`).toEqual([]);
    await q.close();
  }
});

test('[EXT-12] page check (test build with tabs + <all_urls> standing in for activeTab): confirm shows domain, cancel reads nothing, tab switch cancels, capture → OCR', async () => {
  test.setTimeout(180_000); // second browser launch + on-device OCR
  T = await launch(extE2E);
  test.skip(!T.ctx, T.error);
  const site = await T.ctx.newPage();
  await site.setViewportSize({ width: 900, height: 400 });
  await site.goto(`${BASE}/#/`);
  await site.evaluate(() => { document.body.innerHTML = '<p style="font:48px Arial;padding:40px;background:#fff;color:#111">Kanal narxi 450 000 som. Oldin pul, keyin admin.</p>'; });
  const p = await openPanel(T);
  const host = new URL(BASE).host;
  await iconClick(T, site);
  await expect(p.locator('#scan-state')).toHaveText(`Ko‘rinib turgan qism · ${host}`);
  // confirm view, then cancel: back to input, no image, no verdict
  await p.locator('#scan-page').click();
  await expect(p.getByRole('heading', { name: 'Sahifani tekshirish' })).toBeVisible();
  await expect(p.locator('.facts')).toContainText(host);
  await expect(p.locator('.facts')).toContainText('Joriy oynada hozir ko‘rinib turgan qismning bitta tasviri');
  await p.screenshot({ path: path.join(shots, 'scan-confirm.png') });
  await p.getByRole('button', { name: 'Bekor qilish' }).click();
  await expect(p.locator('#msg')).toBeVisible();
  await expect(p.locator('[aria-live="polite"]')).toContainText('Bekor qilindi. Sahifadan hech narsa olinmadi.');
  await expect(p.locator('.sp-verdict, canvas.preview')).toHaveCount(0);
  // tab switch while the confirm view is open cancels it
  await iconClick(T, site);
  await p.locator('#scan-page').click();
  await expect(p.getByRole('heading', { name: 'Sahifani tekshirish' })).toBeVisible();
  const other = await T.ctx.newPage();
  await other.goto(`${BASE}/#/history`);
  await other.bringToFront();
  await expect(p.getByRole('alert')).toContainText('Boshqa tab faollashdi');
  await expect(p.getByRole('button', { name: 'Ruxsat beraman, tasvirni olish' })).toHaveCount(0);
  await other.close();
  await p.getByRole('button', { name: 'Matnni qo‘lda kiritish' }).click();
  // full run: grant → confirm → capture visible part → OCR on the device → confirm text → verdict
  await iconClick(T, site);
  await p.locator('#scan-page').click();
  await p.getByRole('button', { name: 'Ruxsat beraman, tasvirni olish' }).click();
  await p.getByRole('button', { name: 'Matnni o‘qish (OCR)' }).click({ timeout: 15_000 });
  await p.locator('pre.raw').waitFor({ timeout: 60_000 });
  await expect(p.locator('pre.raw')).toContainText(/Oldin pul/i);
  // OCR can misread individual glyphs across browser/platform fonts. The user
  // verifies and, where necessary, corrects the captured content before analysis.
  const confirmedText = 'Kanal narxi 450 000 som. Oldin pul, keyin admin.';
  if ((await p.locator('#ocr-edit').inputValue()).replace(/\s+/g, ' ').trim() !== confirmedText) {
    await p.locator('#ocr-edit').fill(confirmedText);
  }
  for (const cb of await p.getByRole('checkbox').all()) await cb.check();
  await p.getByRole('button', { name: 'Tasdiqlash va tahlil qilish' }).click();
  await expect(p.locator('.sp-badge').first()).toHaveText('Sahifa tasviri (OCR)');
  await expect(p.locator('.sp-checked')).toContainText('Sahifadan o‘qilgan matn');
  await expect(p.locator('#res-h')).toHaveText('Hozircha pul yubormang.');
  // one capture per grant: the next page check needs a new icon click
  await p.getByRole('button', { name: 'Yangi tekshiruv' }).click();
  await p.locator('#scan-page').click();
  await expect(p.getByRole('alert')).toBeVisible();
  await site.close(); await p.close();
});
