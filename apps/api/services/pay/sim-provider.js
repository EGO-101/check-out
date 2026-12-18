// @ts-check
/**
 * CHECK-OUT Pay sandbox provider (MVP-034). It plays the licensed partner's side of the conceptual
 * PaymentProvider port (TECHNICAL-SPEC II §10.2) so the whole deal lifecycle can be tested without
 * money: payment intent → buyer pays in the "bank app" → held → release | refund | cancel hold.
 *
 * - Every operation is idempotent by its key; a different key for a second final operation is refused.
 * - Events are HMAC-SHA256 signed over "timestamp.rawBody"; verifyEvent() checks signature and age.
 * - Test hooks reproduce partner failures: failNext = 'down' (nothing applied) or 'lost' (applied,
 *   response lost) — the service must recover through getStatus() with the same key.
 * - It never touches real money and refuses to exist outside the demo data mode (see pay.js).
 */
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const DAY = 86400_000;
export const SIM_EVENT_MAX_AGE_MS = 5 * 60_000;

export class SimPayProvider {
  /** @param {import('node:sqlite').DatabaseSync} db @param {{secret?:string, now?:()=>number, holdDays?:number}} [opt] */
  constructor(db, opt = {}) {
    this.id = 'sim';
    this.db = db;
    this.now = opt.now ?? Date.now;
    this.holdDays = opt.holdDays ?? 30;
    this.secret = opt.secret || this.#secret();
    /** @type {null|'down'|'lost'} */ this.failNext = null;
  }

  #secret() {
    const row = /** @type {any} */ (this.db.prepare("SELECT value FROM app_meta WHERE key = 'paysim_secret'").get());
    if (row) return String(row.value);
    const v = randomBytes(32).toString('hex');
    this.db.prepare("INSERT INTO app_meta (key, value, at) VALUES ('paysim_secret', ?, ?)").run(v, this.now());
    return v;
  }

  /** Simulated partner outage / lost response, consumed by the next money call. @param {() => any} apply */
  #call(apply) {
    const f = this.failNext; this.failNext = null;
    if (f === 'down') throw Object.assign(new Error('provider_unavailable'), { code: 'provider_unavailable' });
    const out = apply();
    if (f === 'lost') throw Object.assign(new Error('response_lost'), { code: 'response_lost' });
    return out;
  }

  /** @param {{dealRef:string, amountMinor:number, currency:string}} terms @param {string} key */
  createPaymentIntent(terms, key) {
    return this.#call(() => {
      const prev = /** @type {any} */ (this.db.prepare('SELECT * FROM paysim_payments WHERE intentKey = ?').get(key));
      const row = prev ?? (() => {
        const ref = `SIM-${randomBytes(8).toString('hex')}`;
        this.db.prepare("INSERT INTO paysim_payments (ref, dealRef, amountMinor, currency, status, holdUntil, intentKey, updatedAt) VALUES (?,?,?,?,'pending',?,?,?)")
          .run(ref, terms.dealRef, terms.amountMinor, terms.currency, this.now() + this.holdDays * DAY, key, this.now());
        return this.db.prepare('SELECT * FROM paysim_payments WHERE ref = ?').get(ref);
      })();
      return { providerRef: String(row.ref), holdUntil: Number(row.holdUntil), handoff: `/api/pay/v1/sim/${row.ref}/pay` };
    });
  }

  /** @param {string} ref */
  getStatus(ref) {
    const r = /** @type {any} */ (this.db.prepare('SELECT * FROM paysim_payments WHERE ref = ?').get(ref));
    if (!r) return null;
    const expired = r.status === 'held' && Number(r.holdUntil) < this.now();
    return { ref: String(r.ref), dealRef: String(r.dealRef), status: expired ? 'expired' : String(r.status), amountMinor: Number(r.amountMinor), currency: String(r.currency), holdUntil: Number(r.holdUntil) };
  }

  /** @param {string} ref @param {'released'|'refunded'|'cancelled'} to @param {string[]} from @param {string} key */
  #final(ref, to, from, key) {
    return this.#call(() => {
      const r = /** @type {any} */ (this.db.prepare('SELECT * FROM paysim_payments WHERE ref = ?').get(ref));
      if (!r) return { status: 'not_found' };
      if (r.finalKey) return r.finalKey === key ? { status: String(r.status) } : { status: 'rejected', reason: 'already_final' };
      if (!from.includes(String(r.status))) return { status: 'rejected', reason: `not_${from.join('_or_')}` };
      this.db.prepare('UPDATE paysim_payments SET status = ?, finalKey = ?, updatedAt = ? WHERE ref = ?').run(to, key, this.now(), ref);
      return { status: to };
    });
  }
  /** @param {string} ref @param {string} key */ release(ref, key) { return this.#final(ref, 'released', ['held'], key); }
  /** @param {string} ref @param {string} key */ refund(ref, key) { return this.#final(ref, 'refunded', ['held'], key); }
  /** @param {string} ref @param {string} key */ cancelHold(ref, key) { return this.#final(ref, 'cancelled', ['pending', 'held'], key); }

  /** The buyer completes the partner's mobile flow. Returns the signed "held" event the partner would POST. @param {string} ref */
  payByBuyer(ref) {
    const r = /** @type {any} */ (this.db.prepare('SELECT * FROM paysim_payments WHERE ref = ?').get(ref));
    if (!r || r.status !== 'pending') return null;
    this.db.prepare("UPDATE paysim_payments SET status = 'held', updatedAt = ? WHERE ref = ?").run(this.now(), ref);
    return this.event('held', ref);
  }

  /** A signed partner event for the current state of a payment. @param {string} type @param {string} ref @param {Record<string, any>} [override] */
  event(type, ref, override = {}) {
    const s = /** @type {any} */ (this.getStatus(ref));
    const body = { id: `evt_${randomBytes(8).toString('hex')}`, type, ref, dealRef: s.dealRef, amountMinor: s.amountMinor, currency: s.currency, at: this.now(), ...override };
    const raw = Buffer.from(JSON.stringify(body));
    return { headers: this.sign(raw), raw };
  }

  /** @param {Buffer} raw @param {number} [t] */
  sign(raw, t = this.now()) {
    const sig = createHmac('sha256', this.secret).update(`${t}.`).update(raw).digest('hex');
    return { 'x-sim-timestamp': String(t), 'x-sim-signature': sig };
  }

  /** @param {Record<string, any>} headers @param {Buffer} raw @returns {any|null} */
  verifyEvent(headers, raw) {
    const t = Number(headers['x-sim-timestamp']);
    const got = String(headers['x-sim-signature'] || '');
    if (!Number.isFinite(t) || Math.abs(this.now() - t) > SIM_EVENT_MAX_AGE_MS || !/^[0-9a-f]{64}$/.test(got)) return null;
    const want = createHmac('sha256', this.secret).update(`${t}.`).update(raw).digest();
    if (!timingSafeEqual(want, Buffer.from(got, 'hex'))) return null;
    try { const e = JSON.parse(raw.toString('utf8')); return e && typeof e.id === 'string' && typeof e.type === 'string' ? e : null; } catch { return null; }
  }
}
