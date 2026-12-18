// @ts-check
/**
 * CHECK-OUT Pay v1 (M15, MVP-033…037) — two-account conditional payment over a provider port.
 *
 * Invariants (TECHNICAL-SPEC II §10.3):
 * - amountMinor is an integer in UZS; terms are frozen into termsHash; any change clears both consents.
 * - buyer and seller are two different signed-in accounts; the invite is one-time and expires.
 * - money state changes ONLY from the provider: a signed, deduplicated webhook or a status lookup.
 *   No client call (or screenshot / OCR / AI output) can make a deal HELD or RELEASED.
 * - every transition is a conditional UPDATE on (id, version) — parallel requests yield one winner.
 * - one money operation per (deal, kind) and at most one final operation per deal (DB unique index);
 *   the operation row is written before the provider is called, so a lost response or a restart is
 *   recovered by reconcile() with the same idempotency key.
 * - a terminal deal never regresses; late or stale events are recorded and ignored.
 * - sandbox only: the service exists in the demo data mode with the simulator; real money stays closed.
 */
import { createHash, randomBytes } from 'node:crypto';
import { AppError } from '../../engine.js';
import { maskPan } from '../privacy.js';

const DAY = 86400_000;
export const PAY_CATEGORIES = ['goods', 'digital', 'service'];
export const TERMINAL = ['RELEASED', 'REFUNDED', 'HOLD_CANCELLED', 'CANCELLED'];
const OFFER_TTL = DAY;
const HOLD_BUFFER = 2 * DAY;
/** provider final status → deal status / outcome */
const FINAL = { released: ['RELEASED', 'released'], refunded: ['REFUNDED', 'refunded'], cancelled: ['HOLD_CANCELLED', 'hold_cancelled'] };
const OP_FOR = { release: 'release', refund: 'refund', cancel: 'cancelHold' };

const sha = (/** @type {string} */ s) => createHash('sha256').update(s).digest('hex');
const clean = (/** @type {any} */ s, /** @type {number} */ max) => maskPan(String(s ?? '').replace(/[\u0000-\u001f]/g, ' ').trim()).slice(0, max);

export class PayService {
  /**
   * @param {import('node:sqlite').DatabaseSync} db
   * @param {{provider: import('./sim-provider.js').SimPayProvider, now?:()=>number, mode?:'demo'|'production'}} opt
   */
  constructor(db, opt) { this.db = db; this.provider = opt.provider; this.now = opt.now ?? Date.now; this.mode = opt.mode ?? 'demo'; }

  #guard() { if (this.mode !== 'demo') throw new AppError(403, 'pay_sandbox_only', 'CHECK-OUT Pay hozircha faqat sandbox (demo) rejimida. Real pul rejimi yopiq.'); }

