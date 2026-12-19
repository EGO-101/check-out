// MVP-028 E2E: the admin Monitoring tab shows live HTTP metrics, AI budget, active alerts and history.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const out = path.resolve('CHECK-OUT-Progress/evidence/MVP-028');
fs.mkdirSync(out, { recursive: true });

test('[MVP-028] admin Monitoring: traffic, status codes, p95, AI budget, alerts', async ({ page, baseURL }) => {
  test.skip(!process.env.E2E_ADMIN_LOGIN, 'admin is seeded by tools/e2e.mjs');
  const origin = new URL(String(baseURL)).origin;
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  const anon = await page.request.get('/api/admin/observability');
  expect(anon.status()).toBe(401);
  const r = await page.request.post('/api/auth/login', { data: { login: process.env.E2E_ADMIN_LOGIN, password: process.env.E2E_ADMIN_PASSWORD }, headers: { origin } });
  expect(r.status()).toBe(200);
  for (let i = 0; i < 5; i++) await page.request.get('/api/health');
  await page.goto('/admin.html#monitoring');
  await expect(page.getByRole('tab', { name: 'Monitoring' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('heading', { name: 'Faol ogohlantirishlar' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'AI byudjeti (24 soat)' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'GET /api/health' })).toBeVisible();
  await expect(page.getByText(/So‘rovlar: \d+ \/ \d+/)).toBeVisible();
  const snap = (await (await page.request.get('/api/admin/observability')).json()).observability;
  expect(snap.http.requests).toBeGreaterThanOrEqual(5);
  expect(JSON.stringify(snap)).not.toMatch(/127\.0\.0\.1|password|cookie/i);
  fs.writeFileSync(path.join(out, 'snapshot.json'), JSON.stringify(snap, null, 2));
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(out, 'admin-monitoring.png'), fullPage: true });
  expect(errors).toEqual([]);
});
