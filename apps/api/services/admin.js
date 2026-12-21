// @ts-check
/**
 * Admin Service: system statistics, risk rule config, integrations, audit log, error monitor, roles.
 * Every method is called only after the server checked the role (see requireRole in server.js),
 * and every change writes an audit row.
 */
import { AppError } from '../engine.js';
import { RULES } from '../../../packages/risk/core.js';

/**
 * Integration catalogue. Only the local reputation adapters are implemented here.
 * External providers must remain disabled until their actual adapter is implemented.
 * AI provider configuration is managed separately by the AI service.
 */
export const ADAPTERS = Object.freeze([
  { id: 'demo_fixtures', kind: 'local', env: null, note: 'integration_demo' },
  { id: 'community_reports', kind: 'local', env: null, note: 'integration_community' },
  { id: 'google_web_risk', kind: 'external', env: 'WEB_RISK_API_KEY', note: 'integration_web_risk' },
  { id: 'official_card_registry', kind: 'official', env: 'OFFICIAL_REGISTRY_URL', note: 'integration_official' },
  { id: 'ai_explanations', kind: 'external', env: 'AI_API_KEY', note: 'integration_ai' },
]);

export class Admin {
  /** @param {import('node:sqlite').DatabaseSync} db @param {{now?:()=>number, env?:Record<string,string|undefined>, mode?:'demo'|'production'}} [opt] */
  constructor(db, opt = {}) { this.db = db; this.now = opt.now ?? Date.now; this.env = opt.env ?? process.env; this.mode = opt.mode ?? 'demo'; }

  /** @param {string|null} actorId @param {string} action @param {string} [target] @param {any} [detail] */
  audit(actorId, action, target = '', detail = '') {
    this.db.prepare('INSERT INTO audit_logs (actorId, action, target, detail, at) VALUES (?,?,?,?,?)').run(actorId, action, target, typeof detail === 'string' ? detail : JSON.stringify(detail), this.now());
  }
  auditList() {
    return this.db.prepare('SELECT a.*, u.login FROM audit_logs a LEFT JOIN users u ON u.id = a.actorId ORDER BY a.at DESC LIMIT 200').all()
      .map((r) => ({ id: Number(r.id), actor: r.login ? String(r.login) : 'system', action: String(r.action), target: String(r.target), detail: String(r.detail), at: new Date(Number(r.at)).toISOString() }));
  }

  /** @param {string} route @param {string} code @param {number} status @param {string} corr */
  logError(route, code, status, corr) {
    this.db.prepare('INSERT INTO error_logs (route, code, status, correlationId, at) VALUES (?,?,?,?,?)').run(route.slice(0, 120), code.slice(0, 60), status, corr, this.now());
    this.db.prepare('DELETE FROM error_logs WHERE id NOT IN (SELECT id FROM error_logs ORDER BY id DESC LIMIT 500)').run();
  }
  errors() {
    return this.db.prepare('SELECT * FROM error_logs ORDER BY id DESC LIMIT 100').all()
      .map((r) => ({ route: String(r.route), code: String(r.code), status: Number(r.status), correlationId: String(r.correlationId || ''), at: new Date(Number(r.at)).toISOString() }));
  }

  stats() {
    const one = (/** @type {string} */ sql, ...a) => Number(/** @type {any} */ (this.db.prepare(sql).get(...a)).n);
    const since = this.now() - 7 * 86400_000;
    const byLevel = Object.fromEntries(['low', 'caution', 'high', 'unknown'].map((l) => [l, one('SELECT COUNT(*) AS n FROM scans WHERE level = ?', l)]));
    const byKind = Object.fromEntries(this.db.prepare('SELECT kind, COUNT(*) AS n FROM scans GROUP BY kind').all().map((r) => [String(r.kind), Number(r.n)]));
    const topRules = this.db.prepare('SELECT ruleId, COUNT(*) AS n FROM risk_signals GROUP BY ruleId ORDER BY n DESC LIMIT 8').all().map((r) => ({ id: String(r.ruleId), n: Number(r.n) }));
    return {
      users: one('SELECT COUNT(*) AS n FROM users'),
      usersByRole: Object.fromEntries(this.db.prepare('SELECT role, COUNT(*) AS n FROM users GROUP BY role').all().map((r) => [String(r.role), Number(r.n)])),
      scans: one('SELECT COUNT(*) AS n FROM scans'), scans7d: one('SELECT COUNT(*) AS n FROM scans WHERE at >= ?', since),
      byLevel, byKind, topRules,
      reports: Object.fromEntries(['pending', 'approved', 'rejected'].map((s) => [s, one('SELECT COUNT(*) AS n FROM reports WHERE status = ?', s)])),
      sessions: one('SELECT COUNT(*) AS n FROM purchase_sessions'),
      errors24h: one('SELECT COUNT(*) AS n FROM error_logs WHERE at >= ?', this.now() - 86400_000),
      fixtures: this.mode === 'demo' ? one('SELECT COUNT(*) AS n FROM demo_fixtures') : 0,
      dataMode: this.mode,
    };
  }