  /** @param {string} id */
  #get(id) {
    const d = /** @type {any} */ (this.db.prepare('SELECT * FROM pay_deals WHERE id = ?').get(id));
    if (!d) throw new AppError(404, 'deal_not_found', 'deal');
    return d;
  }
  /** @param {any} d @param {string} userId */
  #role(d, userId) { return d.sellerId === userId ? 'seller' : d.buyerId === userId ? 'buyer' : null; }
  /** @param {string} userId @param {string} id */
  #mine(userId, id) {
    const d = this.#get(id);
    const role = this.#role(d, userId);
    if (!role) throw new AppError(404, 'deal_not_found', 'deal'); // never reveal other people's deals
    return { d, role };
  }

  /** @param {any} d */
  static termsHash(d) {
    return sha(JSON.stringify({ id: d.id, sellerId: d.sellerId, buyerId: d.buyerId ?? null, title: d.title, category: d.category, criteria: d.criteria, amountMinor: Number(d.amountMinor), currency: d.currency, feeMinor: Number(d.feeMinor), feePayer: d.feePayer, deliveryDays: Number(d.deliveryDays), inspectionDays: Number(d.inspectionDays), termsVersion: Number(d.termsVersion) }));
  }

  /**
   * Atomic transition with optimistic version. @param {any} d @param {string} to @param {string|null} actor
   * @param {string} action @param {Record<string, any>} [set] extra columns @param {string} [detail]
   */
  #move(d, to, actor, action, set = {}, detail = '') {
    const cols = Object.keys(set);
    const now = this.now();
    const res = this.db.prepare(`UPDATE pay_deals SET status = ?, version = version + 1, updatedAt = ?${cols.map((c) => `, ${c} = ?`).join('')} WHERE id = ? AND version = ?`)
      .run(to, now, ...cols.map((c) => set[c]), d.id, d.version);
    if (Number(res.changes) !== 1) throw new AppError(409, 'deal_conflict', 'Bitim boshqa amal bilan o‘zgardi. Yangilang.');
    this.db.prepare('INSERT INTO pay_events (dealId, actorId, action, fromStatus, toStatus, detail, version, at) VALUES (?,?,?,?,?,?,?,?)').run(d.id, actor, action, d.status, to, detail.slice(0, 200), Number(d.version) + 1, now);
    return this.#get(d.id);
  }
  /** @param {string} dealId @param {string|null} actor @param {string} action @param {string} detail */
  #note(dealId, actor, action, detail) {
    const d = /** @type {any} */ (this.db.prepare('SELECT status, version FROM pay_deals WHERE id = ?').get(dealId));
    this.db.prepare('INSERT INTO pay_events (dealId, actorId, action, fromStatus, toStatus, detail, version, at) VALUES (?,?,?,?,?,?,?,?)').run(dealId, actor, action, d?.status ?? '', d?.status ?? '', detail.slice(0, 200), Number(d?.version ?? 0), this.now());
  }

  // ---- MVP-033: terms, one-time invite, two identities, consent on termsHash
  /** @param {string} sellerId @param {any} b */
  create(sellerId, b) {
    this.#guard();
    const title = clean(b?.title, 80);
    const category = String(b?.category ?? '');
    const amountMinor = Number(b?.amountMinor);
    const deliveryDays = Number(b?.deliveryDays ?? 3);
    const inspectionDays = Number(b?.inspectionDays ?? 2);
    if (title.length < 3) throw new AppError(422, 'title_short', 'title');
    if (!PAY_CATEGORIES.includes(category)) throw new AppError(422, 'category_invalid', 'category');
    if (!Number.isSafeInteger(amountMinor) || amountMinor < 100_000 || amountMinor > 10_000_000_000) throw new AppError(422, 'amount_invalid', 'amountMinor (tiyin, butun son)');
    if (b?.currency !== undefined && b.currency !== 'UZS') throw new AppError(422, 'currency_invalid', 'currency');
    if (!Number.isInteger(deliveryDays) || deliveryDays < 1 || deliveryDays > 30) throw new AppError(422, 'delivery_days_invalid', 'deliveryDays');
    if (!Number.isInteger(inspectionDays) || inspectionDays < 1 || inspectionDays > 14) throw new AppError(422, 'inspection_days_invalid', 'inspectionDays');
    const now = this.now();
    const d = { id: `P-${randomBytes(6).toString('hex')}`, sellerId, buyerId: null, title, category, criteria: clean(b?.criteria, 300), amountMinor, currency: 'UZS', feeMinor: 0, feePayer: 'buyer', deliveryDays, inspectionDays, termsVersion: 1 };
    this.db.prepare(`INSERT INTO pay_deals (id, sellerId, status, title, category, criteria, amountMinor, currency, feeMinor, feePayer, deliveryDays, inspectionDays, offerExpiresAt, termsVersion, termsHash, createdAt, updatedAt)
      VALUES (?,?,'OFFERED',?,?,?,?,'UZS',0,'buyer',?,?,?,1,?,?,?)`).run(d.id, sellerId, title, category, d.criteria, amountMinor, deliveryDays, inspectionDays, now + OFFER_TTL, PayService.termsHash(d), now, now);
    this.#note(d.id, sellerId, 'create', '');
    return { deal: this.view(sellerId, d.id), invite: this.#newInvite(d.id) };
  }

  /** @param {string} dealId */
  #newInvite(dealId) {
    const token = randomBytes(24).toString('base64url');
    const expiresAt = this.now() + OFFER_TTL;
    this.db.prepare('DELETE FROM pay_invites WHERE dealId = ? AND usedAt IS NULL').run(dealId); // old links stop working
    this.db.prepare('INSERT INTO pay_invites (tokenHash, dealId, expiresAt) VALUES (?,?,?)').run(sha(token), dealId, expiresAt);
    return { token, url: `/#/pay/join/${token}`, expiresAt: new Date(expiresAt).toISOString() };
  }
  /** @param {string} userId @param {string} id */
  invite(userId, id) {
    this.#guard();
    const { d, role } = this.#mine(userId, id);
    if (role !== 'seller') throw new AppError(403, 'seller_only', 'seller');
    if (d.status !== 'OFFERED' || d.buyerId) throw new AppError(409, 'invite_closed', d.status);
    return this.#newInvite(d.id);
  }

  /** The buyer claims the offer with the one-time token. @param {string} userId @param {any} b */
  join(userId, b) {
    this.#guard();
    const inv = /** @type {any} */ (this.db.prepare('SELECT * FROM pay_invites WHERE tokenHash = ?').get(sha(String(b?.token ?? ''))));
    if (!inv || inv.usedAt) throw new AppError(410, 'invite_invalid', 'Taklif havolasi ishlatilgan yoki noto‘g‘ri.');
    if (Number(inv.expiresAt) < this.now()) throw new AppError(410, 'invite_expired', 'Taklif muddati tugagan.');
    const d = this.#get(inv.dealId);
    if (d.sellerId === userId) { this.#note(d.id, userId, 'join.same_identity', ''); throw new AppError(409, 'same_identity', 'Bir hisob ham sotuvchi, ham xaridor bo‘la olmaydi.'); }
    if (d.status !== 'OFFERED' || d.buyerId) throw new AppError(409, 'invite_closed', d.status);
    const used = this.db.prepare('UPDATE pay_invites SET usedAt = ?, usedBy = ? WHERE tokenHash = ? AND usedAt IS NULL').run(this.now(), userId, inv.tokenHash);
    if (Number(used.changes) !== 1) throw new AppError(410, 'invite_invalid', 'Taklif havolasi ishlatilgan.');
    const next = { ...d, buyerId: userId };
    this.#move(d, 'OFFERED', userId, 'join', { buyerId: userId, termsHash: PayService.termsHash(next), sellerConsent: '', buyerConsent: '' });
    return this.view(userId, d.id);
  }

  /** @param {string} userId @param {string} id @param {any} b {termsHash, expectedVersion} */
  accept(userId, id, b) {
    this.#guard();
    const { d, role } = this.#mine(userId, id);
    if (!d.buyerId) throw new AppError(409, 'buyer_missing', 'Avval xaridor taklifga qo‘shilsin.');
    if (d.status !== 'OFFERED') throw new AppError(409, 'not_offered', d.status);
    if (Number(d.offerExpiresAt) < this.now()) throw new AppError(410, 'offer_expired', 'Taklif muddati tugagan. Yangi taklif kerak.');
    if (b?.termsHash !== d.termsHash || Number(b?.expectedVersion) !== Number(d.version)) throw new AppError(409, 'terms_changed', 'Shartlar o‘zgargan. Yangi shartlarni ko‘rib, qayta rozilik bering.');
    const set = role === 'seller' ? { sellerConsent: d.termsHash } : { buyerConsent: d.termsHash };
    const both = (role === 'seller' ? d.buyerConsent : d.sellerConsent) === d.termsHash;
    this.#move(d, both ? 'AGREED' : 'OFFERED', userId, `accept.${role}`, set);
    return this.view(userId, id);
  }

  /** Seller changes terms before money is held: new termsVersion/hash, both consents cleared. @param {string} userId @param {string} id @param {any} b */
  revise(userId, id, b) {
    this.#guard();
    const { d, role } = this.#mine(userId, id);
    if (role !== 'seller') throw new AppError(403, 'seller_only', 'seller');
    if (!['OFFERED', 'AGREED'].includes(d.status)) throw new AppError(409, 'terms_frozen', d.status);
    const next = { ...d, termsVersion: Number(d.termsVersion) + 1 };
    if (b?.amountMinor !== undefined) { const a = Number(b.amountMinor); if (!Number.isSafeInteger(a) || a < 100_000 || a > 10_000_000_000) throw new AppError(422, 'amount_invalid', 'amountMinor'); next.amountMinor = a; }
    if (b?.title !== undefined) { next.title = clean(b.title, 80); if (next.title.length < 3) throw new AppError(422, 'title_short', 'title'); }
    if (b?.criteria !== undefined) next.criteria = clean(b.criteria, 300);
    this.#move(d, 'OFFERED', userId, 'revise', { amountMinor: next.amountMinor, title: next.title, criteria: next.criteria, termsVersion: next.termsVersion, termsHash: PayService.termsHash(next), sellerConsent: '', buyerConsent: '', offerExpiresAt: this.now() + OFFER_TTL });
    return this.view(userId, id);
  }

  // ---- MVP-034/036: payment intent through the outbox, provider events, reconciliation
  /** @param {string} userId @param {string} id */
  paymentIntent(userId, id) {
    this.#guard();
    let { d, role } = this.#mine(userId, id);
    if (role !== 'buyer') throw new AppError(403, 'buyer_only', 'buyer');
    if (d.status === 'HOLD_PENDING' && d.providerRef) return { deal: this.view(userId, id), handoff: `/api/pay/v1/sim/${d.providerRef}/pay` };
    if (d.status !== 'AGREED' || d.sellerConsent !== d.termsHash || d.buyerConsent !== d.termsHash) throw new AppError(409, 'not_agreed', 'Ikki tomon bir xil shartlarga rozilik bermaguncha to‘lov boshlanmaydi.');
    this.db.exec('BEGIN IMMEDIATE');
    try { d = this.#move(d, 'HOLD_PENDING', userId, 'intent'); this.#op(d.id, 'intent'); this.db.exec('COMMIT'); }
    catch (e) { try { this.db.exec('ROLLBACK'); } catch { /* none */ } throw e; }
    this.#runIntent(d);
    d = this.#get(id);
    return { deal: this.view(userId, id), handoff: d.providerRef ? `/api/pay/v1/sim/${d.providerRef}/pay` : null };
  }

  /** Outbox row first, then the provider call. @param {string} dealId @param {string} kind */
  #op(dealId, kind) {
    const now = this.now();
    try {
      this.db.prepare('INSERT INTO pay_ops (dealId, kind, opKey, createdAt, updatedAt) VALUES (?,?,?,?,?)').run(dealId, kind, `${dealId}:${kind}`, now, now);
    } catch (e) {
      const same = this.db.prepare('SELECT 1 FROM pay_ops WHERE dealId = ? AND kind = ?').get(dealId, kind);
      if (!same) throw new AppError(409, 'final_conflict', 'Bu bitimda boshqa yakuniy pul amali allaqachon bor.');
    }
    return `${dealId}:${kind}`;
  }
  /** @param {string} key @param {'done'|'failed'|'unknown'} status @param {string} [err] */
  #opSet(key, status, err = '') { this.db.prepare('UPDATE pay_ops SET status = ?, attempts = attempts + 1, lastError = ?, updatedAt = ? WHERE opKey = ?').run(status, err, this.now(), key); }

  /** @param {any} d */
  #runIntent(d) {
    const key = `${d.id}:intent`;
    let r;
    try { r = this.provider.createPaymentIntent({ dealRef: d.id, amountMinor: Number(d.amountMinor), currency: d.currency }, key); } catch (e) { this.#opSet(key, 'unknown', String(/** @type {any} */ (e).code || 'error')); return; }
    this.#opSet(key, 'done');
    const need = this.now() + (Number(d.deliveryDays) + Number(d.inspectionDays)) * DAY + HOLD_BUFFER;
    const cur = this.#get(d.id);
    if (r.holdUntil < need) { this.#move(cur, 'REVIEW', null, 'hold_too_short', { providerRef: r.providerRef, holdUntil: r.holdUntil, reviewReason: 'hold_too_short' }); return; }
    this.db.prepare('UPDATE pay_deals SET providerRef = ?, holdUntil = ? WHERE id = ?').run(r.providerRef, r.holdUntil, d.id);
  }

  /**
   * Partner event (signed). Returns {status, result} for the HTTP layer.
   * @param {Record<string, any>} headers @param {Buffer} raw
   */
  webhook(headers, raw) {
    const e = this.provider.verifyEvent(headers, raw);
    if (!e) return { status: 401, result: 'bad_signature' };
    try { this.db.prepare('INSERT INTO pay_inbox (provider, eventId, dealId, type, result, receivedAt) VALUES (?,?,?,?,?,?)').run(this.provider.id, e.id, null, e.type, 'received', this.now()); }
    catch { return { status: 200, result: 'duplicate' }; }
    const result = this.#apply(e);
    this.db.prepare('UPDATE pay_inbox SET dealId = ?, result = ? WHERE provider = ? AND eventId = ?').run(e.dealRef ?? null, result, this.provider.id, e.id);
    return { status: 200, result };
  }

  /** @param {any} e */
  #apply(e) {
    const d = /** @type {any} */ (this.db.prepare('SELECT * FROM pay_deals WHERE providerRef = ?').get(String(e.ref ?? '')));
    if (!d) return 'unknown_ref';
    if (TERMINAL.includes(d.status)) { this.#note(d.id, null, `event.stale.${e.type}`, e.id); return 'stale'; }
    if (e.dealRef !== d.id || Number(e.amountMinor) !== Number(d.amountMinor) || e.currency !== d.currency) {
      this.#move(d, 'REVIEW', null, 'provider_mismatch', { reviewReason: 'provider_mismatch' }, e.id);
      return 'review';
    }
    return this.#applyStatus(d, String(e.type), e.id);
  }

  /** Apply a provider-confirmed payment status. @param {any} d @param {string} st @param {string} via */
  #applyStatus(d, st, via) {
    if (st === 'held') {
      if (!['HOLD_PENDING', 'RECONCILING'].includes(d.status)) return 'ignored';
      const now = this.now();
      const h = this.#move(d, 'HELD', null, 'held', {}, via);
      this.#move(h, 'DELIVERY_PENDING', null, 'delivery_window', { deliveryDeadline: now + Number(d.deliveryDays) * DAY, inspectionDeadline: now + (Number(d.deliveryDays) + Number(d.inspectionDays)) * DAY });
      return 'held';
    }
    const fin = /** @type {any} */ (FINAL)[st];
    if (fin) {
      if (!['RELEASE_PENDING', 'REFUND_PENDING', 'RECONCILING'].includes(d.status)) { this.#move(d, 'REVIEW', null, `unexpected_${st}`, { reviewReason: `unexpected_${st}` }, via); return 'review'; }
      const kind = st === 'released' ? 'release' : st === 'refunded' ? 'refund' : 'cancel';
      // P24: the provider's final result must be the operation we asked for. A different money result
      // (we asked to refund, the partner reports released) is a financial mismatch → operator review, never a fake success.
      const asked = /** @type {any} */ (this.db.prepare("SELECT kind FROM pay_ops WHERE dealId = ? AND kind IN ('release','refund','cancel')").get(d.id));
      if (asked && asked.kind !== kind) { this.#move(d, 'REVIEW', null, 'reconcile_mismatch', { reviewReason: `reconcile_mismatch:${asked.kind}->${st}` }, via); return 'review'; }
      this.#move(d, fin[0], null, st, { outcome: fin[1] }, via);
      this.db.prepare("UPDATE pay_ops SET status = 'done', updatedAt = ? WHERE dealId = ? AND kind = ?").run(this.now(), d.id, kind);
      return st;
    }
    if (st === 'expired') { this.#move(d, 'REVIEW', null, 'hold_expired', { reviewReason: 'hold_expired' }, via); return 'review'; }
    return 'ignored';
  }

  /** Run a final money operation (outbox first). @param {any} d @param {'release'|'refund'|'cancel'} kind @param {string|null} actor */
  #final(d, kind, actor) {
    // the state change and the outbox row commit together (no orphan operation, no stuck deal)
    let cur; let key = '';
    this.db.exec('BEGIN IMMEDIATE');
    try {
      cur = this.#move(d, kind === 'release' ? 'RELEASE_PENDING' : 'REFUND_PENDING', actor, `${kind}.request`);
      key = this.#op(d.id, kind);
      this.db.exec('COMMIT');
    } catch (e) { try { this.db.exec('ROLLBACK'); } catch { /* none */ } throw e; }
    if (!cur.providerRef) { this.#opSet(key, 'failed', 'no_ref'); return this.#move(cur, kind === 'cancel' ? 'CANCELLED' : 'REVIEW', actor, `${kind}.no_hold`, kind === 'cancel' ? { outcome: 'cancelled' } : { reviewReason: 'no_hold' }); }
    let r;
    try { r = /** @type {any} */ (this.provider)[/** @type {any} */ (OP_FOR)[kind]](cur.providerRef, key); } catch (e) {
      this.#opSet(key, 'unknown', String(/** @type {any} */ (e).code || 'error'));
      return this.#move(this.#get(d.id), 'RECONCILING', null, `${kind}.unknown`);
    }
    cur = this.#get(d.id);
    if (r.status === 'rejected' || r.status === 'not_found') { this.#opSet(key, 'failed', r.reason || r.status); return this.#move(cur, 'REVIEW', null, `${kind}.rejected`, { reviewReason: r.reason || r.status }); }
    this.#opSet(key, 'done');
    this.#applyStatus(cur, r.status, `op:${key}`);
    return this.#get(d.id);
  }

  /**
   * Recover after a lost response, outage or restart: ask the provider about every open operation
   * with the same key, never guess. Returns how many deals changed.
   */
  reconcile() {
    let changed = 0;
    for (const op of /** @type {any[]} */ (this.db.prepare("SELECT * FROM pay_ops WHERE status IN ('pending','unknown') ORDER BY id").all())) {
      const d = this.#get(op.dealId);
      if (TERMINAL.includes(d.status)) { this.#opSet(op.opKey, 'done'); continue; }
      const before = d.version;
      if (op.kind === 'intent') {
        if (!d.providerRef) this.#runIntent(d);
      } else {
        const st = d.providerRef ? this.provider.getStatus(d.providerRef) : null;
        if (st && /** @type {any} */ (FINAL)[st.status]) { this.#opSet(op.opKey, 'done'); this.#applyStatus(d, st.status, 'reconcile'); }
        else if (st && st.status === 'held' && (d.status === 'RECONCILING' || d.status === (op.kind === 'release' ? 'RELEASE_PENDING' : 'REFUND_PENDING'))) {
          try { const r = /** @type {any} */ (this.provider)[/** @type {any} */ (OP_FOR)[op.kind]](d.providerRef, op.opKey); if (/** @type {any} */ (FINAL)[r.status]) { this.#opSet(op.opKey, 'done'); this.#applyStatus(this.#get(d.id), r.status, 'reconcile.retry'); } } catch { this.#opSet(op.opKey, 'unknown', 'retry_failed'); }
        } else if (st && st.status === 'expired') this.#applyStatus(d, 'expired', 'reconcile');
      }
      if (this.#get(d.id).version !== before) changed++;
    }
    // P30: a hold can expire at the partner while the deal is still running. The internal timer never
    // decides "refunded"; it asks the provider and sends an expired hold to operator review.
    for (const d of /** @type {any[]} */ (this.db.prepare("SELECT * FROM pay_deals WHERE status IN ('HELD','DELIVERY_PENDING','INSPECTION','DISPUTED') AND providerRef IS NOT NULL").all())) {
      const st = this.provider.getStatus(d.providerRef);
      if (st && st.status === 'expired') { this.#applyStatus(d, 'expired', 'reconcile.hold'); changed++; }
      else if (st && /** @type {any} */ (FINAL)[st.status]) { this.#applyStatus(d, st.status, 'reconcile.hold'); changed++; }
    }
    // held payments whose webhook never arrived
    for (const d of /** @type {any[]} */ (this.db.prepare("SELECT * FROM pay_deals WHERE status = 'HOLD_PENDING' AND providerRef IS NOT NULL").all())) {
      const st = this.provider.getStatus(d.providerRef);
      if (st && st.status === 'held' && st.amountMinor === Number(d.amountMinor) && st.currency === d.currency && st.dealRef === d.id) { this.#applyStatus(d, 'held', 'reconcile'); changed++; }
    }
    return changed;
  }

  // ---- MVP-035: delivery, receipt, dispute, cancel
  /** @param {string} userId @param {string} id @param {any} b */
  delivery(userId, id, b) {
    this.#guard();
    const { d, role } = this.#mine(userId, id);
    if (role !== 'seller') throw new AppError(403, 'seller_only', 'seller');
    if (d.status !== 'DELIVERY_PENDING') throw new AppError(409, d.status === 'HOLD_PENDING' || d.status === 'AGREED' ? 'not_held' : 'bad_state', 'Pul band qilinmaguncha topshirish boshlanmaydi.');
    const note = clean(b?.note, 300);
    if (note.length < 5) throw new AppError(422, 'delivery_note_short', 'note');
    this.#move(d, 'INSPECTION', userId, 'delivered', { deliveryNote: note });
    return this.view(userId, id);
  }

  /** Buyer confirms receipt (server re-authenticated the password first). @param {string} userId @param {string} id @param {any} b */
  confirmReceipt(userId, id, b) {
    this.#guard();
    const { d, role } = this.#mine(userId, id);
    if (role !== 'buyer') throw new AppError(403, 'buyer_only', 'buyer');
    if (b?.expectedVersion !== undefined && Number(b.expectedVersion) !== Number(d.version)) throw new AppError(409, 'deal_conflict', 'Bitim o‘zgardi.');
    if (!['DELIVERY_PENDING', 'INSPECTION'].includes(d.status)) throw new AppError(409, TERMINAL.includes(d.status) ? 'deal_final' : 'bad_state', d.status);
    this.#final(d, 'release', userId);
    return this.view(userId, id);
  }

  /** @param {string} userId @param {string} id @param {any} b */
  dispute(userId, id, b) {
    this.#guard();
    const { d, role } = this.#mine(userId, id);
    if (TERMINAL.includes(d.status)) throw new AppError(409, 'deal_final', 'Yakunlangan bitim — e’tiroz hamkor siyosati orqali.');
    const allowed = role === 'buyer' ? ['DELIVERY_PENDING', 'INSPECTION'] : ['INSPECTION'];
    if (!allowed.includes(d.status)) throw new AppError(409, 'bad_state', d.status);
    const reason = clean(b?.reason, 500);
    if (reason.length < 10) throw new AppError(422, 'reason_short', 'reason');
    const did = `N-${randomBytes(6).toString('hex')}`;
    const cur = this.#move(d, 'DISPUTED', userId, `dispute.${role}`);
    try { this.db.prepare('INSERT INTO pay_disputes (id, dealId, openedBy, reason, evidence, createdAt) VALUES (?,?,?,?,?,?)').run(did, cur.id, userId, reason, clean(b?.evidence, 300), this.now()); }
    catch { throw new AppError(409, 'dispute_open', 'dispute'); }
    return { deal: this.view(userId, id), disputeId: did };
  }

  /** @param {string} userId @param {string} id */
  cancel(userId, id) {
    this.#guard();
    const { d, role } = this.#mine(userId, id);
    if (['OFFERED', 'AGREED'].includes(d.status)) { this.#move(d, 'CANCELLED', userId, `cancel.${role}`, { outcome: 'cancelled' }); return this.view(userId, id); }
    // the seller cannot deliver: the hold is cancelled back to the buyer's original source
    if (role === 'seller' && d.status === 'DELIVERY_PENDING') { this.#final(d, 'cancel', userId); return this.view(userId, id); }
    throw new AppError(409, TERMINAL.includes(d.status) ? 'deal_final' : 'cancel_not_allowed', d.status);
  }

  // ---- MVP-037: operator queue with two-person rule
  disputes() {
    return this.db.prepare("SELECT n.*, d.status AS dealStatus, d.amountMinor, d.title, d.deliveryNote, d.version AS dealVersion FROM pay_disputes n JOIN pay_deals d ON d.id = n.dealId WHERE n.status != 'resolved' ORDER BY n.createdAt").all()
      .map((r) => ({ id: String(r.id), dealId: String(r.dealId), dealStatus: String(r.dealStatus), title: String(r.title), amountMinor: Number(r.amountMinor), reason: String(r.reason), evidence: String(r.evidence), deliveryNote: String(r.deliveryNote), status: String(r.status), proposal: String(r.proposal), reasonCode: String(r.reasonCode), version: Number(r.version), createdAt: new Date(Number(r.createdAt)).toISOString() }));
  }
  /** @param {string} adminId @param {string} did @param {any} b {decision, reasonCode, expectedVersion} */
  propose(adminId, did, b) {
    this.#guard();
    const decision = String(b?.decision ?? '');
    const reasonCode = clean(b?.reasonCode, 60);
    if (!['release', 'refund'].includes(decision)) throw new AppError(422, 'decision_invalid', 'decision');
    if (reasonCode.length < 3) throw new AppError(422, 'reason_required', 'reasonCode');
    const res = this.db.prepare("UPDATE pay_disputes SET status = 'proposed', proposal = ?, proposedBy = ?, reasonCode = ?, version = version + 1 WHERE id = ? AND status = 'open' AND version = ?").run(decision, adminId, reasonCode, did, Number(b?.expectedVersion));
    if (Number(res.changes) !== 1) throw new AppError(409, 'dispute_conflict', 'Nizo holati o‘zgargan.');
    const n = /** @type {any} */ (this.db.prepare('SELECT * FROM pay_disputes WHERE id = ?').get(did));
    this.#note(n.dealId, adminId, `dispute.propose.${decision}`, reasonCode);
    return this.disputes().find((x) => x.id === did);
  }
  /** Second operator approves; the money operation runs once. @param {string} adminId @param {string} did @param {any} b */
  approve(adminId, did, b) {
    this.#guard();
    const n = /** @type {any} */ (this.db.prepare('SELECT * FROM pay_disputes WHERE id = ?').get(did));
    if (!n) throw new AppError(404, 'dispute_not_found', 'dispute');
    if (n.status !== 'proposed') throw new AppError(409, 'dispute_conflict', n.status);
    if (n.proposedBy === adminId) throw new AppError(409, 'needs_second_operator', 'Qarorni boshqa operator tasdiqlashi kerak.');
    const res = this.db.prepare("UPDATE pay_disputes SET status = 'resolved', approvedBy = ?, resolvedAt = ?, version = version + 1 WHERE id = ? AND status = 'proposed' AND version = ?").run(adminId, this.now(), did, Number(b?.expectedVersion));
    if (Number(res.changes) !== 1) throw new AppError(409, 'dispute_conflict', 'Nizo holati o‘zgargan.');
    const d = this.#get(n.dealId);
    if (d.status !== 'DISPUTED') throw new AppError(409, 'bad_state', d.status);
    this.#final(d, n.proposal === 'release' ? 'release' : 'refund', adminId);
    return { dispute: { id: did, status: 'resolved', decision: n.proposal }, dealStatus: this.#get(d.id).status };
  }

  /** Second operator disagrees: the proposal goes back to the queue (no money moves). @param {string} adminId @param {string} did @param {any} b */
  reject(adminId, did, b) {
    this.#guard();
    const n = /** @type {any} */ (this.db.prepare('SELECT * FROM pay_disputes WHERE id = ?').get(did));
    if (!n) throw new AppError(404, 'dispute_not_found', 'dispute');
    if (n.status !== 'proposed') throw new AppError(409, 'dispute_conflict', n.status);
    if (n.proposedBy === adminId) throw new AppError(409, 'needs_second_operator', 'Taklifni boshqa operator ko‘rib chiqishi kerak.');
    const reason = clean(b?.reason, 200);
    if (reason.length < 3) throw new AppError(422, 'reason_required', 'reason');
    const res = this.db.prepare("UPDATE pay_disputes SET status = 'open', proposal = '', proposedBy = NULL, reasonCode = '', version = version + 1 WHERE id = ? AND status = 'proposed' AND version = ?").run(did, Number(b?.expectedVersion));
    if (Number(res.changes) !== 1) throw new AppError(409, 'dispute_conflict', 'Nizo holati o‘zgargan.');
    this.#note(n.dealId, adminId, 'dispute.reject', reason);
    return this.disputes().find((x) => x.id === did);
  }

  /**
   * A party contests an operator proposal before it is approved (money has not moved yet).
   * The proposal is withdrawn and the dispute returns to the queue with the new argument.
   * @param {string} userId @param {string} dealId @param {string} did @param {any} b
   */
  appeal(userId, dealId, did, b) {
    this.#guard();
    const { d } = this.#mine(userId, dealId);
    const n = /** @type {any} */ (this.db.prepare('SELECT * FROM pay_disputes WHERE id = ? AND dealId = ?').get(did, d.id));
    if (!n) throw new AppError(404, 'dispute_not_found', 'dispute');
    if (n.status !== 'proposed') throw new AppError(409, n.status === 'resolved' ? 'dispute_resolved' : 'nothing_to_appeal', n.status);
    const text = clean(b?.text, 300);
    if (text.length < 10) throw new AppError(422, 'appeal_short', 'text');
    const res = this.db.prepare("UPDATE pay_disputes SET status = 'open', proposal = '', proposedBy = NULL, reasonCode = '', evidence = substr(evidence || char(10) || ?, 1, 900), version = version + 1 WHERE id = ? AND status = 'proposed'").run(`Apellyatsiya: ${text}`, did);
    if (Number(res.changes) !== 1) throw new AppError(409, 'dispute_conflict', 'Nizo holati o‘zgargan.');
    this.#note(d.id, userId, 'dispute.appeal', '');
    return { dispute: { id: did, status: 'open' }, deal: this.view(userId, d.id) };
  }

  // ---- views
  /** @param {string} userId */
  list(userId) {
    return this.db.prepare('SELECT id FROM pay_deals WHERE sellerId = ? OR buyerId = ? ORDER BY updatedAt DESC LIMIT 100').all(userId, userId).map((r) => this.view(userId, String(r.id)));
  }
  /** @param {string} userId @param {string} id */
  view(userId, id) {
    const { d, role } = this.#mine(userId, id);
    const iso = (/** @type {any} */ v) => (v ? new Date(Number(v)).toISOString() : null);
    return {
      id: d.id, myRole: role, status: d.status, version: Number(d.version), sandbox: true,
      terms: { title: d.title, category: d.category, criteria: d.criteria, amountMinor: Number(d.amountMinor), currency: d.currency, feeMinor: Number(d.feeMinor), feePayer: d.feePayer, deliveryDays: Number(d.deliveryDays), inspectionDays: Number(d.inspectionDays), termsVersion: Number(d.termsVersion) },
      termsHash: d.termsHash, buyerJoined: !!d.buyerId,
      consents: { seller: d.sellerConsent === d.termsHash, buyer: d.buyerConsent === d.termsHash },
      offerExpiresAt: iso(d.offerExpiresAt), holdUntil: iso(d.holdUntil), deliveryDeadline: iso(d.deliveryDeadline), inspectionDeadline: iso(d.inspectionDeadline),
      held: ['HELD', 'DELIVERY_PENDING', 'INSPECTION', 'DISPUTED', 'RELEASE_PENDING', 'REFUND_PENDING'].includes(d.status),
      deliveryNote: d.deliveryNote, reviewReason: d.reviewReason, outcome: d.outcome,
      dispute: (() => { const n = /** @type {any} */ (this.db.prepare('SELECT id, status, proposal, reasonCode, openedBy FROM pay_disputes WHERE dealId = ? ORDER BY createdAt DESC LIMIT 1').get(d.id)); return n ? { id: String(n.id), status: String(n.status), proposal: String(n.proposal), reasonCode: String(n.reasonCode), mine: n.openedBy === userId } : null; })(),
      events: this.db.prepare('SELECT action, fromStatus, toStatus, at FROM pay_events WHERE dealId = ? ORDER BY id').all(d.id).map((e) => ({ action: String(e.action), from: String(e.fromStatus), to: String(e.toStatus), at: iso(e.at) })),
    };
  }
}
