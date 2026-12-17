// @ts-check
/**
 * Cost sheet (M15, T41) from 02-SINOV.md “Hisob varag‘i” (estimate dated 16.12.2026).
 * Labour once: (40+20+20) h × 60 000 = 4 800 000 so‘m. Monthly base 900 000 + 1 500 × N.
 * Partner fee = turnover × rate + N × fixed + dispute/refund fees; without a dated
 * tariff source the fee is “kotirovka kutilmoqda” — NEVER counted as 0.
 * This is not a revenue forecast.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const COST_INPUTS = Object.freeze({
  asOf: '2026-12-16',
  labourHours: { developer: 40, designer: 20, pmAndTesting: 20 },
  hourlyRate: 60_000,
  monthlyBase: 900_000,
  perDeal: 1_500,
  volumes: [100, 1_000, 10_000],
  partnerTariff: null, // { rate, fixed, disputeFee, refundFee, source, date } once quoted
});

/**
 * @param {number} n deals per month
 * @param {{rate:number, fixed:number, disputeFee?:number, refundFee?:number, source:string, date:string}|null} tariff
 * @param {{avgDealMinor?:number, disputes?:number, refunds?:number, feePayer?:'buyer'|'seller'}} [o]
 */
export function monthly(n, tariff = COST_INPUTS.partnerTariff, o = {}) {
  if (!Number.isInteger(n) || n < 0) throw new Error('N butun manfiy bo‘lmagan son bo‘lishi kerak');
  const base = COST_INPUTS.monthlyBase + COST_INPUTS.perDeal * n;
  let partner = /** @type {number|'kotirovka kutilmoqda'} */ ('kotirovka kutilmoqda');
  if (tariff && tariff.source && tariff.date) {
    const turnover = (o.avgDealMinor ?? 0) / 100 * n;
    partner = Math.round(turnover * tariff.rate + n * tariff.fixed + (o.disputes ?? 0) * (tariff.disputeFee ?? 0) + (o.refunds ?? 0) * (tariff.refundFee ?? 0));
  }
  return { n, base, partner, total: typeof partner === 'number' ? base + partner : 'kotirovka kutilmoqda', feePayer: o.feePayer ?? 'buyer', recheckInfraAt10k: n >= 10_000 };
}

export function labour() {
  const h = COST_INPUTS.labourHours;
  return (h.developer + h.designer + h.pmAndTesting) * COST_INPUTS.hourlyRate;
}

/** Refund to buyer = everything the buyer paid (refund/1-full policy). */
export function refundAmount(amount, fee, feePayer) { return feePayer === 'buyer' ? amount + fee : amount; }

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const rows = COST_INPUTS.volumes.map((n) => monthly(n));
  const csv = [
    'qator,qiymat_som,izoh',
    `mehnat_bir_martalik,${labour()},(40+20+20) soat × 60 000 — shartli stavka`,
    ...rows.map((r) => `oylik_baza_N=${r.n},${r.base},900 000 + 1 500 × N${r.recheckInfraAt10k ? ' — 10 000 hajmda infratuzilmani qayta tekshiring' : ''}`),
    ...rows.map((r) => `hamkor_haqi_N=${r.n},${r.partner},tarif sanasi va manbasi yo‘q`),
    `sana,${COST_INPUTS.asOf},bu daromad prognozi emas; yordam xarajati ikki marta sanalmagan`,
  ].join('\n');
  fs.writeFileSync(path.join(root, 'docs', 'costs.csv'), csv + '\n');
  console.log(csv);
}
