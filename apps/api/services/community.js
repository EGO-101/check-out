// @ts-check
/**
 * Report Service (community reports + moderation), Notification Service and public Alerts.
 * A report never accuses anyone by itself: it is "pending" until a moderator reviews it, and even an
 * approved report is shown only as an unverified user report with a count — never names or texts.
 */
import { randomBytes, createHash } from 'node:crypto';
import { AppError } from '../engine.js';
import { validKey } from './reputation.js';
import { maskPan, safeCardDisplay, cardKeysAllowed } from './privacy.js';

export const INCIDENTS = ['fake_shop', 'prepayment', 'phishing_link', 'fake_support', 'card_request', 'fake_delivery', 'other'];
const TARGETS = ['card', 'domain', 'phone', 'username', 'other'];

/** Strip anything that looks like a full card number or a code. @param {any} s @param {number} max */
function clean(s, max) {
  return maskPan(String(s ?? '').replace(/[\u0000-\u0008\u000b-\u001f]/g, ' ').trim()).replace(/\b\d{4,8}\b(?=\s*(?:kod|code|код))/giu, '••••').slice(0, max);
}

/** Report statuses (MVP-022). Open ones can still be decided; only appeal reopens a decision. */
export const REPORT_STATUSES = ['pending', 'review', 'approved', 'rejected', 'appealed', 'expired'];
const OPEN = ['pending', 'review', 'appealed'];
const DAY = 86400_000;
/** Pending reports nobody reviewed expire; approved ones age out so the signal is recalculated. */
export const REPORT_TTL = { pendingDays: 30, approvedDays: 365, appealDays: 30 };
/** More reports than this on one target within a day are flagged for the moderator (possible mass targeting). */
export const BURST = { perDay: 5 };

export class Community {
  /** @param {import('node:sqlite').DatabaseSync} db @param {{now?:()=>number, mode?:string}} [opt] */
  constructor(db, opt = {}) { this.db = db; this.now = opt.now ?? Date.now; this.mode = opt.mode ?? 'demo'; this.salt = this.#salt(); }

  /** Per-install random salt so reporter keys cannot be reversed from an IP list. */
  #salt() {
    try {
      const row = /** @type {any} */ (this.db.prepare("SELECT value FROM app_meta WHERE key = 'reporter_salt'").get());
      if (row) return String(row.value);
      const v = randomBytes(16).toString('hex');
      this.db.prepare("INSERT INTO app_meta (key, value, at) VALUES ('reporter_salt', ?, ?)").run(v, this.now());
      return v;
    } catch { return 'no-meta'; }
  }
  /** @param {string} s */
  #hash(s) { return createHash('sha256').update(`${this.salt}:${s}`).digest('hex'); }

