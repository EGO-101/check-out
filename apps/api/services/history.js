// @ts-check
/**
 * History Service + Purchase Sessions for signed-in users.
 * A scan row keeps kind, level, score, the rule ids that fired and a short summary.
 * The summary is checked here too: any run of 8+ digits is masked before it is stored.
 */
import { randomBytes } from 'node:crypto';
import { maskPan } from './privacy.js';
import { AppError } from '../engine.js';
import { RULES } from '../../../packages/risk/core.js';
import { summarize, SCAN_KINDS } from '../../../packages/risk/summary.js';

export { SCAN_KINDS };

export const LEVELS = ['low', 'caution', 'high', 'unknown'];
const KEEP = 1000;
const id = (p) => `${p}-${randomBytes(8).toString('hex')}`;

/** Defense in depth: mask long digit runs (cards, accounts) and cap length. @param {any} s */
export function safeSummary(s) {
  return maskPan(String(s ?? '').replace(/[\u0000-\u001f]/g, ' ')).slice(0, 140);
}

export class History {
  /** @param {import('node:sqlite').DatabaseSync} db @param {{now?:()=>number, mode?:'demo'|'production'}} [opt] */
  constructor(db, opt = {}) { this.db = db; this.now = opt.now ?? Date.now; this.mode = opt.mode ?? 'demo'; }

  /** @param {string} userId @param {any} b */
  add(userId, b) {
    // MVP-003: a demo-flagged result never lands in a production account history.
    if (b?.demo && this.mode !== 'demo') throw new AppError(422, 'demo_in_production', 'demo');
    const kind = String(b?.kind ?? '');
    const level = String(b?.level ?? '');
    if (!SCAN_KINDS.includes(kind)) throw new AppError(422, 'kind_invalid', 'kind');
    if (!LEVELS.includes(level)) throw new AppError(422, 'level_invalid', 'level');
    const score = Math.max(0, Math.min(100, Math.round(Number(b?.score) || 0)));
    const rules = (Array.isArray(b?.signals) ? b.signals : []).slice(0, 30)
      .filter((s) => s && typeof s.id === 'string' && s.id in RULES && ['info', 'low', 'medium', 'high'].includes(s.sev));
    const sessionId = typeof b?.sessionId === 'string' && /^S-[0-9a-f]{16}$/.test(b.sessionId) ? b.sessionId : null;
    if (sessionId && !this.db.prepare('SELECT 1 FROM purchase_sessions WHERE id = ? AND userId = ?').get(sessionId, userId)) throw new AppError(404, 'session_not_found', 'session');
    const sid = id('C');
    const at = this.now();
    this.db.prepare('INSERT INTO scans (id, userId, kind, level, score, summary, sessionId, demo, at) VALUES (?,?,?,?,?,?,?,?,?)')
      .run(sid, userId, kind, level, score, safeSummary(b?.summary), sessionId, b?.demo ? 1 : 0, at);
    const ins = this.db.prepare('INSERT INTO risk_signals (scanId, ruleId, sev) VALUES (?,?,?)');
    for (const s of rules) ins.run(sid, s.id, s.sev);
    if (sessionId) {
      this.db.prepare("INSERT INTO session_events (sessionId, type, scanId, text, at) VALUES (?, 'scan', ?, '', ?)").run(sessionId, sid, at);
      this.db.prepare('UPDATE purchase_sessions SET updatedAt = ? WHERE id = ?').run(at, sessionId);
    }
    this.db.prepare('DELETE FROM scans WHERE userId = ? AND id NOT IN (SELECT id FROM scans WHERE userId = ? ORDER BY at DESC LIMIT ?)').run(userId, userId, KEEP);
    return this.get(userId, sid);
  }

  /** @param {any} r */
  row(r) {
    const sig = this.db.prepare('SELECT ruleId, sev FROM risk_signals WHERE scanId = ?').all(r.id).map((s) => ({ id: String(s.ruleId), sev: String(s.sev) }));
    return { id: String(r.id), kind: String(r.kind), level: String(r.level), score: Number(r.score), summary: String(r.summary), sessionId: r.sessionId ? String(r.sessionId) : null, demo: !!r.demo, at: new Date(Number(r.at)).toISOString(), signals: sig };
  }

  /** @param {string} userId @param {string} sid */
  get(userId, sid) {
    const r = this.db.prepare('SELECT * FROM scans WHERE id = ? AND userId = ?').get(sid, userId);
    if (!r) throw new AppError(404, 'scan_not_found', 'scan');
    return this.row(r);
  }

  /** @param {string} userId @param {{kind?:string, level?:string, q?:string, from?:string, to?:string, sort?:string}} [f] */
  list(userId, f = {}) {
    const where = ['userId = ?'];
    /** @type {(string|number)[]} */
    const args = [userId];
    if (f.kind && SCAN_KINDS.includes(f.kind)) { where.push('kind = ?'); args.push(f.kind); }
    if (f.level && LEVELS.includes(f.level)) { where.push('level = ?'); args.push(f.level); }
    if (f.q) { where.push('summary LIKE ?'); args.push(`%${String(f.q).slice(0, 60).replace(/[%_]/g, '')}%`); }
    if (f.from && /^\d{4}-\d{2}-\d{2}$/.test(f.from)) {
      const from = Date.parse(`${f.from}T00:00:00+05:00`);
      if (Number.isFinite(from)) { where.push('at >= ?'); args.push(from); }
    }
    if (f.to && /^\d{4}-\d{2}-\d{2}$/.test(f.to)) {
      const to = Date.parse(`${f.to}T00:00:00+05:00`);
      if (Number.isFinite(to)) { where.push('at < ?'); args.push(to + 86400_000); }
    }
    const order = f.sort === 'oldest' ? 'at ASC' : f.sort === 'score' ? 'score DESC, at DESC' : 'at DESC';
    return this.db.prepare(`SELECT * FROM scans WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT 300`).all(...args).map((r) => this.row(r));
  }

