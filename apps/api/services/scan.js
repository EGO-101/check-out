// @ts-check
/**
 * Scan Service: runs the shared Risk Engine on the server for identifier checks
 * (link, card hash, phone, username, seller without free text). Message and screenshot
 * text is analysed in the browser and never sent here.
 */
import { AppError } from '../engine.js';
import { checkLink, checkCard, checkPhone, checkUsername, checkSeller } from '../../../packages/risk/checks.js';
import { validPreparedCard } from '../../../packages/risk/identifiers.js';

export class ScanService {
  /**
   * @param {{reputation: import('./reputation.js').Reputation, admin: import('./admin.js').Admin}} deps
   */
  constructor({ reputation, admin }) { this.reputation = reputation; this.admin = admin; }

  /** Reputation filtered by which sources the admin has enabled. */
  repFn() {
    // MVP-003: the admin toggle can only narrow sources; production has no demo source at all.
    const demoOn = this.reputation.demoAllowed && this.admin.integrationEnabled('demo_fixtures');
    const commOn = this.admin.integrationEnabled('community_reports');
    return async (/** @type {any[]} */ items) => this.reputation.lookup(items).map((r) => ({
      ...r, matches: r.matches.filter((m) => (m.source === 'demo' ? demoOn : commOn)),
    }));
  }

  /** @param {any[]} items */
  lookup(items) {
    if (!Array.isArray(items) || items.length > 20) throw new AppError(422, 'items_invalid', 'items');
    return this.repFn()(items);
  }

  /** @param {any} body */
  async run(body) {
    const kind = String(body?.kind ?? '');
    const input = body?.input;
    const ctx = { reputation: this.repFn(), config: this.admin.ruleConfig() };
    const str = (/** @type {any} */ v, max = 300) => { const s = String(v ?? ''); if (s.length > max) throw new AppError(422, 'input_long', 'input'); return s; };
    switch (kind) {
      case 'link': return checkLink(str(input, 2048), ctx);
      case 'phone': return checkPhone(str(input, 40), ctx);
      case 'username': return checkUsername(str(input, 80), ctx);
      case 'card':
        if (!validPreparedCard(input)) throw new AppError(422, 'card_prepared_required', 'card');
        return checkCard(input, ctx);
      case 'seller': {
        const i = input || {};
        if (i.note) throw new AppError(422, 'seller_note_local', 'note');
        if (i.card && !validPreparedCard(i.card)) throw new AppError(422, 'card_prepared_required', 'card');
        return checkSeller({ name: str(i.name, 60), username: str(i.username, 80), phone: str(i.phone, 40), link: str(i.link, 2048), card: i.card || null }, ctx);
      }
      default: throw new AppError(422, 'kind_invalid', 'kind');
    }
  }
}
