// @ts-check
/**
 * Report Service (community reports + moderation), Notification Service and public Alerts.
 * A report never accuses anyone by itself: it is "pending" until a moderator reviews it, and even an
 * approved report is shown only as an unverified user report with a count — never names or texts.
 */
import { randomBytes } from 'node:crypto';
import { AppError } from '../engine.js';
import { validKey } from './reputation.js';
import { safeSummary } from './history.js';

export const INCIDENTS = ['fake_shop', 'prepayment', 'phishing_link', 'fake_support', 'card_request', 'fake_delivery', 'other'];
const TARGETS = ['card', 'domain', 'phone', 'username', 'other'];

/** Strip anything that looks like a full card number or a code. @param {any} s @param {number} max */
function clean(s, max) {
  return safeSummary(String(s ?? '').trim()).replace(/\b\d{4,8}\b(?=\s*(?:kod|code|код))/giu, '••••').slice(0, max);
}

/** MVP-001: keep at most the last 4 digits of a card; never a full number. @param {any} v */
export function maskCard(v) {
  const d = String(v ?? '').replace(/\D/g, '');
  return d.length >= 4 ? `•••• ${d.slice(-4)}` : '';
}

export class Community {
  /** @param {import('node:sqlite').DatabaseSync} db @param {{now?:()=>number}} [opt] */
  constructor(db, opt = {}) { this.db = db; this.now = opt.now ?? Date.now; }

  // ---- reports
  /** @param {string|null} userId @param {any} b */
  submit(userId, b) {
    const incident = String(b?.incident ?? '');
    const targetKind = String(b?.targetKind ?? 'other');
    if (!INCIDENTS.includes(incident)) throw new AppError(422, 'incident_invalid', 'incident');
    if (!TARGETS.includes(targetKind)) throw new AppError(422, 'target_invalid', 'target');
    const targetKey = targetKind === 'other' ? '' : String(b?.targetKey ?? '');
    if (targetKind !== 'other' && !validKey(targetKind, targetKey)) throw new AppError(422, 'target_key_invalid', 'targetKey');
    const description = clean(b?.description, 500);
    if (description.length < 10) throw new AppError(422, 'description_short', 'description');
    if (b?.consent !== true) throw new AppError(422, 'consent_required', 'consent');
    const display = targetKind === 'card' ? maskCard(b?.targetDisplay) : targetKey;
    const rid = `R-${randomBytes(8).toString('hex')}`;
    this.db.prepare('INSERT INTO reports (id, userId, incident, targetKind, targetKey, targetDisplay, description, evidence, createdAt) VALUES (?,?,?,?,?,?,?,?,?)')
      .run(rid, userId, incident, targetKind, targetKey, display, description, clean(b?.evidence, 300), this.now());
    if (userId) this.notify(userId, 'report_received', { id: rid });
    return { id: rid, status: 'pending' };
  }

  /** @param {any} r @param {boolean} [mod] moderator view includes the description */
  reportRow(r, mod = false) {
    const base = { id: String(r.id), incident: String(r.incident), targetKind: String(r.targetKind), targetDisplay: String(r.targetDisplay), status: String(r.status), reason: String(r.reason), createdAt: new Date(Number(r.createdAt)).toISOString(), moderatedAt: r.moderatedAt ? new Date(Number(r.moderatedAt)).toISOString() : null };
    return mod ? { ...base, description: String(r.description), evidence: String(r.evidence), fromAccount: !!r.userId } : { ...base, description: String(r.description) };
  }
  /** @param {string} userId */
  mine(userId) { return this.db.prepare('SELECT * FROM reports WHERE userId = ? ORDER BY createdAt DESC LIMIT 100').all(userId).map((r) => this.reportRow(r)); }
  /** @param {string} [status] */
  queue(status = 'pending') {
    const st = ['pending', 'approved', 'rejected'].includes(status) ? status : 'pending';
    return this.db.prepare('SELECT * FROM reports WHERE status = ? ORDER BY createdAt ASC LIMIT 200').all(st).map((r) => this.reportRow(r, true));
  }
  /** @param {string} moderatorId @param {string} rid @param {any} b */
  moderate(moderatorId, rid, b) {
    const decision = String(b?.decision ?? '');
    if (!['approved', 'rejected'].includes(decision)) throw new AppError(422, 'decision_invalid', 'decision');
    const r = /** @type {any} */ (this.db.prepare('SELECT * FROM reports WHERE id = ?').get(rid));
    if (!r) throw new AppError(404, 'report_not_found', 'report');
    const reason = String(b?.reason ?? '').trim().slice(0, 200);
    this.db.prepare('UPDATE reports SET status = ?, moderatorId = ?, moderatedAt = ?, reason = ? WHERE id = ?').run(decision, moderatorId, this.now(), reason, rid);
    if (r.userId) this.notify(String(r.userId), decision === 'approved' ? 'report_approved' : 'report_rejected', { id: rid });
    return this.reportRow(this.db.prepare('SELECT * FROM reports WHERE id = ?').get(rid), true);
  }

