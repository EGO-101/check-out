// MVP-022 E2E: a rejected report can be appealed once from "My reports"; the moderator side uses versions.
import { test, expect, request as pwRequest } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const shots = path.resolve('CHECK-OUT-Progress/evidence/MVP-022');
fs.mkdirSync(shots, { recursive: true });

test('[MVP-022] reporter appeals a rejected report; duplicate is refused with a clear message', async ({ page, baseURL }) => {
  test.skip(!process.env.E2E_MOD_LOGIN, 'moderator is seeded by tools/e2e.mjs');
  const origin = new URL(String(baseURL)).origin;
  await page.addInitScript(() => { if (!sessionStorage.getItem('__init')) { localStorage.clear(); localStorage.setItem('checkout.prefs.v2', JSON.stringify({ lang: 'uz', palette: 'cyber', theme: 'dark' })); sessionStorage.setItem('__init', '1'); } });
  await page.goto('/#/');
  // reporter: account + report through the page's own cookie jar
  const login = `rep_${Date.now().toString(36)}`;
  const reg = await (await page.request.post('/api/auth/register', { data: { login, password: 'parol12345' }, headers: { origin } })).json();
  const domain = `appeal-e2e-${Date.now().toString(36)}.uz`;
  const sent = await page.request.post('/api/reports', { data: { incident: 'prepayment', targetKind: 'domain', targetKey: domain, description: 'Avans oldi va javob bermay qoldi', consent: true }, headers: { origin, 'x-csrf-token': reg.csrfToken } });
  expect(sent.status()).toBe(201);
  const rid = (await sent.json()).report.id;

  // moderator: separate session, rejects with the version it saw
  const mod = await pwRequest.newContext({ baseURL: origin, extraHTTPHeaders: { origin } });
  const ml = await (await mod.post('/api/auth/login', { data: { login: process.env.E2E_MOD_LOGIN, password: process.env.E2E_MOD_PASSWORD } })).json();
  const queue = (await (await mod.get('/api/admin/reports')).json()).reports;
  const row = queue.find((r) => r.id === rid);
  expect(row.version).toBe(1);
  expect((await mod.post(`/api/admin/reports/${rid}`, { data: { decision: 'rejected', reason: 'dalil yo‘q', expectedVersion: 1 }, headers: { 'x-csrf-token': ml.csrfToken } })).status()).toBe(200);
  expect((await mod.post(`/api/admin/reports/${rid}`, { data: { decision: 'approved', expectedVersion: 1 }, headers: { 'x-csrf-token': ml.csrfToken } })).status()).toBe(409);

  // reporter UI: sees the rejection, appeals once
  await page.goto('/#/report');
  await page.reload(); // the app read /api/auth/me before the API sign-up above
  await expect(page.locator('#boot')).toHaveCount(0, { timeout: 10_000 });
  await expect(page.getByText('Rad etildi')).toBeVisible();
  await page.getByText('Apellyatsiya berish').click();
  await page.getByLabel('Apellyatsiya berish').fill('Chek va yozishma skrinshoti bor, qayta ko‘ring');
  await page.locator('details').getByRole('button', { name: 'Yuborish', exact: true }).click();
  await expect(page.getByText('Apellyatsiya yuborildi')).toBeVisible();
  await expect(page.getByText('Apellyatsiyada')).toBeVisible();
  await expect(page.getByText('Apellyatsiya berish')).toHaveCount(0);
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(shots, 'appeal-sent.png'), fullPage: true });

  // duplicate through the form
  await page.getByLabel('Nima haqida').selectOption('domain');
  await page.getByLabel('Qiymat (havola, telefon, @nom yoki karta)').fill(domain);
  await page.getByLabel('Qisqa izoh').fill('Yana bir bor shikoyat qilaman');
  await page.locator('#r-ok').check();
  await page.getByRole('button', { name: 'Shikoyat yuborish' }).click();
  await expect(page.getByText('Bu obyekt bo‘yicha shikoyatingiz allaqachon bor')).toBeVisible();
  await mod.dispose();
});
