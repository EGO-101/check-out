// CHECK-OUT platform E2E on installed Google Chrome. Synthetic data only; nothing leaves 127.0.0.1.
import { test as base, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const shots = path.resolve('docs/evidence/PLATFORM');
fs.mkdirSync(shots, { recursive: true });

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

/** Fresh device state in Uzbek, Cyber Blue dark. */
async function open(page, hash = '#/', prefs = {}) {
  await page.addInitScript((p) => { if (!sessionStorage.getItem('__init')) { localStorage.clear(); localStorage.setItem('checkout.prefs.v2', JSON.stringify({ lang: 'uz', palette: 'cyber', theme: 'dark', ...p })); sessionStorage.setItem('__init', '1'); } }, prefs);
  await page.goto('/' + hash);
  await expect(page.locator('#boot')).toHaveCount(0, { timeout: 10_000 });
}
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test('[PLAT-E01] home: question, lens, five quick checks, floating nav; no errors', async ({ page, external }) => {
  await open(page);
  await expect(page.getByRole('heading', { name: 'Bugun nimani tekshiramiz?' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tekshiruvni boshlash' })).toBeVisible();
  for (const q of ['Karta', 'Havola', 'Skrinshot', 'Xabar', 'Sotuvchi']) await expect(page.locator('.quick').getByRole('link', { name: q })).toBeVisible();
  for (const n of ['Asosiy', 'Tekshirish', 'Bitim', 'Tarix']) await expect(page.locator('#nav').getByRole('link', { name: n })).toBeVisible();
  await expect(page.locator('#nav').getByRole('button', { name: 'Ko‘proq' })).toBeVisible();
  for (const n of ['Bildirishnomalar', 'Profil']) await expect(page.locator('.top-tools').getByRole('link', { name: n })).toBeVisible();
  await expect(page.getByText('.APK fayllarni ochmang')).toBeVisible();
  expect(external.errors).toEqual([]);
});

test('[PLAT-E02] smart input: message → high risk with explained signals; saved masked to history', async ({ page, external }) => {
  await open(page, '#/scan');
  await page.getByLabel('Aqlli kiritish').fill('Tabriklaymiz! Payme bonusi. 5 daqiqada SMS kodni ayting. To‘lov: http://paymee.uz/pay karta 8600 9999 0000 1116');
  await expect(page.getByText('Aniqlandi: Xabar')).toBeVisible();
  await page.getByRole('button', { name: 'Tekshirish', exact: true }).click();
  await expect(page.locator('.verdict h2')).toHaveText('Yuqori xavf', { timeout: 15_000 });
  await expect(page.getByText('Maxfiy kod so‘ralmoqda')).toBeVisible();
  await expect(page.getByText('Brend va havola mos emas')).toBeVisible();
  await expect(page.getByText('Bu natijada demo yozuvlar ishlatilgan.')).toBeVisible();
  await expect(page.locator('.original')).toContainText('8600 •••• •••• 1116');
  await page.screenshot({ path: path.join(shots, 'result-high.png'), fullPage: true });
  const stored = await page.evaluate(() => localStorage.getItem('checkout.history.v2'));
  expect(stored).not.toContain('8600999900001116');
  expect(stored).not.toContain('SMS kodni');
  await page.goto('/#/history');
  await expect(page.locator('.item').first()).toContainText('Yuqori xavf');
  expect(external.errors).toEqual([]);
});

test('[PLAT-E03] link, card, phone and username forms; card UNKNOWN without data, demo card HIGH', async ({ page, external }) => {
  await open(page, '#/scan/link');
  await page.getByLabel('Havola', { exact: true }).fill('https://payme.uz/home');
  await page.getByRole('button', { name: 'Tekshirish', exact: true }).click();
  await expect(page.locator('.verdict h2')).toHaveText('Past xavf');
  await expect(page.locator('.verdict').getByText(/Bu xavfsizlik kafolati emas\./)).toBeVisible();
  await page.getByRole('button', { name: 'Yangi tekshiruv' }).click();
  await page.locator('.kinds').getByRole('button', { name: 'Karta' }).click();
  await page.getByLabel('Sotuvchi bergan karta raqami').fill('8600999900003336');
  await expect(page.getByLabel('Sotuvchi bergan karta raqami')).toHaveValue('8600 9999 0000 3336');
  await page.getByRole('button', { name: 'Tekshirish', exact: true }).click();
  await expect(page.locator('.verdict h2')).toHaveText('Ma’lumot yetarli emas');
  await page.getByRole('button', { name: 'Yangi tekshiruv' }).click();
  await page.locator('.kinds').getByRole('button', { name: 'Karta' }).click();
  await page.getByLabel('Sotuvchi bergan karta raqami').fill('8600 9999 0000 1116');
  await page.getByRole('button', { name: 'Tekshirish', exact: true }).click();
  await expect(page.locator('.verdict h2')).toHaveText('Yuqori xavf');
  await page.getByRole('button', { name: 'Yangi tekshiruv' }).click();
  await page.locator('.kinds').getByRole('button', { name: 'Telefon' }).click();
  await page.getByLabel('Telefon raqami').fill('+7 912 345 67 89');
  await page.getByRole('button', { name: 'Tekshirish', exact: true }).click();
  await expect(page.locator('.verdict h2')).toHaveText('Ma’lumot yetarli emas');
  expect(external.errors).toEqual([]);
});

test('[PLAT-E04] server down: link check still answers from on-device rules and says so', async ({ page, external }) => {
  await open(page, '#/scan/link');
  await page.route('**/api/reputation', (r) => r.abort());
  await page.getByLabel('Havola', { exact: true }).fill('http://paymee.uz/login');
  await page.getByRole('button', { name: 'Tekshirish', exact: true }).click();
  await expect(page.locator('.verdict h2')).toHaveText('Yuqori xavf');
  await expect(page.getByText('Server javob bermayapti. Natija faqat qurilmadagi qoidalar asosida.')).toBeVisible();
  await page.unroute('**/api/reputation');
  void external;
});

test('[PLAT-E05] six visual modes and three languages', async ({ page, external }) => {
  await open(page);
  for (const palette of ['ruby', 'emerald', 'cyber']) {
    for (const theme of ['dark', 'light']) {
      await page.evaluate(([p, t]) => { localStorage.setItem('checkout.prefs.v2', JSON.stringify({ ...JSON.parse(localStorage.getItem('checkout.prefs.v2') || '{}'), palette: p, theme: t })); }, [palette, theme]);
      await page.reload();
      await expect(page.locator('#boot')).toHaveCount(0, { timeout: 10_000 });
      await page.waitForTimeout(500);
      await expect(page.locator('html')).toHaveAttribute('data-palette', palette);
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      const [fg, bg] = await page.evaluate(() => { const cs = getComputedStyle(document.body); return [cs.color, cs.backgroundColor]; });
      expect(fg).not.toEqual(bg);
      await page.screenshot({ path: path.join(shots, `theme-${palette}-${theme}.png`) });
    }
  }
  await page.getByRole('button', { name: /^Til/ }).click();
  await page.getByRole('button', { name: 'Русский' }).click();
  await expect(page.getByRole('heading', { name: 'Что проверим сегодня?' })).toBeVisible();
  await page.getByRole('button', { name: /^Язык/ }).click();
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.getByRole('heading', { name: 'What are we checking today?' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  expect(external.errors).toEqual([]);
});

test('[REDESIGN] theme controls, legacy migration, persistence and history filters', async ({ page, external }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, '#/profile/appearance', { palette: 'golden' });
  await expect(page.locator('html')).toHaveAttribute('data-palette', 'emerald');
  await expect(page.locator('.palette-choice')).toHaveCount(3);
  await page.getByRole('button', { name: 'Qizil' }).click();
  await page.getByRole('button', { name: 'Kunduzgi' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-palette', 'ruby');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.reload();
  await expect(page.locator('#boot')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Qizil' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Kunduzgi' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Yashil' }).click();
  await page.getByRole('button', { name: 'Tungi' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-palette', 'emerald');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.locator('#nav [data-nav="home"]').click();
  await page.getByRole('button', { name: 'Tekshiruvni boshlash' }).click();
  await page.getByLabel('Aqlli kiritish').fill('https://payme.uz/home');
  await page.getByRole('button', { name: 'Tekshirish', exact: true }).click();
  await expect(page.locator('.verdict h2')).toHaveText('Past xavf');
  await page.locator('#nav [data-nav="history"]').click();
  await expect(page.locator('.history-entry')).toHaveCount(1);
  await page.locator('.history-detail summary').click();
  await expect(page.locator('.history-detail')).toHaveAttribute('open', '');
  await page.getByLabel('Boshlanish sanasi').fill('2099-01-01');
  await expect(page.locator('.history-entry')).toHaveCount(0);
  await page.getByLabel('Boshlanish sanasi').fill('');
  await page.getByLabel('Saralash').selectOption('oldest');
  await expect(page.locator('.history-entry')).toHaveCount(1);
  await page.locator('#nav [data-nav="pay"]').click();
  await expect(page.getByRole('link', { name: 'Ro‘yxatdan o‘tish' })).toBeVisible();
  await page.locator('#nav [data-nav="more"]').click();
  await expect(page.getByRole('dialog', { name: 'Ko‘proq' })).toBeVisible();
  expect(external.errors).toEqual([]);
});

for (const w of [320, 375, 390, 430, 768, 1024, 1440, 1920]) {
  test(`[PLAT-E06] ${w}px: no horizontal overflow on home, scan result, history and profile`, async ({ page, external }) => {
    await page.setViewportSize({ width: w, height: w < 800 ? 820 : 900 });
    await open(page);
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await page.goto('/#/scan/link');
    await page.getByLabel('Havola', { exact: true }).fill('olx.uz.secure-pay.top/login');
    await page.getByRole('button', { name: 'Tekshirish', exact: true }).click();
    await expect(page.locator('.verdict h2')).toBeVisible();
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    for (const r of ['#/history', '#/profile', '#/alerts', '#/sessions', '#/profile/privacy']) { await page.goto('/' + r); await page.waitForTimeout(150); expect(await overflow(page), r).toBeLessThanOrEqual(0); }
    if ([375, 1440].includes(w)) { await page.goto('/#/'); await page.waitForTimeout(600); await page.screenshot({ path: path.join(shots, `home-${w}.png`) }); }
    expect(external.errors).toEqual([]);
  });
}

test('[PLAT-E07] account: sign up → check saved to account → purchase session with intelligence → report → no admin access', async ({ page, external }) => {
  await open(page, '#/auth/signup');
  const login = `e2e_${Date.now().toString(36)}`;
  await page.getByLabel('Login').fill(login);
  await page.getByLabel('Parol').fill('parol12345');
  await page.getByRole('button', { name: 'Ro‘yxatdan o‘tish' }).click();
  await expect(page.getByText(`@${login}`)).toBeVisible();
  await page.goto('/#/sessions');
  await page.getByLabel('Yangi sessiya').fill('Yangi telefon xaridi');
  await page.getByRole('button', { name: 'Yaratish' }).click();
  await expect(page.getByRole('heading', { name: 'Yangi telefon xaridi' })).toBeVisible();
  await page.getByRole('link', { name: 'Tekshiruv qo‘shish' }).click();
  await page.getByRole('button', { name: 'Turni qo‘lda tanlash' }).click();
  await page.locator('.kinds').getByRole('button', { name: 'Xabar' }).click();
  await page.getByLabel('Sotuvchi xabari').fill('70% chegirma! Kartaga tashlang 8600 9999 0000 3336');
  await page.getByRole('button', { name: 'Tekshirish', exact: true }).click();
  await expect(page.locator('.verdict h2')).toHaveText('Ehtiyot bo‘ling');
  await page.goto('/#/scan/card');
  await page.getByLabel('Sotuvchi bergan karta raqami').fill('9860 9999 0000 2224');
  await page.getByRole('button', { name: 'Tekshirish', exact: true }).click();
  await expect(page.locator('.verdict h2')).toHaveText('Yuqori xavf');
  await page.goto('/#/sessions');
  await page.getByRole('link', { name: /Yangi telefon xaridi/ }).click();
  await expect(page.getByText(/Kartalar mos emas/)).toBeVisible();
  await page.getByRole('button', { name: 'Bekor qildim' }).click();
  await expect(page.locator('.timeline')).toContainText('Qaror');
  await page.screenshot({ path: path.join(shots, 'session-intel.png'), fullPage: true });
  await page.goto('/#/report');
  await page.getByLabel('Nima haqida').selectOption('domain');
  await page.getByLabel('Qiymat (havola, telefon, @nom yoki karta)').fill('fake-shop-e2e.uz');
  await page.getByLabel('Qisqa izoh').fill('Avans oldi va javob bermay qoldi');
  await page.locator('#r-ok').check();
  await page.getByRole('button', { name: 'Shikoyat yuborish' }).click();
  await expect(page.getByText('Shikoyat yuborildi')).toBeVisible();
  await page.goto('/admin.html');
  await expect(page.getByRole('heading', { name: 'Ruxsat yo‘q' })).toBeVisible();
  expect(external.errors.filter((e) => !/status of 4\d\d/.test(e))).toEqual([]);
});

test('[PLAT-E08] Edge Assist: two buttons, Quick Scan sheet, Escape closes', async ({ page, external }) => {
  await open(page);
  await page.getByRole('button', { name: 'Edge Assist' }).click();
  await expect(page.getByRole('button', { name: 'Tezkor tekshiruv' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'CHECK-OUT’ni ochish' })).toBeVisible();
  await page.getByRole('button', { name: 'Tezkor tekshiruv' }).click();
  const dlg = page.getByRole('dialog', { name: 'Tezkor tekshiruv' });
  await expect(dlg).toBeVisible();
  await dlg.getByLabel('Aqlli kiritish').fill('@payme_support');
  await dlg.getByRole('button', { name: 'Tekshirish', exact: true }).click();
  await expect(dlg.locator('.verdict h2')).toHaveText('Yuqori xavf');
  await page.keyboard.press('Escape');
  await expect(dlg).toHaveCount(0);
  expect(external.errors).toEqual([]);
});

test('[PLAT-E09] demo mode: high-risk scenario runs the real engine and opens the session verdict', async ({ page, external }) => {
  await open(page, '#/demo');
  await expect(page.getByText('Demo rejim: barcha yozuvlar sun’iy.')).toBeVisible();
  await page.locator('[data-demo="s3"]').click();
  await expect(page.getByRole('link', { name: 'CHECK-OUT Intelligence' })).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('.verdict h2').first()).toHaveText('Yuqori xavf');
  await page.getByRole('link', { name: 'CHECK-OUT Intelligence' }).click();
  await expect(page.locator('#intel-h')).toBeVisible();
  expect(external.errors).toEqual([]);
});

test('[PLAT-E10] privacy center: privacy mode blurs, history off stops saving, delete clears device', async ({ page, external }) => {
  await open(page, '#/profile/privacy');
  // Stabilised: the shell re-renders once api.init() settles; interact only after the network is idle,
  // and assert outcomes (switch state, stored prefs) rather than transient UI such as the 3.3 s toast.
  await page.waitForLoadState('networkidle');
  const history = page.getByRole('switch', { name: /Tekshiruv tarixini saqlash/ });
  const privacy = page.getByRole('switch', { name: /Privacy Mode/ });
  await history.uncheck();
  await expect(history).not.toBeChecked();
  await privacy.check();
  await expect(privacy).toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('data-privacy', 'on');
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('checkout.prefs.v2') || '{}').saveHistory)).toBe(false);
  await page.goto('/#/scan/phone');
  await page.getByLabel('Telefon raqami').fill('+998 90 123 45 67');
  await page.getByRole('button', { name: 'Tekshirish', exact: true }).click();
  await expect(page.getByText('Tarix o‘chirilgan — natija saqlanmadi')).toBeVisible();
  await page.goto('/#/profile/privacy');
  await page.getByRole('button', { name: 'Barcha ma’lumotlarni o‘chirish' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Barcha ma’lumotlarni o‘chirish' }).click();
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('checkout.history.v2'))).toBeNull();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('checkout.prefs.v2') || '{}').privacyMode ?? false)).toBe(false);
  await expect(page.locator('html')).toHaveAttribute('data-privacy', 'off');
  expect(external.errors).toEqual([]);
});

test('[MVP-021] session intelligence: changed seller phone and Telegram account are flagged; deleting the session deletes its checks', async ({ page, external }) => {
  await open(page, '#/auth/signup');
  const login = `e2e_s_${Date.now().toString(36)}`;
  await page.getByLabel('Login').fill(login);
  await page.getByLabel('Parol').fill('parol12345');
  await page.getByRole('button', { name: 'Ro‘yxatdan o‘tish' }).click();
  await expect(page.getByText(`@${login}`)).toBeVisible();
  await page.goto('/#/sessions');
  await page.getByLabel('Yangi sessiya').fill('Noutbuk xaridi');
  await page.getByRole('button', { name: 'Yaratish' }).click();
  await expect(page.getByRole('heading', { name: 'Noutbuk xaridi' })).toBeVisible();
  for (const v of ['+998 90 123 45 67', '+998 91 765 43 21']) {
    await page.goto('/#/history'); // leave the result view so the form renders again
    await page.goto('/#/scan/phone');
    await page.getByLabel('Telefon raqami').fill(v);
    await page.getByRole('button', { name: 'Tekshirish', exact: true }).click();
    await expect(page.locator('.verdict h2')).toBeVisible();
  }
  await page.goto('/#/scan/message');
  await page.getByLabel('Sotuvchi xabari').fill('Salom, endi @laptop_seller ga yozing, eski akkaunt @laptop_store yopildi');
  await page.getByRole('button', { name: 'Tekshirish', exact: true }).click();
  await expect(page.locator('.verdict h2')).toBeVisible();
  await page.goto('/#/sessions');
  await page.getByRole('link', { name: /Noutbuk xaridi/ }).click();
  await expect(page.getByText(/Telefonlar mos emas/)).toBeVisible();
  await expect(page.getByText(/Telegram akkauntlar mos emas/)).toBeVisible();
  await expect(page.getByText(/123|765/)).toHaveCount(0);
  await page.screenshot({ path: path.join(shots, 'session-identity-mismatch.png'), fullPage: true });
  await page.getByRole('button', { name: 'Sessiyani o‘chirish' }).click();
  await expect(page.getByText('Sessiya va undagi 3 ta tekshiruv o‘chiriladi. Davom etilsinmi?')).toBeVisible();
  await page.getByRole('button', { name: 'Sessiyani o‘chirish' }).last().click();
  await expect(page).toHaveURL(/#\/sessions$/);
  const scans = await page.evaluate(async () => (await (await fetch('/api/me/scans')).json()).scans.length);
  expect(scans).toBe(0);
  expect(external.errors.filter((e) => !/status of 4\d\d/.test(e))).toEqual([]);
});
