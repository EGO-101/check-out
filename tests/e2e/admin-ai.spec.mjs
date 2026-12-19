// SCR-14 / MVP-023 E2E: the admin AI page shows status and metrics, the kill switch stops AI, rollback restores it.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const shots = path.resolve('CHECK-OUT-Progress/evidence/SCR-14');
fs.mkdirSync(shots, { recursive: true });

test('[SCR-14][MVP-023] admin AI page: status, limits, kill switch and rollback', async ({ page, baseURL }) => {
  test.skip(!process.env.E2E_ADMIN_LOGIN, 'admin is seeded by tools/e2e.mjs');
  const origin = new URL(String(baseURL)).origin;
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  const r = await page.request.post('/api/auth/login', { data: { login: process.env.E2E_ADMIN_LOGIN, password: process.env.E2E_ADMIN_PASSWORD }, headers: { origin } });
  expect(r.status()).toBe(200);
  const csrf = (await r.json()).csrfToken;
  try {
    await page.goto('/admin.html#ai');
    await expect(page.getByRole('tab', { name: 'AI' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText('Ishlayapti')).toBeVisible();
    await expect(page.getByText(/Rejim: demo \(DEMO\) · provider: mock/)).toBeVisible();
    await page.getByLabel('Timeout (ms)').fill('7000');
    await page.getByRole('button', { name: 'Saqlash' }).click();
    await expect(page.getByLabel('Timeout (ms)')).toHaveValue('7000');
    await page.getByRole('switch', { name: 'AI yoqilgan' }).uncheck();
    await expect(page.getByText('Ishlamayapti: disabled')).toBeVisible();
    const st = await (await page.request.get('/api/ai/status')).json();
    expect(st.ai.available).toBe(false);
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(shots, 'admin-ai-killswitch.png'), fullPage: true });
    await page.getByRole('button', { name: 'Oldingi versiyaga qaytarish' }).click();
    await page.getByRole('button', { name: 'Qaytarish', exact: true }).click();
    await expect(page.getByText('Ishlayapti')).toBeVisible();
    await expect(page.getByLabel('Timeout (ms)')).toHaveValue('7000');
    expect(errors).toEqual([]);
  } finally {
    // leave the shared server as other specs expect it
    await page.request.put('/api/admin/ai/config', { data: { enabled: true, timeoutMs: 10000 }, headers: { origin, 'x-csrf-token': csrf } });
  }
});

test('[MVP-012][T41] admin prompt catalog: reviewer approval, activation, rollback to previous version', async ({ page, baseURL }) => {
  test.skip(!process.env.E2E_ADMIN_LOGIN, 'admin is seeded by tools/e2e.mjs');
  const origin = new URL(String(baseURL)).origin;
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  const r = await page.request.post('/api/auth/login', { data: { login: process.env.E2E_ADMIN_LOGIN, password: process.env.E2E_ADMIN_PASSWORD }, headers: { origin } });
  const csrf = (await r.json()).csrfToken;
  const prompts = page.locator('#ai-prompts');
  try {
    await page.goto('/admin.html#ai');
    await expect(page.getByText(/prompt: checkout-ai-prompt 1\.0\.0/)).toBeVisible();
    await expect(prompts.getByRole('button', { name: 'Faollashtirish' })).toHaveCount(0);
    await prompts.getByRole('button', { name: 'Reviewer sifatida tasdiqlash' }).click();
    await page.getByRole('button', { name: 'Tasdiqlash', exact: true }).click();
    await prompts.getByRole('button', { name: 'Faollashtirish' }).click();
    await expect(page.getByText(/prompt: checkout-ai-prompt 1\.1\.0/)).toBeVisible();
    await page.waitForTimeout(300);
    await prompts.screenshot({ path: path.join(shots, 'admin-ai-prompts.png') });
    await page.getByRole('button', { name: 'Oldingi versiyaga qaytarish' }).click();
    await page.getByRole('button', { name: 'Qaytarish', exact: true }).click();
    await expect(page.getByText(/prompt: checkout-ai-prompt 1\.0\.0/)).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    await page.request.put('/api/admin/ai/config', { data: { promptVersion: '1.0.0' }, headers: { origin, 'x-csrf-token': csrf } });
    await page.request.post('/api/admin/ai/prompts/1.1.0/revoke', { data: {}, headers: { origin, 'x-csrf-token': csrf } });
  }
});