  // ---- notifications
  /** @param {string} userId @param {string} type @param {object} params */
  notify(userId, type, params) {
    this.db.prepare('INSERT INTO notifications (userId, type, params, createdAt) VALUES (?,?,?,?)').run(userId, type, JSON.stringify(params), this.now());
  }
  /** @param {string} userId */
  notifications(userId) {
    return this.db.prepare('SELECT * FROM notifications WHERE userId = ? ORDER BY createdAt DESC LIMIT 100').all(userId)
      .map((n) => ({ id: Number(n.id), type: String(n.type), params: JSON.parse(String(n.params)), read: !!n.readAt, at: new Date(Number(n.createdAt)).toISOString() }));
  }
  /** @param {string} userId */
  markRead(userId) { this.db.prepare('UPDATE notifications SET readAt = ? WHERE userId = ? AND readAt IS NULL').run(this.now(), userId); }

  // ---- public alerts
  alerts() {
    return this.db.prepare('SELECT * FROM alerts WHERE active = 1 ORDER BY createdAt DESC LIMIT 30').all()
      .map((a) => ({ id: String(a.id), level: String(a.level), title: String(a.title), body: String(a.body), lang: String(a.lang), at: new Date(Number(a.createdAt)).toISOString() }));
  }
  /** @param {string} adminId @param {any} b */
  addAlert(adminId, b) {
    const level = String(b?.level ?? 'info');
    const title = String(b?.title ?? '').trim().slice(0, 100);
    const body = String(b?.body ?? '').trim().slice(0, 600);
    const lang = ['all', 'uz', 'ru', 'en'].includes(b?.lang) ? b.lang : 'all';
    if (!['info', 'caution', 'high'].includes(level) || title.length < 3 || body.length < 10) throw new AppError(422, 'alert_invalid', 'alert');
    const aid = `A-${randomBytes(6).toString('hex')}`;
    this.db.prepare('INSERT INTO alerts (id, level, title, body, lang, createdBy, createdAt) VALUES (?,?,?,?,?,?,?)').run(aid, level, title, body, lang, adminId, this.now());
    return aid;
  }
  /** @param {string} aid */
  archiveAlert(aid) { return Number(this.db.prepare('UPDATE alerts SET active = 0 WHERE id = ?').run(aid).changes); }

  /** Built-in awareness alerts (general advice, not incident data). Seeded once. */
  seedAlerts() {
    const n = Number(/** @type {any} */ (this.db.prepare('SELECT COUNT(*) AS n FROM alerts').get()).n);
    if (n > 0) return;
    const at = this.now();
    const ins = this.db.prepare("INSERT INTO alerts (id, level, title, body, lang, createdBy, createdAt) VALUES (?,?,?,?,'all',NULL,?)");
    ins.run('A-seed-apk', 'high', 'alert_seed_apk_t', 'alert_seed_apk_b', at);
    ins.run('A-seed-code', 'high', 'alert_seed_code_t', 'alert_seed_code_b', at - 1000);
    ins.run('A-seed-prepay', 'caution', 'alert_seed_prepay_t', 'alert_seed_prepay_b', at - 2000);
  }
}
