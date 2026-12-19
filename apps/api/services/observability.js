// @ts-check
/**
 * MVP-028 — observability and budget alerts (TECHNICAL-SPEC §8.3).
 * In-memory per-minute buckets of HTTP traffic (no bodies, no IPs, no user ids — route templates only),
 * AI run health and budget from `ai_runs`, and alert rules with open/resolve state persisted in `alert_events`.
 * Alerts go to the structured log, the admin panel and, optionally, an HTTPS webhook (CHECKOUT_ALERT_WEBHOOK).
 */

const MIN = 60_000;

export const THRESHOLDS = Object.freeze({
  windowMin: 5,            // rules look at the last 5 minutes
  minRequests: 20,         // rates need enough traffic to mean something
  errorRate: 0.05,         // 5xx share → critical
  p95Ms: 2000,             // local API p95 target (spec: text/URL p95 ≤ 2 s); AI routes excluded
  spikeFactor: 5,          // last minute vs median of the previous 15
  spikeMin: 60,            // and at least this many requests in that minute
  aiFailures: 5,           // AI timeout/error/invalid runs in the window
  authFailures: 20,        // failed logins in the window
  rateLimited: 50,         // 429 answers in the window
  budgetWarn: 0.8,         // share of daily AI budget / global cap
});

/** @param {number[]} a @param {number} p */
export function percentile(a, p) {
  if (!a.length) return 0;
  const s = [...a].sort((x, y) => x - y);
  return s[Math.min(s.length - 1, Math.max(0, Math.ceil((p / 100) * s.length) - 1))];
}

/**
 * @typedef {{minute:number, n:number, s2:number, s4:number, s5:number, authFail:number, limited:number, lat:number[], routes:Map<string,{n:number, s5:number, lat:number[]}>}} Bucket
 * @typedef {{id:string, level:'warn'|'critical', value:number, threshold:number}} Firing
 */

export class Observability {
  /**
   * @param {import('node:sqlite').DatabaseSync} db
   * @param {{now?:()=>number, log?:(e:object)=>void, thresholds?:Partial<typeof THRESHOLDS>, ai?:{config:()=>any}, webhook?:string, fetchImpl?:typeof fetch, tokenBudget?:number}} [opt]
   */
  constructor(db, opt = {}) {
    this.db = db;
    this.now = opt.now ?? Date.now;
    this.log = opt.log ?? (() => {});
    this.t = { ...THRESHOLDS, ...(opt.thresholds || {}) };
    this.ai = opt.ai ?? null;
    this.tokenBudget = Math.max(0, Number(opt.tokenBudget) || 0);
    this.webhook = opt.webhook && /^https:\/\//.test(opt.webhook) ? opt.webhook : null;
    this.fetch = opt.fetchImpl ?? globalThis.fetch;
    /** @type {Bucket[]} */ this.buckets = [];
    /** @type {Map<string, {id:number, level:string}>} */ this.active = new Map();
    for (const r of /** @type {any[]} */ (db.prepare('SELECT id, rule, level FROM alert_events WHERE resolvedAt IS NULL').all())) this.active.set(String(r.rule), { id: Number(r.id), level: String(r.level) });
    this.timer = null;
  }

  /** Evaluate periodically even without traffic (so alerts resolve). @param {number} [everyMs] */
  start(everyMs = 15_000) { this.timer = setInterval(() => { try { this.evaluate(); } catch { /* db closed */ } }, everyMs); this.timer.unref?.(); return this; }
  stop() { if (this.timer) clearInterval(this.timer); this.timer = null; }

  /** @returns {Bucket} */
  bucket() {
    const m = Math.floor(this.now() / MIN);
    let b = this.buckets.at(-1);
    if (!b || b.minute !== m) {
      b = { minute: m, n: 0, s2: 0, s4: 0, s5: 0, authFail: 0, limited: 0, lat: [], routes: new Map() };
      this.buckets.push(b);
      while (this.buckets.length && this.buckets[0].minute < m - 60) this.buckets.shift();
    }
    return b;
  }

