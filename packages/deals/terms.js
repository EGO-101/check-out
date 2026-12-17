// @ts-check
import { createHash } from 'node:crypto';

export const SCHEMA_VERSION = 'deal-terms/1';
export const REFUND_POLICY_VERSION = 'refund/1-full';
/** Currency allowlist for the demo; scale = minor units per major unit. */
export const CURRENCIES = Object.freeze({ UZS: { scale: 100, maxMinor: 100_000_000_000 } });

/**
 * Canonical terms object → stable SHA-256. DisplayName and UI language are NOT part of it.
 * @param {{channelId:string,sellerId:string,buyerId:string,amountMinor:number,currency:string,feeMinor:number,feePayer:string,transferBy:number,disputeUntil:number,holdUntil:number}} t
 */
export function termsHash(t) {
  const canonical = {
    amountMinor: t.amountMinor,
    buyerId: t.buyerId,
    channelId: t.channelId,
    currency: t.currency,
    disputeUntil: new Date(t.disputeUntil).toISOString(),
    feeMinor: t.feeMinor,
    feePayer: t.feePayer,
    minHoldUntil: new Date(t.holdUntil).toISOString(),
    refundPolicyVersion: REFUND_POLICY_VERSION,
    schemaVersion: SCHEMA_VERSION,
    sellerId: t.sellerId,
    transferBy: new Date(t.transferBy).toISOString(),
  };
  const keys = Object.keys(canonical).sort();
  const json = JSON.stringify(canonical, keys);
  return createHash('sha256').update(json).digest('hex');
}

/**
 * Validate offer input. Returns list of error codes (empty = ok).
 * @param {{amountMinor:unknown,currency:unknown,feeMinor:unknown,feePayer:unknown,sellerId:string,buyerId:string,transferBy:number,disputeUntil:number,holdUntil:number}} o
 */
export function validateOffer(o) {
  const errors = [];
  const cur = typeof o.currency === 'string' ? CURRENCIES[/** @type {'UZS'} */ (o.currency)] : undefined;
  if (!cur) errors.push('currency_not_allowed');
  if (!Number.isSafeInteger(o.amountMinor) || /** @type {number} */ (o.amountMinor) <= 0) errors.push('amount_invalid');
  else if (cur && /** @type {number} */ (o.amountMinor) > cur.maxMinor) errors.push('amount_too_large');
  if (!Number.isSafeInteger(o.feeMinor) || /** @type {number} */ (o.feeMinor) < 0) errors.push('fee_invalid');
  else if (Number.isSafeInteger(o.amountMinor) && /** @type {number} */ (o.feeMinor) >= /** @type {number} */ (o.amountMinor)) errors.push('fee_invalid');
  if (o.feePayer !== 'buyer' && o.feePayer !== 'seller') errors.push('fee_payer_invalid');
  if (!o.sellerId || !o.buyerId || o.sellerId === o.buyerId) errors.push('parties_not_distinct');
  if (!(o.transferBy < o.disputeUntil && o.disputeUntil < o.holdUntil)) errors.push('windows_invalid');
  return errors;
}

/**
 * Totals seen identically by both parties (M08.03). Integer minor units only.
 * @param {{amountMinor:number, feeMinor:number, feePayer:'buyer'|'seller'}} d
 */
export function totals(d) {
  const buyerPays = d.amountMinor + (d.feePayer === 'buyer' ? d.feeMinor : 0);
  const sellerNet = d.amountMinor - (d.feePayer === 'seller' ? d.feeMinor : 0);
  // refund/1-full: buyer gets back everything they paid in this demo policy.
  const refundToBuyer = buyerPays;
  return { buyerPays, sellerNet, fee: d.feeMinor, refundToBuyer };
}

/** Parse "450 000" / "450000" so‘m → minor units. Rejects decimals beyond scale, signs, garbage. */
export function parseSomToMinor(input) {
  if (typeof input !== 'string' && typeof input !== 'number') return null;
  const s = String(input).replace(/[\s ]/g, '');
  if (!/^\d{1,13}$/.test(s)) return null;
  const v = Number(s) * 100;
  return Number.isSafeInteger(v) ? v : null;
}

/** Format minor UZS for display (tabular, no floats). */
export function formatMinor(minor, currency = 'UZS') {
  const scale = CURRENCIES[/** @type {'UZS'} */ (currency)]?.scale ?? 100;
  const major = Math.trunc(minor / scale);
  const rest = minor % scale;
  const grouped = String(major).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${grouped}${rest ? ',' + String(rest).padStart(2, '0') : ''} so‘m`;
}
