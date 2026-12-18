// MVP-024 E2E: recovery codes → forgotten password on a fresh device; Privacy Center AI opt-out hides the AI offer.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const shots = path.resolve('CHECK-OUT-Progress/evidence/MVP-024');
fs.mkdirSync(shots, { recursive: true });
const init = () => { if (!sessionStorage.getItem('__init')) { localStorage.clear(); localStorage.setItem('checkout.prefs.v2', JSON.stringify({ lang: 'uz', palette: 'cyber', theme: 'dark' })); sessionStorage.setItem('__init', '1'); } };

test('[MVP-024] recovery codes → reset password on another device; AI "never" removes the AI offer', async ({ page, browser, baseURL }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(init);
  const login = `rcv_${Date.now().toString(36)}`;
  await page.goto('/#/auth/signup');
  await page.getByLabel('Login').fill(login);
  await page.getByLabel('Parol').fill('parol12345');
  await page.getByRole('button', { name: 'Ro‘yxatdan o‘tish' }).click();
  await expect(page.getByText(`@${login}`)).toBeVisible();

  // account → recovery codes
  await page.goto('/#/profile/account');
  const card = page.locator('#recovery-card');
  await expect(card.getByText('Hali tiklash kodlari yaratilmagan.')).toBeVisible();
  await card.getByLabel('Joriy parol').fill('parol12345');
  await card.getByRole('button', { name: 'Yangi kodlar yaratish' }).click();
  const codes = card.locator('[data-recovery="codes"] li');
  await expect(codes).toHaveCount(8);
  await expect(card.getByText('8 / 8 ta kod qoldi')).toBeVisible();
  await page.waitForTimeout(500);
  await card.screenshot({ path: path.join(shots, 'recovery-codes.png') });
  const code = (await codes.first().textContent())?.trim() || '';
  expect(code).toMatch(/^[A-Z2-9]{5}-[A-Z2-9]{5}$/);

  // Privacy Center: AI off → result screen shows no AI offer
  await page.goto('/#/profile/privacy');
  const ai = page.locator('#ai-privacy');
  await expect(ai.getByText(/AI xizmati: mock \(DEMO\)/)).toBeVisible();
  await ai.getByRole('switch', { name: 'AI tahlilini taklif qilish' }).uncheck();
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(shots, 'privacy-ai-off.png'), fullPage: true });
  await page.goto('/#/scan/message');
  await page.getByLabel('Sotuvchi xabari').fill('Hozir avans tashlang, keyin jo‘nataman');
  await page.getByRole('button', { name: 'Tekshirish', exact: true }).click();
  await expect(page.locator('.verdict h2')).toBeVisible();
  await expect(page.getByText('AI tahlili Maxfiylik markazida o‘chirilgan.')).toBeVisible();
  await expect(page.locator('.ai-box')).toHaveCount(0);

  // a fresh device: "Forgot your password?" → code → new password → signed in
  const ctx = await browser.newContext({ baseURL, locale: 'uz-UZ' });
  const p2 = await ctx.newPage();
  await p2.addInitScript(init);
  await p2.goto('/#/auth/signin');
  await p2.getByRole('link', { name: 'Parolni unutdingizmi?' }).click();
  await expect(p2.getByRole('heading', { name: 'Hisobni tiklash' })).toBeVisible();
  await p2.getByLabel('Login').fill(login);
  await p2.getByLabel('Tiklash kodi').fill(code.toLowerCase());
  await p2.getByLabel('Yangi parol').fill('yangiParol77');
  await p2.getByRole('button', { name: 'Parolni tiklash' }).click();
  await expect(p2.getByText(`@${login}`)).toBeVisible();
  await p2.waitForTimeout(500);
  await p2.screenshot({ path: path.join(shots, 'recovered.png') });
  // the first device was signed out by the recovery
  const me = await (await page.request.get('/api/auth/me')).json();
  expect(me.user).toBeNull();
  await ctx.close();
  expect(errors).toEqual([]);
});