  /** One finished HTTP request. Static files are not counted. @param {{route:string, method:string, status:number, ms:number}} r */
  record(r) {
    if (!r.route.startsWith('/api/')) return;
    const b = this.bucket();
    b.n++;
    if (r.status >= 500) b.s5++; else if (r.status >= 400) b.s4++; else b.s2++;
    if (r.status === 401 && r.route === '/api/auth/login') b.authFail++;
    if (r.status === 429) b.limited++;
    // 4xx answers are grouped by status (unknown or unauthorised paths would otherwise let random URLs blow up the route table)
    const key = r.status >= 400 && r.status < 500 ? `${r.method} (${r.status})` : `${r.method} ${r.route}`;
    const rt = b.routes.get(key) || { n: 0, s5: 0, lat: [] };
    rt.n++; if (r.status >= 500) rt.s5++;
    if (rt.lat.length < 400) rt.lat.push(r.ms);
    b.routes.set(key, rt);
    if (!r.route.startsWith('/api/ai/') && b.lat.length < 2000) b.lat.push(r.ms);
  }

  /** @param {number} minutes */
  window(minutes) {
    const from = Math.floor(this.now() / MIN) - minutes + 1;
    return this.buckets.filter((b) => b.minute >= from);
  }

  /** Daily AI usage vs limits (requests and tokens). */
  budget() {
    const since = this.now() - 24 * 3600_000;
    const r = /** @type {any} */ (this.db.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(tokensIn + tokensOut), 0) AS tok FROM ai_runs WHERE at >= ? AND status <> 'blocked'").get(since));
    const c = this.ai?.config() ?? {};
    return { requests: Number(r.n), globalDailyLimit: Number(c.globalDailyLimit ?? 0), tokens: Number(r.tok), dailyTokenBudget: this.tokenBudget };
  }

  /** @returns {Firing[]} */
  rules() {
    const t = this.t; const w = this.window(t.windowMin);
    const n = w.reduce((a, b) => a + b.n, 0); const s5 = w.reduce((a, b) => a + b.s5, 0);
    /** @type {Firing[]} */ const out = [];
    if (n >= t.minRequests && s5 / n >= t.errorRate) out.push({ id: 'http_5xx', level: 'critical', value: +(s5 / n).toFixed(3), threshold: t.errorRate });
    const lat = w.flatMap((b) => b.lat);
    const p95 = percentile(lat, 95);
    if (lat.length >= t.minRequests && p95 > t.p95Ms) out.push({ id: 'latency_p95', level: 'warn', value: p95, threshold: t.p95Ms });
    const cur = this.window(1)[0]?.n ?? 0;
    const prev = this.window(16).slice(0, -1).map((b) => b.n);
    while (prev.length < 15) prev.unshift(0);
    const base = percentile(prev, 50);
    if (cur >= t.spikeMin && cur > t.spikeFactor * Math.max(1, base)) out.push({ id: 'traffic_spike', level: 'warn', value: cur, threshold: Math.max(t.spikeMin, t.spikeFactor * base) });
    const auth = w.reduce((a, b) => a + b.authFail, 0);
    if (auth >= t.authFailures) out.push({ id: 'auth_abuse', level: 'warn', value: auth, threshold: t.authFailures });
    const lim = w.reduce((a, b) => a + b.limited, 0);
    if (lim >= t.rateLimited) out.push({ id: 'rate_limited', level: 'warn', value: lim, threshold: t.rateLimited });
    const aiBad = Number(/** @type {any} */ (this.db.prepare("SELECT COUNT(*) AS n FROM ai_runs WHERE at >= ? AND status IN ('timeout','error','invalid')").get(this.now() - t.windowMin * MIN)).n);
    if (aiBad >= t.aiFailures) out.push({ id: 'ai_failures', level: 'warn', value: aiBad, threshold: t.aiFailures });
    const bud = this.budget();
    for (const [id, used, cap] of /** @type {const} */ ([['ai_global_cap', bud.requests, bud.globalDailyLimit], ['ai_token_budget', bud.tokens, bud.dailyTokenBudget]])) {
      if (!cap) continue;
      if (used >= cap) out.push({ id, level: 'critical', value: used, threshold: cap });
      else if (used >= cap * t.budgetWarn) out.push({ id, level: 'warn', value: used, threshold: Math.round(cap * t.budgetWarn) });
    }
    return out;
  }

