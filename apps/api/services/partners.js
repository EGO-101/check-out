// @ts-check
/**
 * Partner requests from the B2B "Checkout Shield" page. Stores only what the person typed and
 * agreed to share; admin-only listing. Text is masked like every other stored text.
 */
import { randomBytes } from 'node:crypto';
import { AppError } from '../engine.js';
import { maskPan } from './privacy.js';

const KINDS = ['bank', 'marketplace', 'telecom', 'government', 'other'];
const clean = (/** @type {any} */ s, /** @type {number} */ max) => maskPan(String(s ?? '').replace(/[\u0000-\u001f]/g, ' ').trim()).slice(0, max);

export class Partners {
  /** @param {import('node:sqlite').DatabaseSync} db @param {{now?:()=>number}} [opt] */
  constructor(db, opt = {}) { this.db = db; this.now = opt.now ?? Date.now; }

  /** @param {any} b */
  request(b) {
    const org = clean(b?.org, 120), name = clean(b?.name, 80), contact = clean(b?.contact, 120), message = clean(b?.message, 1000);
    const kind = KINDS.includes(b?.kind) ? b.kind : 'other';
    if (org.length < 2 || name.length < 2) throw new AppError(422, 'partner_invalid', 'org');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(contact) && !/^\+?\d[\d\s()-]{6,18}\d$/.test(contact)) throw new AppError(422, 'contact_invalid', 'contact');
    if (b?.consent !== true) throw new AppError(422, 'consent_required', 'consent');
    const id = `B-${randomBytes(6).toString('hex')}`;
    this.db.prepare('INSERT INTO partner_requests (id, org, kind, name, contact, message, onPremise, createdAt) VALUES (?,?,?,?,?,?,?,?)').run(id, org, kind, name, contact, message, b?.onPremise ? 1 : 0, this.now());
    return { id, status: 'new' };
  }

  list() {
    return this.db.prepare('SELECT * FROM partner_requests ORDER BY createdAt DESC LIMIT 200').all()
      .map((r) => ({ id: String(r.id), org: String(r.org), kind: String(r.kind), name: String(r.name), contact: String(r.contact), message: String(r.message), onPremise: !!r.onPremise, status: String(r.status), createdAt: new Date(Number(r.createdAt)).toISOString() }));
  }
}