  /** @param {string} userId @param {string} sid */
  remove(userId, sid) { return Number(this.db.prepare('DELETE FROM scans WHERE id = ? AND userId = ?').run(sid, userId).changes); }
  /** @param {string} userId */
  clear(userId) { this.db.prepare('DELETE FROM scans WHERE userId = ?').run(userId); }

  /** Personal dashboard: counts from the user's own rows only. @param {string} userId */
  stats(userId) {
    const rows = this.db.prepare('SELECT kind, level, at FROM scans WHERE userId = ?').all(userId);
    const signals = Number(/** @type {any} */ (this.db.prepare("SELECT COUNT(*) AS n FROM risk_signals s JOIN scans c ON c.id = s.scanId WHERE c.userId = ? AND s.sev IN ('medium','high')").get(userId)).n);
    return summarize(rows.map((r) => ({ kind: String(r.kind), level: String(r.level), at: Number(r.at) })), signals, this.now());
  }

  // ---- purchase sessions
  /** @param {string} userId @param {any} b */
  createSession(userId, b) {
    const title = maskPan(String(b?.title ?? '').trim().replace(/\s+/g, ' '));
    if (title.length < 2 || title.length > 80) throw new AppError(422, 'title_invalid', 'title');
    const sid = id('S'); const at = this.now();
    this.db.prepare('INSERT INTO purchase_sessions (id, userId, title, createdAt, updatedAt) VALUES (?,?,?,?,?)').run(sid, userId, title, at, at);
    this.db.prepare("INSERT INTO session_events (sessionId, type, text, at) VALUES (?, 'created', '', ?)").run(sid, at);
    return this.session(userId, sid);
  }
  /** @param {string} userId */
  sessions(userId) {
    return this.db.prepare('SELECT * FROM purchase_sessions WHERE userId = ? ORDER BY updatedAt DESC LIMIT 100').all(userId).map((s) => this.sessionRow(s, false));
  }
  /** @param {any} s @param {boolean} full */
  sessionRow(s, full) {
    const scans = this.db.prepare('SELECT * FROM scans WHERE sessionId = ? ORDER BY at').all(s.id).map((r) => this.row(r));
    const base = { id: String(s.id), title: String(s.title), status: String(s.status), decision: String(s.decision), createdAt: new Date(Number(s.createdAt)).toISOString(), updatedAt: new Date(Number(s.updatedAt)).toISOString(), scanCount: scans.length, levels: scans.map((x) => x.level) };
    if (!full) return base;
    const events = this.db.prepare('SELECT type, scanId, text, at FROM session_events WHERE sessionId = ? ORDER BY at, id').all(s.id)
      .map((e) => ({ type: String(e.type), scanId: e.scanId ? String(e.scanId) : null, text: String(e.text), at: new Date(Number(e.at)).toISOString() }));
    return { ...base, scans, events };
  }
  /** @param {string} userId @param {string} sid */
  session(userId, sid) {
    const s = this.db.prepare('SELECT * FROM purchase_sessions WHERE id = ? AND userId = ?').get(sid, userId);
    if (!s) throw new AppError(404, 'session_not_found', 'session');
    return this.sessionRow(s, true);
  }
  /** @param {string} userId @param {string} sid @param {any} b */
  addNote(userId, sid, b) {
    this.session(userId, sid);
    const text = safeSummary(String(b?.text ?? '').trim()).slice(0, 140);
    if (!text) throw new AppError(422, 'note_empty', 'note');
    this.db.prepare("INSERT INTO session_events (sessionId, type, text, at) VALUES (?, 'note', ?, ?)").run(sid, text, this.now());
    this.db.prepare('UPDATE purchase_sessions SET updatedAt = ? WHERE id = ?').run(this.now(), sid);
    return this.session(userId, sid);
  }
  /** The user decides; CHECK-OUT only records it. @param {string} userId @param {string} sid @param {any} b */
  decide(userId, sid, b) {
    this.session(userId, sid);
    const d = String(b?.decision ?? '');
    if (!['paid', 'cancelled', 'postponed'].includes(d)) throw new AppError(422, 'decision_invalid', 'decision');
    this.db.prepare("UPDATE purchase_sessions SET decision = ?, status = CASE WHEN ? = 'postponed' THEN 'open' ELSE 'closed' END, updatedAt = ? WHERE id = ?").run(d, d, this.now(), sid);
    this.db.prepare("INSERT INTO session_events (sessionId, type, text, at) VALUES (?, 'decision', ?, ?)").run(sid, d, this.now());
    return this.session(userId, sid);
  }
  /** @param {string} userId @param {string} sid */
  removeSession(userId, sid) {
    // M08 policy: deleting a session deletes the checks stored in it (their signals cascade); other history stays.
    const n = Number(this.db.prepare('DELETE FROM purchase_sessions WHERE id = ? AND userId = ?').run(sid, userId).changes);
    if (n) this.db.prepare('DELETE FROM scans WHERE sessionId = ? AND userId = ?').run(sid, userId);
    return n;
  }
}
