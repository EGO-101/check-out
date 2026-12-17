// Costs (M15) — T41.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { monthly, labour, refundAmount } from '../../tools/costs.mjs';

test('[M15.01][T41] labour and three volumes reproduce the sheet', () => {
  assert.equal(labour(), 4_800_000);
  assert.equal(monthly(100).base, 1_050_000);
  assert.equal(monthly(1_000).base, 2_400_000);
  assert.equal(monthly(10_000).base, 15_900_000);
  assert.equal(monthly(10_000).recheckInfraAt10k, true);
});

test('[M15.02][T41] unknown partner tariff is never 0', () => {
  const r = monthly(1_000);
  assert.equal(r.partner, 'kotirovka kutilmoqda');
  assert.equal(r.total, 'kotirovka kutilmoqda');
  assert.equal(monthly(100, { rate: 0.01, fixed: 0, source: '', date: '' }).partner, 'kotirovka kutilmoqda', 'tariff without source/date is not used');
});

test('[M15.03][T41] fee payer and refund amount', () => {
  assert.equal(refundAmount(450_000, 10_000, 'buyer'), 460_000);
  assert.equal(refundAmount(450_000, 10_000, 'seller'), 450_000);
  const q = monthly(100, { rate: 0.01, fixed: 500, refundFee: 1000, source: 'test-fixture', date: '2026-12-16' }, { avgDealMinor: 45_000_000, refunds: 2, feePayer: 'seller' });
  assert.equal(q.partner, Math.round(450_000 * 100 * 0.01 + 100 * 500 + 2 * 1000));
  assert.equal(q.feePayer, 'seller');
});