  /** @param {string} rid @param {string|null} actorId @param {string} action @param {string} from @param {string} to @param {string} reason @param {number} version */
  #act(rid, actorId, action, from, to, reason, version) {
    this.db.prepare('INSERT INTO moderation_actions (reportId, actorId, action, fromStatus, toStatus, reason, version, at) VALUES (?,?,?,?,?,?,?,?)')
      .run(rid, actorId, action, from, to, reason, version, this.now());
  }

  // ---- reports
  /**
   * @param {string|null} userId
   * @param {any} b
   * @param {{ip?:string}} [ctx] the caller's address, only as a salted hash for anonymous duplicate control
   */
  submit(userId, b, ctx = {}) {
    const incident = String(b?.incident ?? '');
    const targetKind = String(b?.targetKind ?? 'other');
    if (!INCIDENTS.includes(incident)) throw new AppError(422, 'incident_invalid', 'incident');
    if (!TARGETS.includes(targetKind)) throw new AppError(422, 'target_invalid', 'target');
    // MVP-002: outside demo a card report keeps no key at all — only the masked display (first4/last4)
    const keyless = targetKind === 'other' || (targetKind === 'card' && !cardKeysAllowed(this.mode));
    const targetKey = keyless ? '' : String(b?.targetKey ?? '');
    if (!keyless && !validKey(targetKind, targetKey)) throw new AppError(422, 'target_key_invalid', 'targetKey');
    if (targetKind === 'card' && !safeCardDisplay(b?.targetDisplay)) throw new AppError(422, 'target_display_invalid', 'targetDisplay');
    const description = clean(b?.description, 500);
    if (description.length < 10) throw new AppError(422, 'description_short', 'description');
    if (b?.consent !== true) throw new AppError(422, 'consent_required', 'consent');
    const evidence = clean(b?.evidence, 300);
    // MVP-022: one reporter, one open report per target. Accounts are keyed by id, anonymous by salted IP.
    const reporterKey = this.#hash(userId ? `u:${userId}` : `ip:${ctx.ip || 'local'}`);
    const subject = targetKind === 'other' ? `other:${description.toLowerCase().replace(/\s+/g, ' ')}` : targetKey ? `${targetKind}:${targetKey}` : `${targetKind}:${safeCardDisplay(b?.targetDisplay)}`;
    const fingerprint = this.#hash(`${reporterKey}|${subject}`);
    const dup = /** @type {any} */ (this.db.prepare(`SELECT id, status FROM reports WHERE fingerprint = ? AND status IN ('pending','review','approved','appealed') LIMIT 1`).get(fingerprint));
    if (dup) throw Object.assign(new AppError(409, 'report_duplicate', 'Bu obyekt bo‘yicha shikoyatingiz allaqachon ko‘rib chiqilmoqda.'), { existing: { id: String(dup.id), status: String(dup.status) } });
    const evidenceKey = evidence.length >= 10 ? this.#hash(`ev:${evidence.toLowerCase().replace(/\s+/g, ' ')}`) : '';
    // MVP-001: the server never trusts a client display for cards — only the canonical masked shape survives.
    const display = targetKind === 'card' ? safeCardDisplay(b?.targetDisplay) : maskPan(targetKey);
    const rid = `R-${randomBytes(8).toString('hex')}`;
    const at = this.now();
    this.db.prepare('INSERT INTO reports (id, userId, incident, targetKind, targetKey, targetDisplay, description, evidence, createdAt, reporterKey, fingerprint, evidenceKey, updatedAt) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)')
      .run(rid, userId, incident, targetKind, targetKey, display, description, evidence, at, reporterKey, fingerprint, evidenceKey, at);
    this.#act(rid, userId, 'submit', '', 'pending', '', 1);
    if (userId) this.notify(userId, 'report_received', { id: rid });
    return { id: rid, status: 'pending' };
  }

  /** Moderator hints: other reports on the same target, reused evidence, bursts. Never shown publicly. @param {any} r */
  #flags(r) {
    const flags = [];
    let sameTarget = 0;
    if (r.targetKind !== 'other') {
      sameTarget = Number(/** @type {any} */ (this.db.prepare('SELECT COUNT(*) AS n FROM reports WHERE targetKind = ? AND targetKey = ? AND id != ?').get(r.targetKind, r.targetKey, r.id)).n);
      const burst = Number(/** @type {any} */ (this.db.prepare('SELECT COUNT(*) AS n FROM reports WHERE targetKind = ? AND targetKey = ? AND createdAt >= ?').get(r.targetKind, r.targetKey, Number(r.createdAt) - DAY)).n);
      if (burst > BURST.perDay) flags.push('burst');
    }
    if (r.evidenceKey && Number(/** @type {any} */ (this.db.prepare('SELECT COUNT(*) AS n FROM reports WHERE evidenceKey = ? AND reporterKey != ?').get(r.evidenceKey, r.reporterKey)).n) > 0) flags.push('evidence_reused');
    return { sameTarget, flags };
  }

  /** @param {any} r @param {boolean} [mod] moderator view includes the description */
  reportRow(r, mod = false) {
    const base = { id: String(r.id), incident: String(r.incident), targetKind: String(r.targetKind), targetDisplay: maskPan(r.targetDisplay), status: String(r.status), reason: String(r.reason), createdAt: new Date(Number(r.createdAt)).toISOString(), moderatedAt: r.moderatedAt ? new Date(Number(r.moderatedAt)).toISOString() : null, version: Number(r.version ?? 1), canAppeal: this.#canAppeal(r) };
    if (!mod) return { ...base, description: maskPan(r.description) };
    return { ...base, description: maskPan(r.description), evidence: maskPan(r.evidence), fromAccount: !!r.userId, appealText: maskPan(r.appealText ?? ''), ...this.#flags(r) };
  }
  /** @param {any} r */
  #canAppeal(r) { return r.status === 'rejected' && !!r.userId && !r.appealAt && this.now() - Number(r.moderatedAt || 0) <= REPORT_TTL.appealDays * DAY; }

  /** @param {string} userId */
  mine(userId) { return this.db.prepare('SELECT * FROM reports WHERE userId = ? ORDER BY createdAt DESC LIMIT 100').all(userId).map((r) => this.reportRow(r)); }
  /** @param {string} [status] 'pending' lists every open report (pending, in review, appealed) */
  queue(status = 'pending') {
    const st = REPORT_STATUSES.includes(status) ? status : 'pending';
    const list = st === 'pending' ? OPEN : [st];
    return this.db.prepare(`SELECT * FROM reports WHERE status IN (${list.map(() => '?').join(',')}) ORDER BY createdAt ASC LIMIT 200`).all(...list).map((r) => this.reportRow(r, true));
  }
  /** @param {string} rid */
  history(rid) {
    return this.db.prepare('SELECT m.*, u.login FROM moderation_actions m LEFT JOIN users u ON u.id = m.actorId WHERE reportId = ? ORDER BY m.id').all(rid)
      .map((a) => ({ action: String(a.action), from: String(a.fromStatus), to: String(a.toStatus), actor: a.login ? String(a.login) : (a.actorId ? 'user' : 'system'), reason: String(a.reason), version: Number(a.version), at: new Date(Number(a.at)).toISOString() }));
  }

  /**
   * Decide a report. Concurrency: the UPDATE only succeeds while the report is still open and at the
   * version the moderator saw, so two moderators acting at once produce exactly one outcome (the other
   * gets 409 report_conflict). Decisions: review (claim) · approved · rejected · reopen (approved → appealed,
   * on an objection from the reported party; needs a reason).
   * @param {string} moderatorId @param {string} rid @param {any} b
   */
  moderate(moderatorId, rid, b) {
    const decision = String(b?.decision ?? '');
    if (!['review', 'approved', 'rejected', 'reopen'].includes(decision)) throw new AppError(422, 'decision_invalid', 'decision');
    const r = /** @type {any} */ (this.db.prepare('SELECT * FROM reports WHERE id = ?').get(rid));
    if (!r) throw new AppError(404, 'report_not_found', 'report');
    const reason = String(b?.reason ?? '').trim().slice(0, 200);
    const version = b?.expectedVersion === undefined ? Number(r.version) : Number(b.expectedVersion);
    if (!Number.isInteger(version)) throw new AppError(422, 'version_invalid', 'expectedVersion');
    if (version !== Number(r.version)) throw new AppError(409, 'report_conflict', 'Shikoyatni boshqa moderator o‘zgartirdi. Ro‘yxatni yangilang.');
    let from = OPEN; let to = decision;
    if (decision === 'review') from = ['pending'];
    if (decision === 'reopen') { from = ['approved']; to = 'appealed'; if (reason.length < 3) throw new AppError(422, 'reason_required', 'reason'); }
    if (!from.includes(String(r.status))) throw new AppError(409, r.status === 'expired' ? 'report_expired' : 'report_closed', String(r.status));
    // An appeal is decided by someone other than the moderator who made the first decision.
    if (r.status === 'appealed' && ['approved', 'rejected'].includes(decision) && r.moderatorId === moderatorId) throw new AppError(409, 'appeal_needs_other_moderator', 'moderator');
    const at = this.now();
    const final = ['approved', 'rejected'].includes(decision);
    const res = this.db.prepare(`UPDATE reports SET status = ?, version = version + 1, updatedAt = ?,
        moderatorId = CASE WHEN ? THEN ? ELSE moderatorId END, moderatedAt = CASE WHEN ? THEN ? ELSE moderatedAt END,
        reason = CASE WHEN ? THEN ? ELSE reason END, reviewerId = CASE WHEN ? = 'review' THEN ? ELSE reviewerId END
      WHERE id = ? AND version = ? AND status IN (${from.map(() => '?').join(',')})`)
      .run(to, at, final ? 1 : 0, moderatorId, final ? 1 : 0, at, final || decision === 'reopen' ? 1 : 0, reason, decision, moderatorId, rid, version, ...from);
    if (Number(res.changes) !== 1) throw new AppError(409, 'report_conflict', 'Shikoyatni boshqa moderator o‘zgartirdi. Ro‘yxatni yangilang.');
    this.#act(rid, moderatorId, decision, String(r.status), to, reason, version + 1);
    if (r.userId && final) this.notify(String(r.userId), decision === 'approved' ? 'report_approved' : 'report_rejected', { id: rid });
    return this.reportRow(this.db.prepare('SELECT * FROM reports WHERE id = ?').get(rid), true);
  }

  /** The reporter contests a rejection once, within the appeal window. @param {string} userId @param {string} rid @param {any} b */
  appeal(userId, rid, b) {
    const r = /** @type {any} */ (this.db.prepare('SELECT * FROM reports WHERE id = ? AND userId = ?').get(rid, userId));
    if (!r) throw new AppError(404, 'report_not_found', 'report');
    if (!this.#canAppeal(r)) throw new AppError(409, r.appealAt ? 'appeal_used' : 'appeal_not_allowed', String(r.status));
    const text = clean(b?.text, 500);
    if (text.length < 10) throw new AppError(422, 'appeal_short', 'text');
    const at = this.now();
    const res = this.db.prepare("UPDATE reports SET status = 'appealed', appealText = ?, appealAt = ?, version = version + 1, updatedAt = ? WHERE id = ? AND status = 'rejected' AND appealAt IS NULL").run(text, at, at, rid);
    if (Number(res.changes) !== 1) throw new AppError(409, 'appeal_used', 'appeal');
    this.#act(rid, userId, 'appeal', 'rejected', 'appealed', '', Number(r.version) + 1);
    return this.reportRow(this.db.prepare('SELECT * FROM reports WHERE id = ?').get(rid));
  }

  // ---- owner objections (stage 3): "my shop / card / number was reported by mistake"
  /**
   * Anyone may object for a target they own; it goes to the moderator queue. Accepting it reopens
   * every approved report on that target through the normal MVP-022 "reopen" path (no parallel system).
   * @param {string|null} userId @param {any} b
   */
  objection(userId, b) {
    const targetKind = String(b?.targetKind ?? '');
    const targetKey = String(b?.targetKey ?? '');
    if (targetKind === 'card' && !cardKeysAllowed(this.mode)) throw new AppError(422, 'card_lookup_closed', 'Karta bo‘yicha reputatsiya real rejimda yopiq.');
    if (!['card', 'domain', 'phone', 'username'].includes(targetKind) || !validKey(targetKind, targetKey)) throw new AppError(422, 'target_key_invalid', 'targetKey');
    const text = clean(b?.text, 600);
    if (text.length < 20) throw new AppError(422, 'objection_short', 'text');
    if (b?.consent !== true) throw new AppError(422, 'consent_required', 'consent');
    const open = this.db.prepare("SELECT id FROM report_objections WHERE targetKind = ? AND targetKey = ? AND status = 'open'").get(targetKind, targetKey);
    if (open) throw new AppError(409, 'objection_open', 'Bu obyekt bo‘yicha e’tiroz allaqachon ko‘rib chiqilmoqda.');
    const id = `O-${randomBytes(8).toString('hex')}`;
    const display = targetKind === 'card' ? safeCardDisplay(b?.targetDisplay) : maskPan(targetKey);
    const now = this.now();
    this.db.prepare('INSERT INTO report_objections (id, userId, targetKind, targetKey, targetDisplay, text, createdAt, updatedAt) VALUES (?,?,?,?,?,?,?,?)').run(id, userId, targetKind, targetKey, display, text, now, now);
    if (userId) this.notify(userId, 'objection_received', { id });
    return { id, status: 'open', approvedReports: this.#approvedCount(targetKind, targetKey) };
  }
  /** @param {string} kind @param {string} key */
  #approvedCount(kind, key) { return Number(/** @type {any} */ (this.db.prepare("SELECT COUNT(*) AS n FROM reports WHERE targetKind = ? AND targetKey = ? AND status = 'approved'").get(kind, key)).n); }
  /** @param {any} o @param {boolean} [mod] */
  #objRow(o, mod = false) {
    const base = { id: String(o.id), targetKind: String(o.targetKind), targetDisplay: maskPan(o.targetDisplay), status: String(o.status), decision: String(o.decision), createdAt: new Date(Number(o.createdAt)).toISOString() };
    return mod ? { ...base, text: maskPan(o.text), approvedReports: this.#approvedCount(o.targetKind, o.targetKey) } : base;
  }
  /** @param {string} userId */
  myObjections(userId) { return this.db.prepare('SELECT * FROM report_objections WHERE userId = ? ORDER BY createdAt DESC LIMIT 50').all(userId).map((o) => this.#objRow(o)); }
  objections() { return this.db.prepare("SELECT * FROM report_objections WHERE status = 'open' ORDER BY createdAt LIMIT 200").all().map((o) => this.#objRow(o, true)); }
  /**
   * @param {string} moderatorId @param {string} id @param {any} b {decision:'accept'|'dismiss', reason}
   */
  decideObjection(moderatorId, id, b) {
    const o = /** @type {any} */ (this.db.prepare('SELECT * FROM report_objections WHERE id = ?').get(id));
    if (!o) throw new AppError(404, 'objection_not_found', 'objection');
    if (o.status !== 'open') throw new AppError(409, 'objection_closed', o.status);
    const decision = String(b?.decision ?? '');
    const reason = String(b?.reason ?? '').trim().slice(0, 200);
    if (!['accept', 'dismiss'].includes(decision)) throw new AppError(422, 'decision_invalid', 'decision');
    if (reason.length < 3) throw new AppError(422, 'reason_required', 'reason');
    const res = this.db.prepare("UPDATE report_objections SET status = ?, decidedBy = ?, decision = ?, updatedAt = ? WHERE id = ? AND status = 'open'").run(decision === 'accept' ? 'accepted' : 'dismissed', moderatorId, reason, this.now(), id);
    if (Number(res.changes) !== 1) throw new AppError(409, 'objection_closed', 'closed');
    let reopened = 0;
    if (decision === 'accept') {
      for (const r of /** @type {any[]} */ (this.db.prepare("SELECT id, version FROM reports WHERE targetKind = ? AND targetKey = ? AND status = 'approved'").all(o.targetKind, o.targetKey))) {
        this.moderate(moderatorId, String(r.id), { decision: 'reopen', reason: `egasi e’tirozi: ${reason}`, expectedVersion: Number(r.version) });
        reopened++;
      }
    }
    if (o.userId) this.notify(String(o.userId), decision === 'accept' ? 'objection_accepted' : 'objection_dismissed', { id });
    return { ...this.#objRow(this.db.prepare('SELECT * FROM report_objections WHERE id = ?').get(id), true), reopened };
  }

  /** Age out stale reports (run at start and periodically). Returns how many changed. */
  expire() {
    const now = this.now();
    let n = 0;
    for (const [status, days] of /** @type {const} */ ([['pending', REPORT_TTL.pendingDays], ['review', REPORT_TTL.pendingDays], ['approved', REPORT_TTL.approvedDays]])) {
      const col = status === 'approved' ? 'COALESCE(moderatedAt, createdAt)' : 'updatedAt';
      const rows = this.db.prepare(`SELECT id, version FROM reports WHERE status = ? AND ${col} < ?`).all(status, now - days * DAY);
      for (const r of rows) {
        const ch = Number(this.db.prepare("UPDATE reports SET status = 'expired', version = version + 1, updatedAt = ? WHERE id = ? AND status = ? AND version = ?").run(now, r.id, status, r.version).changes);
        if (ch) { this.#act(String(r.id), null, 'expire', status, 'expired', '', Number(r.version) + 1); n++; }
      }
    }
    return n;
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
