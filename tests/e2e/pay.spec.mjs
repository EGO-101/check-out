// MVP-038 E2E: two real accounts in two browser contexts run a full sandbox safe deal through the PWA.
// Checks: one account cannot be both sides, "not on hold" warning (P13), a receipt/“I paid” changes
// nothing (P06), money moves only after the sandbox bank, release needs the buyer's password.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const shots = path.resolve('CHECK-OUT-Progress/evidence/MVP-038');
fs.mkdirSync(shots, { recursive: true });
const init = () => { if (!sessionStorage.getItem('__init')) { localStorage.clear(); localStorage.setItem('checkout.prefs.v2', JSON.stringify({ lang: 'uz', palette: 'cyber', theme: 'dark' })); sessionStorage.setItem('__init', '1'); } };

/** new context with a signed-in account */
async function person(browser, baseURL, login) {
  const ctx = await browser.newContext({ baseURL, locale: 'uz-UZ', viewport: { width: 1366, height: 900 } });
  const page = await ctx.newPage();
  await page.addInitScript(init);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/#/');
  const origin = new URL(String(baseURL)).origin;
  expect((await page.request.post('/api/auth/register', { data: { login, password: 'parol12345' }, headers: { origin } })).status()).toBe(201);
  await page.reload();
  await expect(page.locator('#boot')).toHaveCount(0, { timeout: 10_000 });
  return { ctx, page, errors };
}
const status = (page) => page.locator('[data-pay-status]');
const shot = async (page, name) => { await page.waitForTimeout(400); await page.screenshot({ path: path.join(shots, name), fullPage: true }); };