  /** Open new alerts, escalate, resolve cleared ones. Returns the active set. */
  evaluate() {
    const firing = this.rules();
    const at = this.now();
    const ids = new Set(firing.map((f) => f.id));
    for (const f of firing) {
      const a = this.active.get(f.id);
      if (a && a.level === f.level) continue;
      if (a) this.close(f.id, at);
      const id = Number(this.db.prepare('INSERT INTO alert_events (rule, level, value, threshold, openedAt) VALUES (?,?,?,?,?)').run(f.id, f.level, f.value, f.threshold, at).lastInsertRowid);
      this.active.set(f.id, { id, level: f.level });
      this.log({ level: f.level === 'critical' ? 'error' : 'warn', event: 'alert.open', code: f.id, message: `${f.level} value=${f.value} threshold=${f.threshold}` });
      this.notify({ rule: f.id, level: f.level, value: f.value, threshold: f.threshold, state: 'open', at: new Date(at).toISOString() });
    }
    for (const rule of [...this.active.keys()]) if (!ids.has(rule)) {
      this.close(rule, at);
      this.log({ level: 'info', event: 'alert.resolve', code: rule });
      this.notify({ rule, state: 'resolved', at: new Date(at).toISOString() });
    }
    return firing;
  }

  /** @param {string} rule @param {number} at */
  close(rule, at) {
    const a = this.active.get(rule);
    if (a) this.db.prepare('UPDATE alert_events SET resolvedAt = ? WHERE id = ?').run(at, a.id);
    this.active.delete(rule);
  }

  /** Fire-and-forget; payload has rule names and numbers only. @param {object} payload */
  notify(payload) {
    if (!this.webhook || !this.fetch) return;
    this.fetch(this.webhook, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ service: 'check-out', ...payload }), signal: AbortSignal.timeout(5000) }).catch(() => {});
  }

  /** Admin snapshot. */
  snapshot() {
    const firing = this.evaluate();
    const w = this.window(this.t.windowMin);
    const n = w.reduce((a, b) => a + b.n, 0);
    const lat = w.flatMap((b) => b.lat);
    /** @type {Map<string,{n:number, s5:number, lat:number[]}>} */ const routes = new Map();
    for (const b of w) for (const [k, v] of b.routes) { const r = routes.get(k) || { n: 0, s5: 0, lat: [] }; r.n += v.n; r.s5 += v.s5; r.lat.push(...v.lat); routes.set(k, r); }
    const ai = /** @type {any[]} */ (this.db.prepare('SELECT status, COUNT(*) AS n FROM ai_runs WHERE at >= ? GROUP BY status').all(this.now() - this.t.windowMin * MIN));
    return {
      windowMin: this.t.windowMin,
      http: {
        requests: n, perMinute: +(n / this.t.windowMin).toFixed(1),
        status: { '2xx': w.reduce((a, b) => a + b.s2, 0), '4xx': w.reduce((a, b) => a + b.s4, 0), '5xx': w.reduce((a, b) => a + b.s5, 0) },
        p50: percentile(lat, 50), p95: percentile(lat, 95), p99: percentile(lat, 99),
        routes: [...routes].map(([route, r]) => ({ route, n: r.n, s5: r.s5, p95: percentile(r.lat, 95) })).sort((a, b) => b.n - a.n).slice(0, 12),
        perMinuteSeries: this.window(15).map((b) => ({ minute: new Date(b.minute * MIN).toISOString(), n: b.n, s5: b.s5 })),
      },
      ai: { window: Object.fromEntries(ai.map((r) => [String(r.status), Number(r.n)])), ...this.budget() },
      alerts: {
        active: firing,
        recent: /** @type {any[]} */ (this.db.prepare('SELECT rule, level, value, threshold, openedAt, resolvedAt FROM alert_events ORDER BY id DESC LIMIT 20').all())
          .map((r) => ({ rule: String(r.rule), level: String(r.level), value: Number(r.value), threshold: Number(r.threshold), openedAt: new Date(Number(r.openedAt)).toISOString(), resolvedAt: r.resolvedAt ? new Date(Number(r.resolvedAt)).toISOString() : null })),
      },
      thresholds: this.t,
      webhook: !!this.webhook,
      uptimeS: Math.round(process.uptime()),
    };
  }
}
