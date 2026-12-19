// Stage 3 (part 2) E2E: Simple mode card (A30), partners page (live widget + request), owner objection form.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const shots = path.resolve('CHECK-OUT-Progress/evidence/LOCAL-TOOLS');
fs.mkdirSync(shots, { recursive: true });
const init = (p) => { if (!sessionStorage.getItem('__init')) { localStorage.clear(); localStorage.setItem('checkout.prefs.v2', JSON.stringify({ lang: 'uz', palette: 'cyber', theme: 'dark', ...p })); sessionStorage.setItem('__init', '1'); } };

test('[A30] Simple mode: large text and one plain card instead of scores; details one tap away', async ({ page }) => {
  await page.addInitScript(init, { simpleMode: true });
  await page.goto('/#/scan/link');
  await expect(page.locator('html')).toHaveAttribute('data-simple', 'on');
  await page.getByLabel('Havola').fill('http://paymee.uz/login');
  await page.getByRole('button', { name: 'Tekshirish', exact: true }).click();
  const card = page.locator('[data-simple="stop"]');
  await expect(card).toContainText('To‘xtang — pul yubormang');
  await expect(card.getByRole('button', { name: 'Ovoz bilan o‘qish' })).toBeVisible();
  await expect(page.getByText('Batafsil')).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(shots, 'simple-mode.png'), fullPage: true });
});

test('[PARTNERS] B2B page: live widget uses the local API; request needs consent', async ({ page }) => {
  await page.addInitScript(init, {});
  await page.goto('/#/partners');
  await page.locator('[data-partner="try"]').click();
  await expect(page.locator('[data-partner="widget"]')).toContainText('Yuqori xavf');
  await expect(page.locator('[data-partner="api"]')).toContainText('POST /api/scan');
  await page.getByLabel('Tashkilot').fill('Demo Marketplace');
  await page.getByLabel('Ism').fill('Ali');
  await page.getByLabel('E-mail yoki telefon').fill('ali@market.example');
  await page.locator('[data-partner="send"]').click();
  await expect(page.locator('[role="alert"]', { hasText: 'Ariza bo‘yicha bog‘lanish uchun' })).toBeVisible();
  await page.locator('#pr-ok').check();
  await page.locator('[data-partner="send"]').click();
  await expect(page.locator('[data-partner="sent"]')).toBeVisible();
});

test('[OBJ] owner objection form sends into the moderation queue', async ({ page }) => {
  await page.addInitScript(init, {});
  await page.goto('/#/report');
  await page.locator('[data-objection="form"] summary').click();
  await page.locator('#ob-kind').selectOption('domain');
  await page.locator('#ob-val').fill(`my-shop-${Date.now().toString(36)}.uz`);
  await page.locator('#ob-text').fill('Bu mening rasmiy do‘konim, buyurtmalar o‘z vaqtida topshirilgan');
  await page.locator('#ob-ok').check();
  await page.locator('[data-objection="send"]').click();
  await expect(page.locator('[data-objection="sent"]')).toContainText('E’tiroz qabul qilindi');
});