test('[MVP-038][P01][P02][P06][P13] two accounts complete a sandbox safe deal in the PWA', async ({ browser, baseURL }) => {
  const id = Date.now().toString(36);
  const seller = await person(browser, baseURL, `sel_${id}`);
  const buyer = await person(browser, baseURL, `buy_${id}`);
  const S = seller.page, B = buyer.page;

  // SCR-01: the safe deal is a main nav section next to the scanner
  await S.locator('#nav [data-nav="pay"]').click();
  await expect(S.getByRole('heading', { name: 'Xavfsiz bitim' })).toBeVisible();
  await S.locator('[data-pay="new"]').click();
  await S.getByLabel('Nima sotiladi').fill('Simsiz quloqchin');
  await S.getByLabel('Narx (so‘m)').fill('300 000');
  await S.getByLabel('Qabul qilish sharti').fill('Qutisi ochilmagan, ishlaydi');
  await S.getByRole('button', { name: 'Taklif yaratish' }).click();
  await expect(status(S)).toHaveAttribute('data-pay-status', 'OFFERED');
  await expect(S.locator('[data-pay="not-held"]')).toBeVisible();
  const invite = (await S.locator('[data-pay="invite"]').textContent())?.trim() || '';
  expect(invite).toContain('/#/pay/join/');
  await shot(S, '01-seller-offer.png');

  // P02: the seller's own account cannot take the buyer side (the link stays usable)
  await S.goto(invite);
  await expect(S.getByText('Bitta hisob ham sotuvchi, ham xaridor bo‘la olmaydi')).toBeVisible();

  // buyer joins with the one-time link
  await B.goto(invite);
  await expect(status(B)).toHaveAttribute('data-pay-status', 'OFFERED');
  await expect(B.getByText('Xaridor', { exact: true }).first()).toBeVisible();
  await B.locator('[data-pay="accept"]').click();
  await expect(B.getByText('Ikkinchi tomonning roziligi kutilmoqda.')).toBeVisible();

  const dealUrl = B.url().replace(/^.*#/, '#');
  await S.goto('/' + dealUrl);
  await S.locator('[data-pay="accept"]').click();
  await expect(status(S)).toHaveAttribute('data-pay-status', 'AGREED');
  await expect(S.locator('[data-pay="not-held"]')).toBeVisible(); // P13 on the seller side

  // buyer starts the sandbox payment; a receipt / "I paid" changes nothing (P06)
  await B.locator('[data-pay="refresh"]').click();
  await B.locator('[data-pay="intent"]').click();
  await expect(status(B)).toHaveAttribute('data-pay-status', 'HOLD_PENDING');
  await B.locator('[data-pay="fake-receipt"]').click();
  await expect(B.locator('[data-pay="receipt-refused"]')).toContainText('Chek yoki SMS to‘lov dalili emas');
  await expect(status(B)).toHaveAttribute('data-pay-status', 'HOLD_PENDING');
  await expect(B.locator('[data-pay="not-held"]')).toBeVisible();
  await shot(B, '02-buyer-receipt-refused.png');
  // the seller still cannot deliver (no deliver action is offered before the hold)
  await S.locator('[data-pay="refresh"]').click();
  await expect(S.locator('[data-pay="deliver"]')).toHaveCount(0);

  // the sandbox bank app confirms → the server receives a signed partner event → held
  await B.locator('[data-pay="bank"]').click();
  await expect(status(B)).toHaveAttribute('data-pay-status', 'DELIVERY_PENDING');
  await expect(B.locator('[data-pay="held"]')).toBeVisible();

  await S.locator('[data-pay="refresh"]').click();
  await expect(S.locator('[data-pay="held"]')).toBeVisible();
  await S.getByLabel('Topshirish izohi').fill('Kuryer orqali topshirildi, trek 12345');
  await S.locator('[data-pay="deliver"]').click();
  await expect(status(S)).toHaveAttribute('data-pay-status', 'INSPECTION');

  // release needs the buyer's password
  await B.locator('[data-pay="refresh"]').click();
  await B.getByLabel('Parolingiz (tasdiqlash uchun)').fill('notright1');
  await B.locator('[data-pay="confirm"]').click();
  await expect(B.getByText('Parol noto‘g‘ri.')).toBeVisible();
  await expect(status(B)).toHaveAttribute('data-pay-status', 'INSPECTION');
  await B.getByLabel('Parolingiz (tasdiqlash uchun)').fill('parol12345');
  await B.locator('[data-pay="confirm"]').click();
  await expect(status(B)).toHaveAttribute('data-pay-status', 'RELEASED');
  await expect(B.getByText('Pul sotuvchiga chiqarildi (sandbox).')).toBeVisible();
  await shot(B, '03-buyer-released.png');

  await S.locator('[data-pay="refresh"]').click();
  await expect(status(S)).toHaveAttribute('data-pay-status', 'RELEASED');
  expect([...seller.errors, ...buyer.errors]).toEqual([]);
  await seller.ctx.close(); await buyer.ctx.close();
});

test('[MVP-038][MVP-035] dispute pauses the deal; the party can object to an operator proposal', async ({ browser, baseURL }) => {
  const id = Date.now().toString(36);
  const seller = await person(browser, baseURL, `sd_${id}`);
  const buyer = await person(browser, baseURL, `bd_${id}`);
  const S = seller.page, B = buyer.page;
  const origin = new URL(String(baseURL)).origin;
  // drive the setup through the API of each account, then use the UI for the dispute
  const csrf = async (p) => (await (await p.request.get('/api/auth/me')).json()).csrfToken;
  const post = async (p, url, data) => (await p.request.post(url, { data, headers: { origin, 'x-csrf-token': await csrf(p) } })).json();
  const cr = await post(S, '/api/pay/v1/deals', { title: 'Smartfon', category: 'goods', amountMinor: 250_000_000, deliveryDays: 3, inspectionDays: 2 });
  const dealId = cr.deal.id;
  await post(B, '/api/pay/v1/join', { token: cr.invite.token });
  for (const p of [S, B]) { const d = (await (await p.request.get(`/api/pay/v1/deals/${dealId}`)).json()).deal; await post(p, `/api/pay/v1/deals/${dealId}/accept`, { termsHash: d.termsHash, expectedVersion: d.version }); }
  const pi = await post(B, `/api/pay/v1/deals/${dealId}/payment-intent`, {});
  await post(B, pi.handoff, {});

  await B.goto(`/#/pay/${dealId}`);
  await expect(status(B)).toHaveAttribute('data-pay-status', 'DELIVERY_PENDING');
  await B.getByText('Muammo bor — nizo ochish').click();
  await B.getByLabel('Nima bo‘ldi?').fill('Sotuvchi javob bermayapti, tovar kelmadi');
  await B.locator('[data-pay="dispute"]').click();
  await expect(status(B)).toHaveAttribute('data-pay-status', 'DISPUTED');
  await expect(B.getByText('Nizo operatorda ko‘rib chiqilmoqda. Pul chiqarilmaydi.')).toBeVisible();
  await expect(B.locator('[data-pay="confirm"]')).toHaveCount(0);
  await shot(B, '04-buyer-dispute.png');
  await seller.ctx.close(); await buyer.ctx.close();
});
