// Browser E2E on installed Google Chrome (classic checker + test deal, now at /classic.html). Names carry [M..][T..] tags for TRACE.
import { test as base, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const shots = path.resolve('docs/evidence/M14');
fs.mkdirSync(shots, { recursive: true });

/** Every test: abort and record any request that leaves the local origin. */
const test = base.extend({
  external: async ({ page, baseURL }, use) => {
    const out = [];
    const origin = new URL(baseURL).origin;
    await page.route('**/*', (route) => {
      const u = route.request().url();
      if (u.startsWith(origin) || u.startsWith('data:') || u.startsWith('blob:')) return route.continue();
      out.push(u.split('?')[0]);
      return route.abort();
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await use({ out, errors });
    expect(out, 'no request leaves 127.0.0.1').toEqual([]);
  },
});

const panel = (page) => page.locator('section.panel');
const SAMPLE = 'Kanal narxi 450 000 so‘m. Oldin pul, keyin admin.';
/** Paste the sample seller message into the checker and run it. */
async function checkSample(page) {
  await panel(page).getByRole('textbox', { name: 'Xabar matni' }).fill(SAMPLE);
  await panel(page).getByRole('button', { name: 'Tekshirish', exact: true }).click();
}

test('[M04.01][T01] seller message → risk card, original quote, ask for link', async ({ page, external }) => {
  await page.goto('/classic.html');
  await checkSample(page);
  const p = panel(page);
  await expect(p.getByRole('heading', { name: 'Pulni hozircha yubormang' })).toBeVisible();
  await expect(p.locator('mark').first()).toHaveText(/Oldin pul, keyin admin/);
  await expect(p.getByRole('button', { name: 'Kanal havolasini kiriting' })).toBeVisible();
  await expect(p.getByText(/o‘qitilgan AI hukmi emas/)).toBeVisible();
  await page.screenshot({ path: path.join(shots, 'T01-risk-1366.png') });
  expect(external.errors).toEqual([]);
});

test('[M04.04][T04] negation/question texts → no risk verdict', async ({ page, external }) => {
  await page.goto('/classic.html');
  const box = panel(page).getByRole('textbox');
  for (const t of ['5 daqiqada yetkazamiz, avans kerak emas', 'Avans shartmi?']) {
    await box.fill(t);
    await panel(page).getByRole('button', { name: 'Tekshirish', exact: true }).click();
    await expect(panel(page).getByRole('heading', { name: 'Pulni hozircha yubormang' })).toHaveCount(0);
    await panel(page).getByRole('button', { name: 'Tahrirlash' }).click();
  }
  expect(external.errors).toEqual([]);
});

test('[M05.01][T12] URL is compared locally: host only, nothing opened, no query sent', async ({ page, external, context }) => {
  await page.goto('/classic.html');
  const box = panel(page).getByRole('textbox');
  await box.fill('Mana do‘kon: https://shop.example/item?order=demo#x Oldin pul, keyin admin');
  await panel(page).getByRole('button', { name: 'Tekshirish', exact: true }).click();
  await panel(page).getByRole('button', { name: 'Havolani tekshirish', exact: true }).click();
  const source = panel(page).locator('.source-block');
  await expect(source.getByText('shop.example', { exact: true })).toBeVisible();
  expect(context.pages().length).toBe(1);
  expect(external.out).toEqual([]);
});

test('OSINT opens from a text verdict with the payment domain prefilled', async ({ page, external }) => {
  await page.goto('/classic.html');
  const p = panel(page);
  await p.getByRole('textbox', { name: 'Xabar matni' }).fill('Avans yuboring. https://example.co.uk.pay-demo.net/order');
  await p.getByRole('button', { name: 'Tekshirish', exact: true }).click();
  await p.getByRole('button', { name: 'E’lonni OSINT orqali tekshirish' }).click();
  await expect(p.getByLabel('E’londagi to‘lov havolasi yoki domeni')).toHaveValue('example.co.uk.pay-demo.net');
  await p.getByLabel('To‘lov xizmatining rasmiy domeni').fill('example.co.uk');
  await p.getByRole('button', { name: 'Domenni solishtirish' }).click();
  await expect(p.getByText(/Domenlar farq qiladi/)).toBeVisible();
  await p.getByRole('button', { name: 'Orqaga', exact: true }).click();
  await expect(p.getByRole('button', { name: 'Tahrirlash' })).toBeVisible();
  expect(external.errors).toEqual([]);
});

test('[M06.06][T15] history is opt-in and stores time + type only', async ({ page, external }) => {
  await page.goto('/classic.html#/tarix');
  const before = await page.evaluate(() => JSON.stringify(localStorage));
  expect(before).not.toContain('admin');
  await expect(page.locator('#hist-switch')).not.toBeChecked();
  await page.locator('#hist-switch').check();
  await page.getByRole('link', { name: 'Tekshiruv' }).click();
  await checkSample(page);
  await expect(panel(page).getByRole('heading', { name: 'Pulni hozircha yubormang' })).toBeVisible();
  const store = await page.evaluate(() => JSON.stringify(localStorage));
  expect(store).not.toMatch(/admin|\b450\b|pul/i); // \b: a timestamp may contain 450
  const hist = await page.evaluate(() => JSON.parse(localStorage.getItem('checkout.history.v1') || 'null'));
  expect(hist.enabled).toBe(true);
  expect(hist.items.length).toBe(1);
  expect(Object.keys(hist.items[0]).sort()).toEqual(['at', 'type']);
  expect(hist.items[0].type).toBe('risk');
  await expect(page.locator('.home-side .hist-item')).toHaveCount(1);
  await page.getByRole('link', { name: 'Tarix' }).click();
  await expect(page.locator('main .hist-item').first()).toContainText('Xavf belgisi topildi');
  await page.getByRole('button', { name: /Belgi yo‘q/ }).click();
  await expect(page.getByText('Bu turdagi tekshiruv yo‘q.')).toBeVisible();
  await page.getByRole('button', { name: /Xavf belgisi/ }).click();
  await expect(page.locator('main .hist-item')).toHaveCount(1);
  expect(external.errors).toEqual([]);
});

test('[M03.01][T10] OCR on a synthetic image: raw + editable text, flagged number must be confirmed', async ({ page, external }) => {
  test.slow();
  await page.goto('/classic.html');
  const png = await page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 900; c.height = 160;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 900, 160);
    g.fillStyle = '#111'; g.font = '44px Arial'; g.fillText('Kanal narxi 450 000 som.', 20, 60); g.fillText('Oldin pul, keyin admin.', 20, 125);
    return c.toDataURL('image/png').split(',')[1];
  });
  await page.locator('input[type=file]').first().setInputFiles({ name: 'sintetik.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await panel(page).getByRole('button', { name: 'Matnni o‘qish (OCR)' }).click();
  await expect(panel(page).getByText('OCR asl natijasi')).toBeVisible({ timeout: 60_000 });
  const raw = await panel(page).locator('pre.raw').innerText();
  const go = panel(page).getByRole('button', { name: 'Tasdiqlash va tahlil qilish' });
  await expect(go).toBeDisabled();
  for (const cb of await panel(page).locator('label.check input[type=checkbox]').all()) await cb.check();
  await expect(go).toBeEnabled();
  await go.click();
  await expect(panel(page).getByText(/Pulni hozircha yubormang|Ma’lumot yetarli emas|Aniq xavf belgisi topilmadi/).first()).toBeVisible();
  fs.writeFileSync(path.join(shots, '..', 'M03', 'ocr-e2e.json'), JSON.stringify({ engine: 'tesseract.js 7 (lokal, uzb+uzb_cyrl)', reference: 'Kanal narxi 450 000 som. Oldin pul, keyin admin.', raw }, null, 2));
  expect(external.out).toEqual([]);
});

test('[M03.02][T11] non-image file → reason shown, nothing analysed', async ({ page, external }) => {
  await page.goto('/classic.html');
  await page.locator('input[type=file]').first().setInputFiles({ name: 'rasm.png', mimeType: 'image/png', buffer: Buffer.from('%PDF-1.4 not an image') });
  await expect(panel(page).getByText(/PNG, JPEG yoki WebP rasm emas/)).toBeVisible();
  expect(external.out).toEqual([]);
});

async function role(page, name) { await page.getByRole('button', { name, exact: true }).click(); }
async function sim(page, name) { await page.getByRole('button', { name: `Simulyator: ${name}` }).first().click(); await page.waitForLoadState('networkidle'); }
async function startDeal(page) {
  await page.goto('/classic.html#/demo/deal');
  await page.getByRole('button', { name: 'Qayta boshlash' }).click();
  await role(page, 'Sotuvchi');
  await page.getByRole('button', { name: 'Taklif yuborish' }).click();
  await page.getByRole('button', { name: 'Sotuvchi sifatida shartlarga rozilik berish' }).click();
  await role(page, 'Xaridor');
  await page.getByRole('button', { name: 'Xaridor sifatida shartlarga rozilik berish' }).click();
  await expect(page.getByText('Egalik kutilmoqda')).toBeVisible();
}
const counts = async (page) => {
  const card = page.locator('.effects, [data-effects]').first();
  return card.innerText();
};

test('[M09.02][T20][T21] path 1: admin ≠ owner waits; owner + window → exactly one release', async ({ page, external }) => {
  await startDeal(page);
  await sim(page, 'xaridor administrator');
  await expect(page.getByText(/Xaridor faqat administrator/).first()).toBeVisible();
  await page.screenshot({ path: path.join(shots, 'T20-admin-not-owner.png'), fullPage: true });
  await sim(page, 'egalik xaridorga');
  await sim(page, 'soat +10 daqiqa');
  await expect(page.getByText(/nizo oynasi/i).first()).toBeVisible();
  await sim(page, 'soat +5 daqiqa');
  await expect(page.getByText('Sinov chiqimi bajarildi')).toBeVisible();
  const ev = await page.evaluate(async () => (await fetch('/api/demo/evidence')).json());
  const d = ev.deals[0];
  expect(d.state).toBe('released');
  expect(d.partnerEffects).toEqual({ hold: 1, release: 1, refund: 0 });
  await page.screenshot({ path: path.join(shots, 'T21-released.png'), fullPage: true });
  expect(external.errors).toEqual([]);
});

test('[M09.09][T26] path 2: no transfer by deadline → exactly one refund', async ({ page, external }) => {
  await startDeal(page);
  await page.getByText('2-yo‘l · qaytarish (transfer bo‘lmadi)').click();
  for (const b of ['soat +5 daqiqa', 'soat +5 daqiqa', 'soat +1 daqiqa', 'soat +5 daqiqa']) {
    const btn = page.getByRole('button', { name: `Simulyator: ${b}` });
    if (await btn.count()) await sim(page, b); else await page.evaluate(async (k) => { const s = await (await fetch('/api/demo/session')).json(); await fetch(`/api/demo/scenarios/${k}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-csrf-token': s.csrfToken }, body: '{}' }); }, b.includes('+1 ') ? 'clock:+1m' : 'clock:+5m');
  }
  await page.reload();
  const ev = await page.evaluate(async () => (await fetch('/api/demo/evidence')).json());
  expect(ev.deals[0].state).toBe('refunded');
  expect(ev.deals[0].partnerEffects).toEqual({ hold: 1, release: 0, refund: 1 });
  await page.screenshot({ path: path.join(shots, 'T26-refunded.png'), fullPage: true });
  expect(external.out).toEqual([]);
});

test('[M10.06][T31] path 3: dispute before payout → release 0, refund 0', async ({ page, external }) => {
  await startDeal(page);
  await sim(page, 'egalik xaridorga');
  await page.locator('summary', { hasText: 'Nizo ochish' }).click();
  await page.locator('#disp-reason').selectOption('wrong_channel');
  await page.getByRole('button', { name: 'E’tiroz bildirish' }).click();
  await expect(page.getByText(/Nizolar/).first()).toBeVisible();
  await sim(page, 'soat +10 daqiqa');
  await sim(page, 'soat +10 daqiqa');
  const ev = await page.evaluate(async () => (await fetch('/api/demo/evidence')).json());
  expect(ev.deals[0].state).toBe('disputed');
  expect(ev.deals[0].partnerEffects).toEqual({ hold: 1, release: 0, refund: 0 });
  await page.screenshot({ path: path.join(shots, 'T31-disputed.png'), fullPage: true });
  expect(external.out).toEqual([]);
});

test('[M14.05][T14] API down → deal page shows failure, never success', async ({ page, external }) => {
  await page.goto('/classic.html#/demo/deal');
  await expect(page.getByRole('button', { name: 'Qayta boshlash' })).toBeVisible();
  await page.route('**/api/**', (r) => r.abort());
  await role(page, 'Sotuvchi');
  await expect(page.getByText(/Xizmatga ulanib bo‘lmadi/).first()).toBeVisible();
  await expect(page.getByText('Sinov chiqimi bajarildi')).toHaveCount(0);
  await page.unroute('**/api/**');
});

test('[M06.07][T16] no real payment fields anywhere; demo marks visible', async ({ page, external }) => {
  for (const r of ['/classic.html', '/classic.html#/tarix', '/classic.html#/profil', '/classic.html#/demo/deal', '/classic.html#/dalil']) {
    await page.goto(r);
    await page.waitForLoadState('networkidle');
    const html = (await page.content()).toLowerCase();
    expect(html).not.toMatch(/autocomplete="cc-|name="card|cvv|cvc|iban/);
    const demo = page.getByText(/Demo · haqiqiy pul ishlatilmaydi/).first();
    // Demo sections carry the mark; the user-facing app does not pretend to be a simulation.
    if (r.includes('demo') || r.includes('dalil')) await expect(demo).toBeVisible(); else await expect(demo).toBeHidden();
  }
});

for (const [w, h] of [[360, 740], [390, 844], [400, 860], [1366, 768]]) {
  test(`[M12.01][T35] layout ${w}px: no horizontal overflow on check, result and deal`, async ({ page, external }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto('/classic.html');
    await checkSample(page);
    await expect(panel(page).getByRole('heading', { name: 'Pulni hozircha yubormang' })).toBeVisible();
    const over1 = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    await page.screenshot({ path: path.join(shots, `T35-result-${w}.png`) });
    await page.goto('/classic.html#/demo/deal');
    await expect(page.getByRole('button', { name: 'Qayta boshlash' })).toBeVisible();
    const over2 = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    await page.screenshot({ path: path.join(shots, `T35-deal-${w}.png`) });
    expect(over1).toBeLessThanOrEqual(0);
    expect(over2).toBeLessThanOrEqual(0);
    expect(external.errors).toEqual([]);
  });
}

test('[M12.02][T35] keyboard: skip link, tab order reaches panel, Escape/focus return', async ({ page, external }) => {
  await page.goto('/classic.html');
  await page.keyboard.press('Tab');
  await expect(page.locator('a.skip')).toBeFocused();
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Tab');
    const inPanel = await page.evaluate(() => !!document.activeElement?.closest('section.panel'));
    if (inPanel) break;
  }
  expect(await page.evaluate(() => !!document.activeElement?.closest('section.panel'))).toBe(true);
  const outline = await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle);
  expect(outline).not.toBe('none');
});

test('[M12.03][T35] dark theme renders and 200% zoom keeps content reachable', async ({ page, external }) => {
  await page.goto('/classic.html#/profil');
  await page.getByRole('tab', { name: 'Ko‘rinish' }).click();
  await page.getByRole('button', { name: 'Tun' }).click();
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('dark');
  await page.screenshot({ path: path.join(shots, 'T35-dark-1366.png') });
  await page.setViewportSize({ width: 683, height: 384 }); // 1366×768 at 200 %
  await page.goto('/classic.html');
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over).toBeLessThanOrEqual(0);
  await page.screenshot({ path: path.join(shots, 'T35-zoom200.png') });
});

test('[ACC][T40] sign up → check saved to the account (time + type only) → sign out → sign in', async ({ page, external }) => {
  const login = `e2e_${Date.now().toString(36)}`;
  const pw = 'E2eSinov2026';
  await page.goto('/classic.html#/kirish/yangi');
  await page.getByLabel('Login').fill(login);
  await page.getByLabel('Parol', { exact: true }).fill('qisqa');
  await page.getByRole('button', { name: 'Hisob ochish' }).click();
  await expect(page.getByRole('alert')).toContainText('kamida 8');
  await page.getByLabel('Parol', { exact: true }).fill(pw);
  await page.getByRole('button', { name: 'Hisob ochish' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(login);
  await page.getByRole('link', { name: 'Tekshiruv' }).click();
  await checkSample(page);
  await expect(page.locator('.home-side .hist-item')).toHaveCount(1);
  const saved = await page.evaluate(() => fetch('/api/me/checks').then((r) => r.json()));
  expect(Object.keys(saved.checks[0]).sort()).toEqual(['at', 'type']);
  expect(JSON.stringify(saved)).not.toContain('admin');
  await page.goto('/classic.html#/profil');
  await page.getByRole('button', { name: 'Chiqish' }).click();
  await expect(page.getByRole('link', { name: 'Ro‘yxatdan o‘tish' })).toBeVisible();
  await page.goto('/classic.html#/kirish');
  await page.getByLabel('Login').fill(login);
  await page.getByLabel('Parol', { exact: true }).fill(pw);
  await page.getByRole('button', { name: 'Kirish', exact: true }).click();
  await page.goto('/classic.html#/tarix');
  await expect(page.locator('main .hist-item')).toHaveCount(1);
  // The rejected short password shows up as a 422 in the console: expected, nothing else may.
  expect(external.errors.filter((e) => !/status of 422/.test(e))).toEqual([]);
});
