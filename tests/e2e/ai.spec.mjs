// AI consent flow on installed Google Chrome with the mock provider (AI DEMO). Synthetic data only.
import { test as base, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const shots = path.resolve('CHECK-OUT-Progress/evidence/AI');
fs.mkdirSync(shots, { recursive: true });

const test = base.extend({
  external: async ({ page, baseURL }, use) => {
    const out = []; const errors = []; const aiBodies = [];
    const origin = new URL(baseURL).origin;
    await page.route('**/*', (route) => {
      const u = route.request().url();
      if (u.startsWith(origin) || u.startsWith('data:') || u.startsWith('blob:')) {
        if (u.includes('/api/ai/analyse')) aiBodies.push(route.request().postData() || '');
        return route.continue();
      }
      out.push(u.split('?')[0]);
      return route.abort();
    });
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await use({ out, errors, aiBodies });
    expect(out, 'no request leaves 127.0.0.1').toEqual([]);
  },
});

async function open(page, hash) {
  await page.addInitScript(() => { if (!sessionStorage.getItem('__init')) { localStorage.clear(); localStorage.setItem('checkout.prefs.v2', JSON.stringify({ lang: 'uz', palette: 'cyber', theme: 'dark' })); sessionStorage.setItem('__init', '1'); } });
  await page.goto('/' + hash);
  await expect(page.locator('#boot')).toHaveCount(0, { timeout: 10_000 });
}

const MSG = 'Hozir avans tashlang, 5 daqiqa qoldi\nKartam 8600 9999 0000 1116\nTelefoningizga kelgan SMS kod 482913 ni ayting';

test('[MVP-008][MVP-014][M04] local result first → consent preview (masked) → AI observations + fused level; cancel sends nothing', async ({ page, external }) => {
  await open(page, '#/scan');
  await page.getByLabel('Aqlli kiritish').fill(MSG);
  await page.getByRole('button', { name: 'Tekshirish', exact: true }).click();
  await expect(page.locator('.verdict h2')).toHaveText('Yuqori xavf', { timeout: 15_000 });
  const box = page.locator('.ai-box');
  await expect(box.getByRole('heading', { name: 'AI kontekst tahlili' })).toBeVisible();
  await expect(box.getByText('AI DEMO: mock provayder')).toBeVisible();

  // cancel path: nothing is sent
  await box.getByRole('button', { name: 'AI bilan chuqurroq tahlil' }).click();
  await box.getByRole('button', { name: /Bekor qilish/ }).click();
  expect(external.aiBodies).toEqual([]);

  await box.getByRole('button', { name: 'AI bilan chuqurroq tahlil' }).click();
  const preview = box.locator('.ai-preview');
  await expect(preview).toContainText('[CARD_1]');
  await expect(preview).toContainText('[SECRET_CODE]');
  await expect(preview).not.toContainText('8600');
  await expect(preview).not.toContainText('482913');
  await page.screenshot({ path: path.join(shots, 'ai-consent-preview.png'), fullPage: true });

  await box.getByRole('button', { name: 'Roziman, yuborish' }).click();
  await expect(box.getByText(/Birlashtirilgan daraja: Yuqori xavf/)).toBeVisible({ timeout: 15_000 });
  await expect(box.getByText('Shoshiltirish')).toBeVisible();
  await expect(box.getByText('Kod/parol so‘rash')).toBeVisible();
  await expect(box.getByText('Kodni hech kimga bermang')).toBeVisible();
  await page.screenshot({ path: path.join(shots, 'ai-result.png'), fullPage: true });

  expect(external.aiBodies.length).toBe(1);
  const sent = external.aiBodies[0];
  expect(sent).not.toMatch(/8600|482913|9999/);
  expect(JSON.parse(sent).consent).toBe(true);
  expect(external.errors).toEqual([]);
});
