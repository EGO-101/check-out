// MVP-037 E2E: dispute operator panel. Admin 1 proposes, cannot approve their own proposal; the buyer
// objects (appeal) in the PWA; admin 1 proposes again; admin 2 approves → refund through the sandbox.
import { test, expect, request as pwRequest } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const shots = path.resolve('CHECK-OUT-Progress/evidence/MVP-037');
fs.mkdirSync(shots, { recursive: true });

test('[MVP-037][P32][P33][SCR-14] operator queue: propose → appeal → second admin approves; self-approval refused', async ({ browser, baseURL }) => {
  test.skip(!process.env.E2E_ADMIN2_LOGIN, 'admins are seeded by tools/e2e.mjs');
  const origin = new URL(String(baseURL)).origin;
  const id = Date.now().toString(36);
  const ctxFor = async () => browser.newContext({ baseURL, locale: 'uz-UZ', viewport: { width: 1440, height: 1000 } });

  // two accounts and a held deal in dispute, set up through each account's own API session
  const api = async (login, password, register) => {
    const r = await pwRequest.newContext({ baseURL: origin, extraHTTPHeaders: { origin } });
    const s = await (await r.post(register ? '/api/auth/register' : '/api/auth/login', { data: { login, password } })).json();
    return { r, post: async (url, data) => (await r.post(url, { data, headers: { 'x-csrf-token': s.csrfToken } })).json(), get: async (url) => (await r.get(url)).json() };
  };
  const seller = await api(`os_${id}`, 'parol12345', true);
  const buyerApi = await api(`ob_${id}`, 'parol12345', true);
  const cr = await seller.post('/api/pay/v1/deals', { title: 'Planshet', category: 'goods', amountMinor: 400_000_000, deliveryDays: 3, inspectionDays: 2 });
  const dealId = cr.deal.id;
  await buyerApi.post('/api/pay/v1/join', { token: cr.invite.token });
  for (const p of [seller, buyerApi]) { const d = (await p.get(`/api/pay/v1/deals/${dealId}`)).deal; await p.post(`/api/pay/v1/deals/${dealId}/accept`, { termsHash: d.termsHash, expectedVersion: d.version }); }
  const pi = await buyerApi.post(`/api/pay/v1/deals/${dealId}/payment-intent`, {});
  await buyerApi.post(pi.handoff, {});
  await buyerApi.post(`/api/pay/v1/deals/${dealId}/disputes`, { reason: 'Tovar kelmadi, sotuvchi javob bermayapti' });

  // admin 1 in the browser
  const a1 = await ctxFor(); const P1 = await a1.newPage();
  await P1.request.post('/api/auth/login', { data: { login: process.env.E2E_ADMIN_LOGIN, password: process.env.E2E_ADMIN_PASSWORD }, headers: { origin } });
  await P1.goto('/admin.html#paydisputes');
  await expect(P1.getByRole('tab', { name: 'Bitim nizolari' })).toHaveAttribute('aria-selected', 'true');
  const row1 = P1.locator('tr', { hasText: dealId });
  await expect(row1).toBeVisible();
  await row1.getByLabel('Sabab kodi').selectOption('not_delivered');
  await row1.locator('[data-act="propose-refund"]').click();
  await expect(P1.locator('tr', { hasText: dealId })).toContainText('Taklif: xaridorga qaytarish');
  await P1.locator('tr', { hasText: dealId }).locator('[data-act="approve"]').click();
  await expect(P1.getByText('Bu qarorni boshqa administrator tasdiqlashi yoki rad etishi kerak.')).toBeVisible();

  // the buyer objects in the PWA before any money moves
  const bctx = await ctxFor(); const B = await bctx.newPage();
  await B.request.post('/api/auth/login', { data: { login: `ob_${id}`, password: 'parol12345' }, headers: { origin } });
  await B.goto(`/#/pay/${dealId}`);
  await expect(B.locator('[data-pay-status]')).toHaveAttribute('data-pay-status', 'DISPUTED');
  await expect(B.getByText('Operator taklifi: pulni xaridorga qaytarish')).toBeVisible();
  await B.getByText('Taklifga e’tiroz bildirish').click();
  await B.getByLabel('Nega qayta ko‘rish kerak?').fill('Kuryer xizmatidan rad javobi bor, qo‘shib qo‘ydim');
  await B.locator('[data-pay="appeal"]').click();
  await expect(B.getByText('Nizo operatorda ko‘rib chiqilmoqda. Pul chiqarilmaydi.')).toBeVisible();

  // admin 1 sees it open again (with the appeal text) and proposes again; admin 2 approves
  await P1.reload();
  const row2 = P1.locator('tr', { hasText: dealId });
  await expect(row2).toContainText('Apellyatsiya:');
  await row2.locator('[data-act="propose-refund"]').click();
  await expect(P1.locator('tr', { hasText: dealId })).toContainText('Taklif: xaridorga qaytarish');
  await P1.waitForTimeout(300);
  await P1.screenshot({ path: path.join(shots, 'operator-proposal.png'), fullPage: true });

  const a2 = await ctxFor(); const P2 = await a2.newPage();
  await P2.request.post('/api/auth/login', { data: { login: process.env.E2E_ADMIN2_LOGIN, password: process.env.E2E_ADMIN2_PASSWORD }, headers: { origin } });
  await P2.goto('/admin.html#paydisputes');
  await P2.locator('tr', { hasText: dealId }).locator('[data-act="approve"]').click();
  await expect(P2.locator('tr', { hasText: dealId })).toHaveCount(0);

  await B.reload();
  await expect(B.locator('[data-pay-status]')).toHaveAttribute('data-pay-status', 'REFUNDED');
  await expect(B.getByText('Pul xaridorning asl manbasiga qaytarildi (sandbox).')).toBeVisible();
  for (const c of [a1, a2, bctx]) await c.close();
  for (const p of [seller, buyerApi]) await p.r.dispose();
});