  // ---- risk rules
  ruleConfig() {
    /** @type {Record<string, {enabled:boolean, sev?:string}>} */
    const out = {};
    for (const r of this.db.prepare('SELECT * FROM risk_rules').all()) out[String(r.id)] = { enabled: !!r.enabled, ...(r.sev ? { sev: String(r.sev) } : {}) };
    return out;
  }
  rules() {
    const cfg = this.ruleConfig();
    return Object.entries(RULES).map(([id, r]) => ({ id, group: r.group, defaultSev: r.sev, enabled: cfg[id]?.enabled ?? true, sev: cfg[id]?.sev ?? r.sev }));
  }
  /** @param {string} actorId @param {string} id @param {any} b */
  setRule(actorId, id, b) {
    if (!(id in RULES)) throw new AppError(404, 'rule_not_found', 'rule');
    const enabled = b?.enabled === false ? 0 : 1;
    const sev = ['info', 'low', 'medium', 'high'].includes(b?.sev) ? b.sev : null;
    this.db.prepare('INSERT INTO risk_rules (id, enabled, sev, updatedAt, updatedBy) VALUES (?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET enabled=excluded.enabled, sev=excluded.sev, updatedAt=excluded.updatedAt, updatedBy=excluded.updatedBy')
      .run(id, enabled, sev, this.now(), actorId);
    this.audit(actorId, 'rule.update', id, { enabled: !!enabled, sev });
    return this.rules().find((r) => r.id === id);
  }

  // ---- integrations (no secrets stored or returned: only whether the env var exists)
  integrations() {
    const rows = Object.fromEntries(this.db.prepare('SELECT * FROM integrations').all().map((r) => [String(r.id), r]));
    return ADAPTERS.map((a) => {
      // MVP-003: the demo source does not exist in production, whatever the stored toggle says.
      const configured = a.id === 'demo_fixtures' && this.mode !== 'demo' ? false : a.env === null ? true : !!this.env[a.env];
      const available = configured && a.kind === 'local';
      const enabled = available && (rows[a.id] ? !!rows[a.id].enabled : true);
      return { id: a.id, kind: a.kind, env: a.env, configured, available, enabled, note: a.note };
    });
  }
  /** @param {string} actorId @param {string} id @param {any} b */
  setIntegration(actorId, id, b) {
    const a = ADAPTERS.find((x) => x.id === id);
    if (!a) throw new AppError(404, 'integration_not_found', 'integration');
    const want = b?.enabled === true;
    if (want && a.id === 'demo_fixtures' && this.mode !== 'demo') throw new AppError(409, 'demo_disabled', 'demo');
    if (want && a.env && !this.env[a.env]) throw new AppError(409, 'integration_not_configured', a.env);
    if (want && a.kind === 'official') throw new AppError(409, 'integration_requires_agreement', 'official');
    if (want && a.kind !== 'local') throw new AppError(409, 'integration_not_implemented', 'Adapter hali ishlamaydi.');
    this.db.prepare('INSERT INTO integrations (id, enabled, updatedAt, updatedBy) VALUES (?,?,?,?) ON CONFLICT(id) DO UPDATE SET enabled=excluded.enabled, updatedAt=excluded.updatedAt, updatedBy=excluded.updatedBy').run(id, want ? 1 : 0, this.now(), actorId);
    this.audit(actorId, 'integration.update', id, { enabled: want });
    return this.integrations().find((x) => x.id === id);
  }
  /** @param {string} id */
  integrationEnabled(id) { return !!this.integrations().find((x) => x.id === id)?.enabled; }

  // ---- users & roles
  users() {
    return this.db.prepare('SELECT id, login, name, role, createdAt FROM users ORDER BY createdAt DESC LIMIT 300').all()
      .map((u) => ({ login: String(u.login), name: String(u.name), role: String(u.role), createdAt: new Date(Number(u.createdAt)).toISOString() }));
  }
  /** @param {string} actorId @param {string} login @param {any} b */
  setRole(actorId, login, b) {
    const role = String(b?.role ?? '');
    if (!['user', 'moderator', 'admin'].includes(role)) throw new AppError(422, 'role_invalid', 'role');
    const u = /** @type {any} */ (this.db.prepare('SELECT id, role FROM users WHERE login = ?').get(String(login).toLowerCase()));
    if (!u) throw new AppError(404, 'user_not_found', 'user');
    if (u.id === actorId && role !== 'admin') throw new AppError(409, 'cannot_demote_self', 'self');
    this.db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, u.id);
    this.audit(actorId, 'user.role', login, { from: u.role, to: role });
    return { login, role };
  }
}
