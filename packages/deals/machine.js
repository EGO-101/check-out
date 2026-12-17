// @ts-check
/**
 * Pure deal decision rules (no I/O). The server feeds a fresh observation,
 * the simulated clock and stored facts; the function answers what may happen.
 * Unknown pairs are denied by default.
 */

export const FINAL = Object.freeze(['released', 'refunded', 'cancelled']);
export const STATES = Object.freeze([
  'offered', 'hold_pending', 'held', 'verifying', 'ownership_seen', 'refund_candidate',
  'release_pending', 'refund_pending', 'reconciling', 'review', 'disputed',
  'released', 'refunded', 'cancelled',
]);

/** Allowed transitions (from → to[]). Anything else is rejected. */
export const TRANSITIONS = Object.freeze({
  offered: ['hold_pending', 'cancelled', 'disputed'],
  hold_pending: ['held', 'review', 'cancelled', 'disputed'],
  held: ['verifying', 'review', 'disputed'],
  verifying: ['ownership_seen', 'refund_candidate', 'review', 'disputed'],
  ownership_seen: ['release_pending', 'review', 'disputed'],
  refund_candidate: ['refund_pending', 'review', 'disputed'],
  release_pending: ['released', 'reconciling', 'review', 'disputed'],
  refund_pending: ['refunded', 'reconciling', 'review', 'disputed'],
  reconciling: ['released', 'refunded', 'review'],
  review: ['verifying', 'cancelled'],
  disputed: ['verifying', 'cancelled'],
  released: [], refunded: [], cancelled: [],
});

/** @param {string} from @param {string} to */
export function canTransition(from, to) {
  return (TRANSITIONS[/** @type {keyof typeof TRANSITIONS} */ (from)] || []).includes(to);
}

/**
 * @typedef {{creatorId:string|null, adminIds:string[], botAdmin:boolean, channelId:string, chatType:string, error?:string|null, observedAt:number}} Obs
 * @typedef {{sellerId:string,buyerId:string,channelId:string,transferBy:number,disputeUntil:number,state:string}} DealFacts
 * @typedef {{expiresAt:number,status:string}|null} HoldFacts
 * @typedef {{next:string|null, reason:string, wait?:boolean}} Decision
 */

/**
 * Evaluate one re-check. Returns next state or null (= wait) with a reason code.
 * @param {DealFacts} d
 * @param {Obs} o fresh observation (never a cached chat_member event)
 * @param {number} now simulated server time
 * @param {{hold:HoldFacts, openDispute:boolean, history:Obs[]}} ctx history = observations since held (oldest first, includes o)
 * @returns {Decision}
 */
export function evaluate(d, o, now, ctx) {
  if (ctx.openDispute) return { next: null, reason: 'dispute_open', wait: true };
  const s = d.state;
  if (!['verifying', 'ownership_seen', 'refund_candidate'].includes(s)) return { next: null, reason: 'not_checkable', wait: true };
  if (o.error === 'timeout') return { next: 'review', reason: 'telegram_timeout' };
  if (o.error) return { next: 'review', reason: 'telegram_error' };
  if (o.channelId !== d.channelId) return { next: 'review', reason: 'channel_id_mismatch' };
  if (!o.botAdmin) return { next: 'review', reason: 'bot_not_admin' };
  const holdActive = !!ctx.hold && ctx.hold.status === 'active' && now < ctx.hold.expiresAt;

  const buyerOwns = o.creatorId === d.buyerId;
  const sellerOwns = o.creatorId === d.sellerId;
  const thirdOwns = !buyerOwns && !sellerOwns;

  if (s === 'verifying') {
    if (thirdOwns) return { next: 'review', reason: 'third_party_creator' };
    if (buyerOwns) return { next: 'ownership_seen', reason: 'buyer_is_creator' };
    // seller still creator
    if (now <= d.transferBy) {
      const buyerAdmin = o.adminIds.includes(d.buyerId);
      return { next: null, reason: buyerAdmin ? 'buyer_admin_not_owner' : 'waiting_transfer', wait: true };
    }
    // transfer window over, seller still creator → refund only with continuous evidence
    if (continuousNoTransfer(d, ctx.history)) return { next: 'refund_candidate', reason: 'no_transfer_by_deadline' };
    return { next: 'review', reason: 'history_gap' };
  }
  if (s === 'ownership_seen') {
    if (!buyerOwns) return { next: 'review', reason: 'ownership_changed' };
    if (now < d.disputeUntil) return { next: null, reason: 'dispute_window_open', wait: true };
    if (!holdActive) return { next: 'review', reason: 'hold_not_active' };
    return { next: 'release_pending', reason: 'buyer_creator_confirmed' };
  }
  // refund_candidate
  if (buyerOwns) return { next: 'review', reason: 'late_transfer_conflict' };
  if (thirdOwns) return { next: 'review', reason: 'third_party_creator' };
  if (now < d.disputeUntil) return { next: null, reason: 'dispute_window_open', wait: true };
  if (!holdActive) return { next: 'review', reason: 'hold_not_active' };
  if (!continuousNoTransfer(d, ctx.history)) return { next: 'review', reason: 'history_gap' };
  return { next: 'refund_pending', reason: 'refund_confirmed' };
}

/**
 * Synthetic "no transfer" evidence: ≥2 readings, none failed, seller creator in
 * every one, buyer never creator. Any gap → not continuous.
 * @param {DealFacts} d @param {Obs[]} history
 */
export function continuousNoTransfer(d, history) {
  if (history.length < 2) return false;
  return history.every((h) => !h.error && h.botAdmin && h.channelId === d.channelId && h.creatorId === d.sellerId);
}

/**
 * Check a payment-hold confirmation against the deal (M09.01, T24).
 * @param {{dealId:string, amountMinor:number, currency:string, holdUntil:number, disputeUntil:number, holdKey:string}} d
 * @param {{dealId:string, operationRef:string, amountMinor:number, currency:string, status:string, expiresAt:number, signatureValid:boolean}} ev
 */
export function checkHold(d, ev) {
  if (!ev.signatureValid) return 'bad_signature';
  if (ev.dealId !== d.dealId) return 'deal_mismatch';
  if (ev.operationRef !== d.holdKey) return 'reference_mismatch';
  if (ev.status !== 'held') return 'not_held';
  if (ev.amountMinor !== d.amountMinor) return 'amount_mismatch';
  if (ev.currency !== d.currency) return 'currency_mismatch';
  if (!(ev.expiresAt >= d.holdUntil && ev.expiresAt > d.disputeUntil)) return 'hold_too_short';
  return 'ok';
}
