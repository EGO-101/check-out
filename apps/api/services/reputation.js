// @ts-check
/**
 * Reputation Service: answers "is anything known about this key?" from two sources only —
 *   demo     — synthetic DemoFixtures for the hackathon (always labelled DEMO)
 *   community — reports that a moderator approved (always labelled "unverified user reports")
 * Keys are minimised before they arrive: card = SHA-256 hex, domain, E.164 phone, lowercase username.
 * There is no connection to any bank, police or government system (see services/integrations.js).
 * MVP-003: in production mode the demo source does not exist — nothing is seeded, read or added.
 */
import { createHash } from 'node:crypto';
import { CARD_HASH_PREFIX } from '../../../packages/risk/identifiers.js';
import { AppError } from '../engine.js';
import { cardKeysAllowed } from './privacy.js';

export const KINDS = ['card', 'domain', 'phone', 'username'];

/** Synthetic records. Numbers pass the Luhn check but belong to no one; documented in docs/DEMO.md. */
export const DEMO_SEED = [
  { kind: 'card', raw: '8600999900001116', display: '8600 •••• •••• 1116', label: 'demo_card_reports' },
  { kind: 'card', raw: '9860999900002224', display: '9860 •••• •••• 2224', label: 'demo_card_reports' },
  { kind: 'domain', raw: 'paymee.uz', display: 'paymee.uz', label: 'demo_phishing' },
  { kind: 'domain', raw: 'click-bonus.xyz', display: 'click-bonus.xyz', label: 'demo_phishing' },
  { kind: 'domain', raw: 'olx-dostavka.top', display: 'olx-dostavka.top', label: 'demo_fake_delivery' },
  { kind: 'phone', raw: '+998990000001', display: '+998 99 000 00 01', label: 'demo_scam_calls' },
  { kind: 'phone', raw: '+79000000001', display: '+7 900 000 00 01', label: 'demo_scam_calls' },
  { kind: 'username', raw: 'payme_support_uz', display: '@payme_support_uz', label: 'demo_impersonation' },
  { kind: 'username', raw: 'olx_dostavka_bot', display: '@olx_dostavka_bot', label: 'demo_fake_delivery' },
];

/** @param {string} digits */
export const cardKey = (digits) => createHash('sha256').update(CARD_HASH_PREFIX + digits).digest('hex');

/** @param {string} kind @param {string} key */
export function validKey(kind, key) {
  const k = String(key ?? '');
  if (kind === 'card') return /^[0-9a-f]{64}$/.test(k);
  if (kind === 'domain') return /^[a-z0-9.-]{3,253}$/.test(k) && k.includes('.');
  if (kind === 'phone') return /^\+\d{7,15}$/.test(k);
  if (kind === 'username') return /^[a-z][a-z0-9_]{4,31}$/.test(k);
  return false;
}

export class Reputation {
  /** @param {import('node:sqlite').DatabaseSync} db @param {{now?:()=>number, mode?:'demo'|'production'}} [opt] */
  constructor(db, opt = {}) { this.db = db; this.now = opt.now ?? Date.now; this.mode = opt.mode ?? 'demo'; }

  get demoAllowed() { return this.mode === 'demo'; }

  seed() {
    if (!this.demoAllowed) return 0;
    const n = /** @type {any} */ (this.db.prepare('SELECT COUNT(*) AS n FROM demo_fixtures').get()).n;
    if (Number(n) > 0) return 0;
    const ins = this.db.prepare('INSERT OR IGNORE INTO demo_fixtures (kind, key, display, label, createdAt) VALUES (?,?,?,?,?)');
    for (const f of DEMO_SEED) ins.run(f.kind, f.kind === 'card' ? cardKey(f.raw) : f.raw, f.display, f.label, this.now());
    return DEMO_SEED.length;
  }

  /**
   * @param {{kind:string, key:string}[]} items at most 20
   * @returns {import('../../../packages/risk/core.js').RepResult[]}
   */
  lookup(items) {
    const demo = this.db.prepare('SELECT label FROM demo_fixtures WHERE kind = ? AND key = ?');
    // MVP-022: one reporter, one vote — repeated reports from the same person never inflate the count.
    const comm = this.db.prepare("SELECT COUNT(DISTINCT reporterKey) AS n FROM reports WHERE targetKind = ? AND targetKey = ? AND status = 'approved'");
    return items.filter((i) => KINDS.includes(i.kind) && validKey(i.kind, i.key)).slice(0, 20).map((i) => {
      const matches = [];
      // MVP-002: real card lookup is closed — a card key is never matched outside demo mode
      if (i.kind === 'card' && !cardKeysAllowed(this.mode)) return { kind: i.kind, key: '', matches, closed: true };
      const d = this.demoAllowed ? /** @type {any} */ (demo.get(i.kind, i.key)) : null;
      if (d) matches.push({ source: /** @type {'demo'} */ ('demo'), label: String(d.label), count: 1 });
      const c = Number(/** @type {any} */ (comm.get(i.kind, i.key)).n);
      if (c > 0) matches.push({ source: /** @type {'community'} */ ('community'), label: 'community_reports', count: c });
      return { kind: i.kind, key: i.kind === 'card' ? '' : i.key, matches };
    });
  }

  /** Bound function for the risk engine. */
  asFn() { return async (/** @type {any[]} */ items) => this.lookup(items); }

  listFixtures() {
    if (!this.demoAllowed) return [];
    return this.db.prepare('SELECT id, kind, display, label, createdAt FROM demo_fixtures ORDER BY kind, id').all()
      .map((r) => ({ id: Number(r.id), kind: String(r.kind), display: String(r.display), label: String(r.label), createdAt: new Date(Number(r.createdAt)).toISOString() }));
  }

  /** @param {{kind:string, key:string, display:string, label:string}} f */
  addFixture(f) {
    if (!this.demoAllowed) throw new AppError(409, 'demo_disabled', 'Production rejimida demo yozuv qo‘shib bo‘lmaydi.');
    this.db.prepare('INSERT OR REPLACE INTO demo_fixtures (kind, key, display, label, createdAt) VALUES (?,?,?,?,?)').run(f.kind, f.key, f.display, f.label, this.now());
  }

  /** @param {number} id */
  removeFixture(id) {
    if (!this.demoAllowed) throw new AppError(409, 'demo_disabled', 'Production rejimida demo yozuvlar yo‘q.');
    return Number(this.db.prepare('DELETE FROM demo_fixtures WHERE id = ?').run(id).changes);
  }
}
