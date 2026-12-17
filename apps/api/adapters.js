// @ts-check
/**
 * Synthetic adapters. They never touch a network. Scenario buttons change what
 * these adapters OBSERVE; they never set a deal state directly.
 *  - TelegramAdapter: getChatMember-like snapshot of a synthetic channel.
 *  - PaymentAdapter: a fake partner ledger in its OWN SQLite file (it stands for an
 *    external system: our DB transactions cannot roll it back).
 */
import { DatabaseSync } from 'node:sqlite';
import { createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';

export class TelegramAdapter {
  /** @param {DatabaseSync} db */
  constructor(db) { this.db = db; this.calls = 0; }

  /** Initial synthetic channel for a session: seller creator, bot administrator. */
  seed(sessionId, channelId, title, sellerId) {
    this.db.prepare(`INSERT OR REPLACE INTO sim_telegram (sessionId, channelId, title, chatType, creatorId, adminIds, botAdmin, nextError)
      VALUES (?, ?, ?, 'channel', ?, '[]', 1, NULL)`).run(sessionId, channelId, title, sellerId);
  }

  /** @returns {{channelId:string,title:string,chatType:string,creatorId:string|null,adminIds:string[],botAdmin:boolean,error:string|null,observedAt:number}} */
  snapshot(sessionId, now) {
    this.calls++;
    const r = /** @type {any} */ (this.db.prepare('SELECT * FROM sim_telegram WHERE sessionId = ?').get(sessionId));
    if (!r) return { channelId: '', title: '', chatType: 'unknown', creatorId: null, adminIds: [], botAdmin: false, error: 'not_found', observedAt: now };
    if (r.nextError) {
      this.db.prepare('UPDATE sim_telegram SET nextError = NULL WHERE sessionId = ?').run(sessionId);
      return { channelId: r.channelId, title: r.title, chatType: r.chatType, creatorId: null, adminIds: [], botAdmin: false, error: r.nextError, observedAt: now };
    }
    return {
      channelId: r.channelId, title: r.title, chatType: r.chatType,
      creatorId: r.botAdmin ? r.creatorId : null,
      adminIds: r.botAdmin ? JSON.parse(r.adminIds) : [],
      botAdmin: !!r.botAdmin, error: null, observedAt: now,
    };
  }

  /** Apply a scenario fixture (observation change only). */
  apply(sessionId, key, ids) {
    const r = /** @type {any} */ (this.db.prepare('SELECT * FROM sim_telegram WHERE sessionId = ?').get(sessionId));
    if (!r) return false;
    let { creatorId, title, channelId, botAdmin, nextError, chatType } = r;
    let admins = new Set(JSON.parse(r.adminIds));
    switch (key) {
      case 'tg:buyer_admin': admins.add(ids.buyerId); break;
      case 'tg:transfer_to_buyer': creatorId = ids.buyerId; admins.delete(ids.buyerId); admins.add(ids.sellerId); break;
      case 'tg:seller_leaves': admins.delete(ids.sellerId); break;
      case 'tg:third_party_creator': creatorId = ids.thirdId; break;
      case 'tg:bot_removed': botAdmin = 0; break;
      case 'tg:bot_restored': botAdmin = 1; break;
      case 'tg:timeout_next': nextError = 'timeout'; break;
      case 'tg:rename_channel': title = `${title.replace(/ \(yangi nom\)$/, '')} (yangi nom)`; break;
      case 'tg:channel_id_changed': channelId = `${channelId}9`; break;
      case 'tg:seller_not_creator': creatorId = ids.thirdId; admins.add(ids.sellerId); break;
      case 'tg:personal_account': chatType = 'private'; break;
      default: return false;
    }
    this.db.prepare(`UPDATE sim_telegram SET creatorId=?, title=?, channelId=?, botAdmin=?, nextError=?, chatType=?, adminIds=? WHERE sessionId=?`)
      .run(creatorId, title, channelId, botAdmin, nextError, chatType, JSON.stringify([...admins]), sessionId);
    return true;
  }
}

export class PaymentAdapter {
  /** @param {string} file separate DB file standing for the partner */
  constructor(file) {
    this.db = new DatabaseSync(file);
    this.db.exec(`PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;
      CREATE TABLE IF NOT EXISTS ops (key TEXT PRIMARY KEY, kind TEXT NOT NULL, dealId TEXT NOT NULL, amountMinor INTEGER NOT NULL, currency TEXT NOT NULL, status TEXT NOT NULL, ref TEXT NOT NULL, expiresAt INTEGER, at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS faults (sessionId TEXT NOT NULL, kind TEXT NOT NULL, fault TEXT NOT NULL, PRIMARY KEY (sessionId, kind));
      CREATE TABLE IF NOT EXISTS events (seq INTEGER PRIMARY KEY AUTOINCREMENT, sessionId TEXT NOT NULL, body TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);`);
    let row = /** @type {any} */ (this.db.prepare("SELECT v FROM meta WHERE k='secret'").get());
    if (!row) {
      this.db.prepare("INSERT INTO meta (k, v) VALUES ('secret', ?)").run(randomBytes(32).toString('hex'));
      row = this.db.prepare("SELECT v FROM meta WHERE k='secret'").get();
    }
    this.secret = Buffer.from(String(row.v), 'hex');
  }

  close() { this.db.close(); }

  setFault(sessionId, kind, fault) {
    this.db.prepare('INSERT OR REPLACE INTO faults (sessionId, kind, fault) VALUES (?, ?, ?)').run(sessionId, kind, fault);
  }
  takeFault(sessionId, kind) {
    const r = /** @type {any} */ (this.db.prepare('SELECT fault FROM faults WHERE sessionId=? AND kind=?').get(sessionId, kind));
    if (r) this.db.prepare('DELETE FROM faults WHERE sessionId=? AND kind=?').run(sessionId, kind);
    return r ? String(r.fault) : null;
  }

  sign(body) {
    const { signature, ...rest } = body;
    const keys = Object.keys(rest).sort();
    return createHmac('sha256', this.secret).update(JSON.stringify(rest, keys)).digest('hex');
  }
  verify(ev) {
    if (typeof ev.signature !== 'string' || ev.signature.length !== 64) return false;
    const a = Buffer.from(this.sign(ev), 'hex');
    const b = Buffer.from(ev.signature, 'hex');
    return a.length === b.length && timingSafeEqual(a, b);
  }

  #event(sessionId, fields) {
    const ev = { provider: 'sim-pay', eventId: randomUUID(), ...fields };
    ev.signature = this.sign(ev);
    this.db.prepare('INSERT INTO events (sessionId, body) VALUES (?, ?)').run(sessionId, JSON.stringify(ev));
    return ev;
  }
  lastEvent(sessionId) {
    const r = /** @type {any} */ (this.db.prepare('SELECT body FROM events WHERE sessionId=? ORDER BY seq DESC LIMIT 1').get(sessionId));
    return r ? JSON.parse(String(r.body)) : null;
  }
  /** Re-emit the same business result under a NEW eventId (T27). */
  reemit(sessionId) {
    const last = this.lastEvent(sessionId);
    if (!last) return null;
    const { eventId, signature, provider, ...rest } = last;
    return this.#event(sessionId, rest);
  }
  /** A contrary, late event (T30), correctly signed. */
  contrary(sessionId, dealId, key, kind, now) {
    return this.#event(sessionId, { dealId, operationRef: key, kind, amountMinor: 0, currency: 'UZS', status: 'succeeded', observedAt: now, expiresAt: null });
  }

  /** Request a hold. Returns the partner's signed confirmation event. */
  createHold(sessionId, { key, dealId, amountMinor, currency, expiresAt, now }) {
    const existing = /** @type {any} */ (this.db.prepare('SELECT * FROM ops WHERE key=?').get(key));
    if (!existing) this.db.prepare('INSERT INTO ops (key, kind, dealId, amountMinor, currency, status, ref, expiresAt, at) VALUES (?,?,?,?,?,?,?,?,?)')
      .run(key, 'hold', dealId, amountMinor, currency, 'held', `H-${key.slice(-8)}`, expiresAt, now);
    const fault = this.takeFault(sessionId, 'hold');
    const ev = { dealId, operationRef: key, kind: 'hold', amountMinor, currency, status: 'held', observedAt: now, expiresAt };
    if (fault === 'amount_mismatch') ev.amountMinor = amountMinor - 100;
    if (fault === 'currency_mismatch') ev.currency = 'USD';
    if (fault === 'short') ev.expiresAt = now + 60_000;
    if (fault === 'wrong_deal') ev.dealId = 'D-other';
    const signed = this.#event(sessionId, ev);
    if (fault === 'bad_signature') signed.signature = '0'.repeat(64);
    return signed;
  }

  /**
   * Release or refund. Idempotent per key: a repeated key never moves money twice.
   * fault 'lost_response': partner executes, but our caller sees a timeout.
   */
  execute(sessionId, { key, kind, dealId, amountMinor, currency, now }) {
    const existing = /** @type {any} */ (this.db.prepare('SELECT * FROM ops WHERE key=?').get(key));
    if (!existing) {
      this.db.prepare('INSERT INTO ops (key, kind, dealId, amountMinor, currency, status, ref, expiresAt, at) VALUES (?,?,?,?,?,?,?,?,?)')
        .run(key, kind, dealId, amountMinor, currency, 'succeeded', `P-${key.slice(-8)}`, null, now);
    }
    const ev = this.#event(sessionId, { dealId, operationRef: key, kind, amountMinor, currency, status: 'succeeded', observedAt: now, expiresAt: null });
    const fault = this.takeFault(sessionId, 'execute');
    if (fault === 'lost_response') {
      const err = new Error('partner response lost');
      /** @type {any} */ (err).code = 'TIMEOUT';
      throw err;
    }
    if (fault === 'reject') return { status: 'rejected', event: null };
    return { status: 'succeeded', event: ev };
  }

  /** Status query by OUR key (reconcile). */
  getOperation(key) {
    const r = /** @type {any} */ (this.db.prepare('SELECT * FROM ops WHERE key=?').get(key));
    return r ? { status: String(r.status), kind: String(r.kind), amountMinor: Number(r.amountMinor), ref: String(r.ref) } : { status: 'not_found' };
  }

  /** Number of money-moving effects that reached the partner, per kind. */
  effects(dealId) {
    const rows = /** @type {any[]} */ (this.db.prepare('SELECT kind, COUNT(*) AS n FROM ops WHERE dealId=? GROUP BY kind').all(dealId));
    const out = { hold: 0, release: 0, refund: 0 };
    for (const r of rows) out[/** @type {'hold'} */ (r.kind)] = Number(r.n);
    return out;
  }
}
