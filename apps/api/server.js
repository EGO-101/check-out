// @ts-check
/**
 * CHECK-OUT local demo server. Loopback only. Same origin for web + API.
 * No external network calls. Synthetic data only.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID, createHash, timingSafeEqual } from 'node:crypto';
import { openDb, MIGRATIONS } from './db.js';
import { Engine, AppError, SCENARIOS } from './engine.js';
import { TelegramAdapter, PaymentAdapter } from './adapters.js';
import { Accounts, readUserCookie, setUserCookie, clearUserCookie } from './accounts.js';
import { Reputation, validKey } from './services/reputation.js';
import { History } from './services/history.js';
import { Community } from './services/community.js';
import { Admin } from './services/admin.js';
import { ScanService } from './services/scan.js';
import { AiAnalysis } from './services/ai-analysis.js';
import { Observability } from './services/observability.js';
import { cardKeysAllowed } from './services/privacy.js';
import { MockProvider } from './services/ai-providers/mock.js';
import { providerFromEnv } from './services/ai-providers/hosted.js';
import { resolveDataMode, sealDataMode } from './services/data-mode.js';
import { PayService } from './services/pay/pay.js';
import { Partners } from './services/partners.js';
import { SimPayProvider } from './services/pay/sim-provider.js';

const here = path.dirname(fileURLToPath(import.meta.url));
// MVP-029: what is running — commit (Render sets RENDER_GIT_COMMIT) and the newest schema migration — for rollback checks.
const RELEASE = String(process.env.CHECKOUT_RELEASE || process.env.RENDER_GIT_COMMIT || '').slice(0, 12) || null;
const SCHEMA = MIGRATIONS.at(-1)?.id ?? null;

/** Fields allowed in logs. Bodies, cookies, query strings and ids are never logged. */
const LOG_FIELDS = ['ts', 'level', 'event', 'route', 'method', 'status', 'ms', 'correlationId', 'code', 'message', 'port', 'webRoot'];
export function safeLog(entry, sink = (/** @type {string} */ l) => process.stdout.write(l + '\n')) {
  /** @type {Record<string, unknown>} */ const out = { ts: new Date().toISOString() };
  for (const k of LOG_FIELDS) if (k in entry) out[k] = entry[k];
  sink(JSON.stringify(out));
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.wasm': 'application/wasm', '.gz': 'application/gzip', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.md': 'text/markdown; charset=utf-8', '.webp': 'image/webp', '.jpg': 'image/jpeg' };
const CSP = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src 'self'; img-src 'self' data: blob:; media-src 'self'; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'; manifest-src 'self'";
MIME['.webmanifest'] = 'application/manifest+json; charset=utf-8';
MIME['.mp4'] = 'video/mp4';
MIME['.woff2'] = 'font/woff2';

/**
 * @param {{observability?:any, port?:number, host?:string, dataDir?:string, webRoot?:string, log?:(e:object)=>void, realNow?:()=>number, quiet?:boolean, rateLimit?:{limit:number, windowMs:number}, authRateLimit?:{limit:number, windowMs:number}, scanRateLimit?:{limit:number, windowMs:number}, reportRateLimit?:{limit:number, windowMs:number}, aiRateLimit?:{limit:number, windowMs:number}, aiProvider?:any, requireStaffMfa?:boolean, allowPublic?:boolean, publicOrigin?:string, dataMode?:'demo'|'production'}} [opt]
 */
export async function startServer(opt = {}) {
  const host = opt.host ?? process.env.CHECKOUT_HOST ?? '127.0.0.1';
  // Public binding only on purpose (Docker / reverse proxy): CHECKOUT_ALLOW_PUBLIC=1 and a public origin.
  const allowPublic = opt.allowPublic ?? process.env.CHECKOUT_ALLOW_PUBLIC === '1';
  if (!['127.0.0.1', '::1', 'localhost'].includes(host) && !allowPublic) throw new Error('Faqat loopback manzil (127.0.0.1) ruxsat etilgan.');
  // Render.com sets RENDER_EXTERNAL_URL (https://<service>.onrender.com); an explicit origin always wins.
  const publicOrigin = opt.publicOrigin ?? process.env.CHECKOUT_PUBLIC_ORIGIN ?? String(process.env.RENDER_EXTERNAL_URL || '').replace(/\/+$/, '');
  if (allowPublic && !['127.0.0.1', '::1', 'localhost'].includes(host) && !/^https?:\/\/[^/]+$/.test(publicOrigin)) throw new Error('CHECKOUT_PUBLIC_ORIGIN kerak (masalan https://checkout.example.uz).');
  if (process.env.CHECKOUT_PAYMENT_PROVIDER && process.env.CHECKOUT_PAYMENT_PROVIDER !== 'simulator') {
    throw new Error('Real to‘lov provayderi yopiq (NO-GO). Faqat simulator ishlaydi.');
  }
  // MVP-003: demo and production data never share a file (see services/data-mode.js).
  const dataMode = resolveDataMode(opt.dataMode);
  const isDemo = dataMode === 'demo';
  const dataDir = opt.dataDir ?? (process.env.CHECKOUT_DATA_DIR || path.join(here, '..', '..', '.data'));
  fs.mkdirSync(dataDir, { recursive: true });
  const webRoot = opt.webRoot ?? resolveWebRoot();
  const log = opt.log ?? ((e) => { if (!opt.quiet) safeLog(e); });
  const db = openDb(path.join(dataDir, 'checkout.db'));
  try { sealDataMode(db, dataMode); } catch (e) { db.close(); throw e; }
  const telegram = new TelegramAdapter(db);
  const payment = new PaymentAdapter(path.join(dataDir, 'sim-partner.db'));
  const engine = new Engine({ db, telegram, payment, log, realNow: opt.realNow });
  const accounts = new Accounts(db, { secure: publicOrigin.startsWith('https://'), dataDir });
  // MVP-004: staff need an MFA-verified session. On by default for public deployments; opt-in locally.
  const requireStaffMfa = opt.requireStaffMfa ?? (allowPublic || process.env.CHECKOUT_REQUIRE_STAFF_MFA === '1');
  const reputation = new Reputation(db, { mode: dataMode });
  const history = new History(db, { mode: dataMode });
  const community = new Community(db, { mode: dataMode });
  const admin = new Admin(db, { mode: dataMode });
  const scans = new ScanService({ reputation, admin });
  // AI provider: explicit option (tests) → env (real provider) → mock only when CHECKOUT_AI_PROVIDER=mock → none (LOCAL mode).
  const configuredAi = opt.aiProvider !== undefined ? opt.aiProvider : (providerFromEnv() ?? (process.env.CHECKOUT_AI_PROVIDER === 'mock' ? new MockProvider() : null));
  const aiProvider = !isDemo && configuredAi?.id === 'mock' ? null : configuredAi;
  const ai = new AiAnalysis(db, { provider: aiProvider, log });
  // MVP-028: metrics + alerts; optional HTTPS webhook and daily token budget come only from the environment.
  const obs = new Observability(db, { log, ai, webhook: process.env.CHECKOUT_ALERT_WEBHOOK, tokenBudget: Number(process.env.CHECKOUT_AI_DAILY_TOKENS) || 0, ...(opt.observability || {}) });
  if (!opt.observability?.manual) obs.start();
  // M15 CHECK-OUT Pay v1: sandbox provider only; the service refuses to work outside the demo data mode.
  const paySim = new SimPayProvider(db, { secret: process.env.CHECKOUT_PAYSIM_SECRET });
  const pay = new PayService(db, { provider: paySim, mode: dataMode });
  const partners = new Partners(db);
  const aiLimiter = createRateLimiter(opt.aiRateLimit ?? { limit: 20, windowMs: 60_000 });
  reputation.seed();
  community.seedAlerts();
  community.expire();
  if (isDemo) pay.reconcile(); // operations left open by a crash or a lost response
  // MVP-004: the env bootstrap is a local convenience only. It never runs on a public deployment
  // (use the CLI: npm run make-admin) and never once an admin exists, so a restart cannot re-promote.
  const bootAdmin = process.env.CHECKOUT_ADMIN_LOGIN;
  if (bootAdmin && !allowPublic) {
    const hasAdmin = Number(/** @type {any} */ (db.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'admin'").get()).n) > 0;
    if (!hasAdmin && db.prepare("UPDATE users SET role = 'admin' WHERE login = ?").run(bootAdmin.toLowerCase()).changes) {
      db.prepare('INSERT INTO audit_logs (actorId, action, target, detail, at) VALUES (NULL, ?, ?, ?, ?)').run('user.role', bootAdmin.toLowerCase(), JSON.stringify({ to: 'admin', via: 'env-bootstrap' }), Date.now());
    }
  }
  engine.cleanupExpired();
  accounts.cleanup();
  await engine.recover();
  const cleanup = setInterval(() => { engine.cleanupExpired(); accounts.cleanup(); community.expire(); if (isDemo) { try { pay.reconcile(); } catch { /* next tick */ } } }, 10 * 60_000);
  cleanup.unref();

  let origin = '';
  const limiter = createRateLimiter(opt.rateLimit ?? { limit: 600, windowMs: 60_000 });
  const authLimiter = createRateLimiter(opt.authRateLimit ?? { limit: 20, windowMs: 60_000 });
  const scanLimiter = createRateLimiter(opt.scanRateLimit ?? { limit: 120, windowMs: 60_000 });
  const reportLimiter = createRateLimiter(opt.reportRateLimit ?? { limit: 10, windowMs: 10 * 60_000 });
  /** @param {ReturnType<typeof createRateLimiter>} l @param {http.IncomingMessage} req @param {http.ServerResponse} res */
  const limit = (l, req, res) => {
    const w = l.take(req.socket.remoteAddress || 'local');
    if (w > 0) { res.setHeader('Retry-After', String(w)); throw new AppError(429, 'rate_limited', `So‘rovlar juda ko‘p. ${w} soniyadan keyin qayta urinib ko‘ring.`, true); }
  };
  const server = http.createServer((req, res) => {
    const t0 = Date.now();
    const corr = randomUUID();
    handle(req, res, corr).catch((e) => {
      const err = e instanceof AppError ? e : new AppError(500, 'internal', 'Ichki xato. Qayta urinib ko‘ring.', true);
      if (!(e instanceof AppError)) log({ level: 'error', event: 'unhandled', correlationId: corr, message: String(e?.code || 'error') });
      if (err.status >= 500) { try { admin.logError(routeTemplate(req.url || ''), err.code, err.status, corr); } catch { /* db closed */ } }
      if (/** @type {any} */ (err).retryAfter && !res.headersSent) res.setHeader('Retry-After', String(/** @type {any} */ (err).retryAfter));
      sendJson(res, err.status, { code: err.code, message: err.message, correlationId: corr, retryable: err.retryable });
    }).finally(() => {
      const route = routeTemplate(req.url || ''); const ms = Date.now() - t0;
      log({ level: 'info', event: 'http', method: req.method, route, status: res.statusCode, ms, correlationId: corr });
      try { obs.record({ route, method: String(req.method), status: res.statusCode, ms }); } catch { /* metrics never break a request */ }
    });
  });

  /** @param {http.IncomingMessage} req @param {http.ServerResponse} res @param {string} corr */
  async function handle(req, res, corr) {
    const url = new URL(req.url || '/', 'http://local');
    const p = url.pathname;
    if (!p.startsWith('/api/')) return serveStatic(res, webRoot, p);
    if (p === '/api/health') return sendJson(res, 200, { ok: true, demo: isDemo, dataMode, version: '1.0.0', release: RELEASE, schema: SCHEMA, uptimeS: Math.round(process.uptime()) });
    const wait = limiter.take(req.socket.remoteAddress || 'local');
    if (wait > 0) {
      res.setHeader('Retry-After', String(wait));
      throw new AppError(429, 'rate_limited', `So‘rovlar juda ko‘p. ${wait} soniyadan keyin qayta urinib ko‘ring.`, true);
    }

    const method = req.method || 'GET';
    // Partner → server events: no cookie, no Origin; authenticity is the HMAC over the raw body.
    if (p === '/api/pay/v1/providers/sim/webhook' && method === 'POST') {
      const raw = await readRaw(req);
      const r = pay.webhook(/** @type {any} */ (req.headers), raw);
      if (r.status === 401) log({ level: 'warn', event: 'pay.webhook.bad_signature', correlationId: corr });
      return sendJson(res, r.status, { result: r.result });
    }
    const mutating = method !== 'GET' && method !== 'HEAD';
    if (mutating) checkOrigin(req, origin);
    const body = mutating ? await readJson(req) : null;

    if (p.startsWith('/api/pay/v1/') || p === '/api/me/deals') return handlePay(req, res, p, method, body);
    if (p.startsWith('/api/auth/') || p.startsWith('/api/me')) return handleAccount(req, res, p, method, body, url);
    if (p.startsWith('/api/admin/')) return handleAdmin(req, res, p, method, body, url);
    if (PLATFORM_ROUTES.has(p)) return handlePlatform(req, res, p, method, body);
    // MVP-003: the Classic simulator (demo sessions, sample deals) is a demo-only namespace.
    if (!isDemo) throw new AppError(403, 'demo_disabled', 'Bu muhitda demo va Classic simulyator o‘chirilgan.');

    if (p === '/api/demo/session' && method === 'POST') {
      const s = engine.createSession();
      setCookie(res, s.id);
      return sendJson(res, 201, { csrfToken: s.csrf, session: engine.publicSession(engine.getSession(s.id)) });
    }
    const session = engine.getSession(readCookie(req));
    if (!session && p === '/api/demo/session' && method === 'GET') return sendJson(res, 200, { csrfToken: null, session: null });
    if (!session) throw new AppError(401, 'no_session', 'Demo sessiyasi yo‘q yoki muddati tugagan. “Yangi demo” ni bosing.');
    if (mutating) checkCsrf(req, session.csrf);
    if (p === '/api/demo/session' && method === 'GET') return sendJson(res, 200, { csrfToken: session.csrf, session: engine.publicSession(session) });

    // idempotency for mutating calls
    const idemKey = mutating ? String(req.headers['idempotency-key'] || '') : '';
    const digest = mutating ? createHash('sha256').update(`${method} ${p} ${JSON.stringify(body ?? {})}`).digest('hex') : '';
    if (idemKey) {
      if (!/^[A-Za-z0-9_-]{8,80}$/.test(idemKey)) throw new AppError(422, 'idempotency_key_invalid', 'Idempotency-Key noto‘g‘ri.');
      const prev = /** @type {any} */ (db.prepare('SELECT * FROM idempotency WHERE sessionId = ? AND key = ?').get(session.id, idemKey));
      if (prev) {
        if (prev.digest !== digest) throw new AppError(409, 'idempotency_conflict', 'Bu kalit boshqa so‘rov tanasi bilan ishlatilgan.');
        res.setHeader('Idempotent-Replay', 'true');
        return sendRaw(res, Number(prev.status), String(prev.body));
      }
    }
    const reply = async (/** @type {number} */ status, /** @type {unknown} */ data) => {
      const text = JSON.stringify(data);
      if (idemKey) db.prepare('INSERT OR IGNORE INTO idempotency (sessionId, key, digest, status, body, at) VALUES (?,?,?,?,?,?)').run(session.id, idemKey, digest, status, text, Date.now());
      return sendRaw(res, status, text);
    };

    let m;
    if (p === '/api/demo/reset' && method === 'POST') return reply(200, { session: engine.publicSession(engine.resetSession(session)) });
    if (p === '/api/demo/role' && method === 'POST') { engine.setRole(session, body?.role); return reply(200, { session: engine.publicSession(engine.getSession(session.id)) }); }
    if (p === '/api/demo/evidence' && method === 'GET') return sendJson(res, 200, { deals: engine.evidence(session) });
    if (p === '/api/demo/scenarios' && method === 'GET') return sendJson(res, 200, { scenarios: SCENARIOS });
    if ((m = p.match(/^\/api\/demo\/scenarios\/([a-z]+:[a-z_+0-9]+)$/)) && method === 'POST') return reply(200, { session: await engine.scenario(session, decodeURIComponent(m[1]), corr) });
    if (p === '/api/deals' && method === 'POST') return reply(201, engine.createDeal(session, body, corr));
    if (p === '/api/deals' && method === 'GET') return sendJson(res, 200, { deals: engine.publicSession(session).deals });
    if ((m = p.match(/^\/api\/deals\/(D-[a-f0-9]{12})$/)) && method === 'GET') return sendJson(res, 200, engine.view(session, m[1]));
    if ((m = p.match(/^\/api\/deals\/(D-[a-f0-9]{12})\/accept$/)) && method === 'POST') { engine.accept(session, m[1], body, corr); await engine.runWorker(); return reply(200, engine.view(session, m[1])); }
    if ((m = p.match(/^\/api\/deals\/(D-[a-f0-9]{12})\/cancel$/)) && method === 'POST') return reply(200, engine.cancel(session, m[1], corr));
    if ((m = p.match(/^\/api\/deals\/(D-[a-f0-9]{12})\/revise$/)) && method === 'POST') return reply(201, engine.revise(session, m[1], body, corr));
    if ((m = p.match(/^\/api\/deals\/(D-[a-f0-9]{12})\/recheck$/)) && method === 'POST') { const v = engine.recheck(session, m[1], 'party', corr); await engine.runWorker(); return reply(200, engine.view(session, v.id)); }
    if ((m = p.match(/^\/api\/deals\/(D-[a-f0-9]{12})\/disputes$/)) && method === 'POST') return reply(201, engine.openDispute(session, m[1], body, corr));
    if ((m = p.match(/^\/api\/disputes\/(N-[a-f0-9]{10})\/resolve$/)) && method === 'POST') return reply(200, engine.resolve(session, m[1], body, corr));
    if ((m = p.match(/^\/api\/operator\/deals\/(D-[a-f0-9]{12})\/review$/)) && method === 'POST') return reply(200, engine.resolve(session, m[1], body, corr));
    throw new AppError(404, 'not_found', 'Manzil topilmadi.');
  }

  /** CHECK-OUT Pay v1: signed-in participants only (cookie + CSRF); roles are checked per deal. */
  async function handlePay(req, res, p, method, body) {
    const s = accounts.session(readUserCookie(req));
    if (!s) throw new AppError(401, 'signed_out', 'Hisobga kiring.');
    if (method !== 'GET') checkCsrf(req, s.csrf);
    const u = s.userId;
    let m;
    if (p === '/api/me/deals' && method === 'GET') return sendJson(res, 200, { deals: isDemo ? pay.list(u) : [] });
    if (p === '/api/pay/v1/deals' && method === 'POST') return sendJson(res, 201, pay.create(u, body));
    if (p === '/api/pay/v1/join' && method === 'POST') return sendJson(res, 200, { deal: pay.join(u, body) });
    if ((m = p.match(/^\/api\/pay\/v1\/sim\/(SIM-[0-9a-f]{16})\/pay$/)) && method === 'POST') {
      // The sandbox "bank app": the buyer approves inside the partner flow, the partner sends a signed event.
      const d = db.prepare('SELECT id, buyerId FROM pay_deals WHERE providerRef = ?').get(m[1]);
      if (!isDemo || !d || d.buyerId !== u) throw new AppError(404, 'not_found', 'Manzil topilmadi.');
      const ev = paySim.payByBuyer(m[1]);
      if (!ev) throw new AppError(409, 'payment_not_pending', 'payment');
      const r = pay.webhook(ev.headers, ev.raw);
      return sendJson(res, 200, { result: r.result, deal: pay.view(u, String(d.id)) });
    }
    if (!(m = p.match(/^\/api\/pay\/v1\/deals\/(P-[0-9a-f]{12})(\/[a-z-]+(?:\/N-[0-9a-f]{12}\/appeal)?)?$/))) throw new AppError(404, 'not_found', 'Manzil topilmadi.');
    const [, id, act = ''] = m;
    if (method === 'GET' && (act === '' || act === '/status')) { if (isDemo) pay.reconcile(); return sendJson(res, 200, { deal: pay.view(u, id) }); }
    if (method !== 'POST') throw new AppError(405, 'method_not_allowed', 'Bu amal qo‘llab-quvvatlanmaydi.');
    if (act === '/invite') return sendJson(res, 200, { invite: pay.invite(u, id) });
    if (act === '/accept') return sendJson(res, 200, { deal: pay.accept(u, id, body) });
    if (act === '/revise') return sendJson(res, 200, { deal: pay.revise(u, id, body) });
    if (act === '/payment-intent') return sendJson(res, 200, pay.paymentIntent(u, id));
    if (act === '/delivery') return sendJson(res, 200, { deal: pay.delivery(u, id, body) });
    if (act === '/confirm-receipt') {
      // step-up: the buyer re-enters the password before money moves
      await accounts.verify(s.user, body?.password);
      return sendJson(res, 200, { deal: pay.confirmReceipt(u, id, body) });
    }
    if (act === '/disputes') return sendJson(res, 201, pay.dispute(u, id, body));
    if ((m = act.match(/^\/disputes\/(N-[0-9a-f]{12})\/appeal$/))) return sendJson(res, 200, pay.appeal(u, id, m[1], body));
    if (act === '/cancel') return sendJson(res, 200, { deal: pay.cancel(u, id) });
    throw new AppError(404, 'not_found', 'Manzil topilmadi.');
  }

  /** Public platform routes: work without an account. Mutations are guarded by the Origin check. */
  async function handlePlatform(req, res, p, method, body) {
    if (p === '/api/config' && method === 'GET') {
      return sendJson(res, 200, { privacy: { cardLookup: cardKeysAllowed(dataMode) }, rules: admin.ruleConfig(), sources: { demo: admin.integrationEnabled('demo_fixtures'), community: admin.integrationEnabled('community_reports') }, version: '1.0.0', demo: isDemo, dataMode });
    }
    if (p === '/api/scan' && method === 'POST') { limit(scanLimiter, req, res); return sendJson(res, 200, { result: await scans.run(body) }); }
    if (p === '/api/reputation' && method === 'POST') { limit(scanLimiter, req, res); return sendJson(res, 200, { results: await scans.lookup(body?.items) }); }
    if (p === '/api/alerts' && method === 'GET') return sendJson(res, 200, { alerts: community.alerts() });
    if (p === '/api/ai/status' && method === 'GET') return sendJson(res, 200, { ai: ai.status() });
    if (p === '/api/ai/analyse' && method === 'POST') {
      limit(aiLimiter, req, res);
      const s = accounts.session(readUserCookie(req));
      if (s) checkCsrf(req, s.csrf);
      // MVP-024: a signed-in user who chose "never" in the Privacy Center is never sent to a provider.
      const pref = s ? JSON.parse(String(s.user?.settings || '{}')).aiConsent : undefined;
      if (pref === 'never') throw new AppError(403, 'ai_disabled_by_user', 'AI tahlili Maxfiylik markazida o‘chirilgan.');
      // Standing consent (on-premise only): a signed-in user must have chosen "auto"; for a device the
      // switch lives in the browser, exactly like per-request consent does.
      return sendJson(res, 200, { ai: await ai.analyse(body, { userId: s ? s.userId : null, ip: req.socket.remoteAddress || 'local', standing: s ? pref === 'auto' : true }) });
    }
    if ((p === '/api/reports/objection' || p === '/api/partners/request') && method === 'POST') {
      limit(reportLimiter, req, res);
      const s = accounts.session(readUserCookie(req));
      if (s) checkCsrf(req, s.csrf);
      if (p === '/api/partners/request') return sendJson(res, 201, { request: partners.request(body) });
      return sendJson(res, 201, { objection: community.objection(s ? s.userId : null, body) });
    }
    if (p === '/api/reports' && method === 'POST') {
      limit(reportLimiter, req, res);
      const s = accounts.session(readUserCookie(req));
      if (s) checkCsrf(req, s.csrf);
      return sendJson(res, 201, { report: community.submit(s ? s.userId : null, body, { ip: req.socket.remoteAddress || 'local' }) });
    }
    throw new AppError(405, 'method_not_allowed', 'Bu amal qo‘llab-quvvatlanmaydi.');
  }

  /** Admin routes: role checked on the server for every call; every change is audited. */
  async function handleAdmin(req, res, p, method, body, url) {
    const s = accounts.session(readUserCookie(req));
    if (!s) throw new AppError(401, 'signed_out', 'Hisobga kiring.');
    const role = String(s.user.role || 'user');
    const need = (/** @type {'moderator'|'admin'} */ r) => {
      const ok = r === 'moderator' ? ['moderator', 'admin'].includes(role) : role === 'admin';
      if (!ok) { admin.audit(s.userId, 'denied', p); throw new AppError(403, 'forbidden', 'Bu bo‘lim uchun ruxsat yo‘q.'); }
    };
    if (method !== 'GET') checkCsrf(req, s.csrf);
    let m;
    if (p === '/api/admin/me' && method === 'GET') return sendJson(res, 200, { role, mfa: s.mfa, mfaRequired: requireStaffMfa });
    if (requireStaffMfa && ['moderator', 'admin'].includes(role) && !s.mfa) { admin.audit(s.userId, 'denied.mfa', p); throw new AppError(403, 'mfa_required', 'Bu bo‘lim uchun MFA bilan kiring.'); }
    if (p === '/api/admin/reports' && method === 'GET') { need('moderator'); return sendJson(res, 200, { reports: community.queue(url.searchParams.get('status') || 'pending') }); }
    if ((m = p.match(/^\/api\/admin\/reports\/(R-[0-9a-f]{16})$/)) && method === 'POST') {
      need('moderator');
      const r = community.moderate(s.userId, m[1], body);
      admin.audit(s.userId, `report.${r.status}`, m[1]);
      return sendJson(res, 200, { report: r });
    }
    if ((m = p.match(/^\/api\/admin\/reports\/(R-[0-9a-f]{16})\/history$/)) && method === 'GET') { need('moderator'); return sendJson(res, 200, { history: community.history(m[1]) }); }
    if (p === '/api/admin/objections' && method === 'GET') { need('moderator'); return sendJson(res, 200, { objections: community.objections() }); }
    if ((m = p.match(/^\/api\/admin\/objections\/(O-[0-9a-f]{16})$/)) && method === 'POST') { need('moderator'); const r = community.decideObjection(s.userId, m[1], body); admin.audit(s.userId, `objection.${r.status}`, m[1]); return sendJson(res, 200, { objection: r }); }
    need('admin');
    if (p === '/api/admin/stats' && method === 'GET') return sendJson(res, 200, { stats: admin.stats() });
    if (p === '/api/admin/rules' && method === 'GET') return sendJson(res, 200, { rules: admin.rules() });
    if ((m = p.match(/^\/api\/admin\/rules\/([a-z_]+)$/)) && method === 'PUT') return sendJson(res, 200, { rule: admin.setRule(s.userId, m[1], body) });
    if (p === '/api/admin/integrations' && method === 'GET') return sendJson(res, 200, { integrations: admin.integrations() });
    if ((m = p.match(/^\/api\/admin\/integrations\/([a-z_]+)$/)) && method === 'PUT') return sendJson(res, 200, { integration: admin.setIntegration(s.userId, m[1], body) });
    if (p === '/api/admin/fixtures' && method === 'GET') return sendJson(res, 200, { fixtures: reputation.listFixtures() });
    if (p === '/api/admin/fixtures' && method === 'POST') {
      const kind = String(body?.kind ?? ''); const key = String(body?.key ?? '');
      if (!['card', 'domain', 'phone', 'username'].includes(kind) || !validKey(kind, key)) throw new AppError(422, 'fixture_invalid', 'fixture');
      const display = String(body?.display ?? key).replace(/(?:\d[\s-]?){8,}/g, '•••• ••••').slice(0, 40);
      reputation.addFixture({ kind, key, display, label: String(body?.label || 'demo_custom').slice(0, 40) });
      admin.audit(s.userId, 'fixture.add', `${kind}:${display}`);
      return sendJson(res, 201, { fixtures: reputation.listFixtures() });
    }
    if ((m = p.match(/^\/api\/admin\/fixtures\/(\d+)$/)) && method === 'DELETE') { reputation.removeFixture(Number(m[1])); admin.audit(s.userId, 'fixture.remove', m[1]); return sendJson(res, 200, { fixtures: reputation.listFixtures() }); }
    if (p === '/api/admin/alerts' && method === 'POST') { const id = community.addAlert(s.userId, body); admin.audit(s.userId, 'alert.add', id); return sendJson(res, 201, { alerts: community.alerts() }); }
    if ((m = p.match(/^\/api\/admin\/alerts\/(A-[0-9a-z-]+)$/)) && method === 'DELETE') { community.archiveAlert(m[1]); admin.audit(s.userId, 'alert.archive', m[1]); return sendJson(res, 200, { alerts: community.alerts() }); }
    if (p === '/api/admin/ai/config' && method === 'GET') return sendJson(res, 200, { config: ai.config(), status: ai.status() });
    if (p === '/api/admin/ai/config' && method === 'PUT') { const c = ai.saveConfig(s.userId, body); admin.audit(s.userId, 'ai.config', JSON.stringify(c).slice(0, 200)); return sendJson(res, 200, { config: c, status: ai.status() }); }
    if (p === '/api/admin/ai/prompts' && method === 'GET') return sendJson(res, 200, { prompts: ai.prompts() });
    if ((m = p.match(/^\/api\/admin\/ai\/prompts\/(\d+\.\d+\.\d+)\/(approve|revoke)$/)) && method === 'POST') { const r = ai.review(s.userId, m[1], m[2] === 'approve' ? 'approved' : 'revoked', String(body?.note ?? '')); admin.audit(s.userId, `ai.prompt.${m[2]}`, m[1], { note: String(body?.note ?? '').slice(0, 200) }); return sendJson(res, 200, { prompts: r }); }
    if (p === '/api/admin/ai/config/rollback' && method === 'POST') { const from = ai.activePrompt(); const c = ai.rollback(s.userId); admin.audit(s.userId, 'ai.rollback', '', { promptFrom: from, promptTo: ai.activePrompt() }); return sendJson(res, 200, { config: c, status: ai.status() }); }
    if (p === '/api/admin/ai/metrics' && method === 'GET') return sendJson(res, 200, { metrics: ai.metrics() });
    if (p === '/api/admin/observability' && method === 'GET') return sendJson(res, 200, { observability: obs.snapshot() });
    if (p === '/api/admin/pay/v1/disputes' && method === 'GET') return sendJson(res, 200, { disputes: isDemo ? pay.disputes() : [] });
    if ((m = p.match(/^\/api\/admin\/pay\/v1\/disputes\/(N-[0-9a-f]{12})\/(propose|approve|reject)$/)) && method === 'POST') {
      const r = m[2] === 'propose' ? pay.propose(s.userId, m[1], body) : m[2] === 'approve' ? pay.approve(s.userId, m[1], body) : pay.reject(s.userId, m[1], body);
      admin.audit(s.userId, `pay.dispute.${m[2]}`, m[1], { decision: body?.decision ?? '' });
      return sendJson(res, 200, r);
    }
    if (p === '/api/admin/partners' && method === 'GET') return sendJson(res, 200, { requests: partners.list() });
    if (p === '/api/admin/audit' && method === 'GET') return sendJson(res, 200, { audit: admin.auditList() });
    if (p === '/api/admin/errors' && method === 'GET') return sendJson(res, 200, { errors: admin.errors() });
    if (p === '/api/admin/users' && method === 'GET') return sendJson(res, 200, { users: admin.users() });
    if ((m = p.match(/^\/api\/admin\/users\/([a-z0-9_.]{3,32})\/role$/)) && method === 'PUT') return sendJson(res, 200, { user: admin.setRole(s.userId, m[1], body) });
    throw new AppError(404, 'not_found', 'Manzil topilmadi.');
  }

  /** Account routes. Register and sign in are guarded by the Origin check; the rest also by CSRF. */
  async function handleAccount(req, res, p, method, body, url) {
    // Stricter budget for password guesses, per address, on top of the per-account lock.
    if ((p === '/api/auth/login' || p === '/api/auth/register' || p === '/api/auth/recover') && method === 'POST') {
      const w = authLimiter.take(req.socket.remoteAddress || 'local');
      if (w > 0) { res.setHeader('Retry-After', String(w)); throw new AppError(429, 'rate_limited', `Juda ko‘p urinish. ${w} soniyadan keyin qayta urinib ko‘ring.`, true); }
      if (p.endsWith('recover')) {
        // MVP-024: forgotten password via a one-time recovery code; every other session is revoked.
        const r = await accounts.recover(body);
        admin.audit(r.userId, 'account.recovered', '');
        setUserCookie(res, r.token, accounts.secure);
        return sendJson(res, 200, { user: r.user, csrfToken: r.csrf });
      }
      const s = p.endsWith('register') ? await accounts.register(body) : await accounts.login(body);
      setUserCookie(res, s.token, accounts.secure);
      return sendJson(res, p.endsWith('register') ? 201 : 200, { user: s.user, csrfToken: s.csrf });
    }
    const s = accounts.session(readUserCookie(req));
    if (p === '/api/auth/me' && method === 'GET') return sendJson(res, 200, s ? { user: accounts.publicUser(s.user), csrfToken: s.csrf } : { user: null, csrfToken: null });
    if (!s) throw new AppError(401, 'signed_out', 'Hisobga kiring.');
    if (method !== 'GET') checkCsrf(req, s.csrf);
    if (p === '/api/auth/logout' && method === 'POST') { accounts.logout(s.idHash); clearUserCookie(res, accounts.secure); return sendJson(res, 200, { ok: true }); }
    if (p === '/api/auth/mfa/setup' && method === 'POST') return sendJson(res, 200, await accounts.mfaSetup(s.userId, body));
    if (p === '/api/auth/mfa/enable' && method === 'POST') return sendJson(res, 200, { user: accounts.mfaEnable(s.userId, s.idHash, body) });
    if (p === '/api/auth/mfa/disable' && method === 'POST') return sendJson(res, 200, { user: await accounts.mfaDisable(s.userId, body) });
    if (p === '/api/auth/recovery-codes' && method === 'GET') return sendJson(res, 200, { recovery: accounts.recoveryStatus(s.userId) });
    if (p === '/api/auth/recovery-codes' && method === 'POST') { const r = await accounts.recoveryCodes(s.userId, body); admin.audit(s.userId, 'account.recovery_codes', ''); return sendJson(res, 200, { recovery: r }); }
    if (p === '/api/auth/logout-others' && method === 'POST') return sendJson(res, 200, { revoked: accounts.logoutOthers(s.userId, s.idHash) });
    if (p === '/api/auth/password' && method === 'POST') {
      const n = await accounts.changePassword(s.userId, body, s.mfa);
      setUserCookie(res, n.token, accounts.secure);
      return sendJson(res, 200, { user: n.user, csrfToken: n.csrf });
    }
    if (p === '/api/me/checks' && method === 'GET') return sendJson(res, 200, { checks: accounts.checks(s.userId) });
    if (p === '/api/me/checks' && method === 'POST') return sendJson(res, 201, { checks: accounts.addCheck(s.userId, body) });
    if (p === '/api/me/checks' && method === 'DELETE') { accounts.clearChecks(s.userId); return sendJson(res, 200, { checks: [] }); }
    if (p === '/api/me/settings' && method === 'PUT') return sendJson(res, 200, { user: accounts.saveSettings(s.userId, body) });
    if (p === '/api/me' && method === 'DELETE') { await accounts.deleteAccount(s.userId, body); clearUserCookie(res, accounts.secure); return sendJson(res, 200, { ok: true }); }
    let m;
    if (p === '/api/me/scans' && method === 'GET') return sendJson(res, 200, { scans: history.list(s.userId, { kind: url.searchParams.get('kind') || '', level: url.searchParams.get('level') || '', q: url.searchParams.get('q') || '', from: url.searchParams.get('from') || '', to: url.searchParams.get('to') || '', sort: url.searchParams.get('sort') || '' }) });
    if (p === '/api/me/scans' && method === 'POST') { limit(scanLimiter, req, res); return sendJson(res, 201, { scan: history.add(s.userId, body) }); }
    if (p === '/api/me/scans' && method === 'DELETE') { history.clear(s.userId); return sendJson(res, 200, { scans: [] }); }
    if ((m = p.match(/^\/api\/me\/scans\/(C-[0-9a-f]{16})$/)) && method === 'DELETE') { history.remove(s.userId, m[1]); return sendJson(res, 200, { ok: true }); }
    if (p === '/api/me/stats' && method === 'GET') return sendJson(res, 200, { stats: history.stats(s.userId) });
    if (p === '/api/me/sessions' && method === 'GET') return sendJson(res, 200, { sessions: history.sessions(s.userId) });
    if (p === '/api/me/sessions' && method === 'POST') return sendJson(res, 201, { session: history.createSession(s.userId, body) });
    if ((m = p.match(/^\/api\/me\/sessions\/(S-[0-9a-f]{16})$/)) && method === 'GET') return sendJson(res, 200, { session: history.session(s.userId, m[1]) });
    if ((m = p.match(/^\/api\/me\/sessions\/(S-[0-9a-f]{16})$/)) && method === 'DELETE') { history.removeSession(s.userId, m[1]); return sendJson(res, 200, { ok: true }); }
    if ((m = p.match(/^\/api\/me\/sessions\/(S-[0-9a-f]{16})\/notes$/)) && method === 'POST') return sendJson(res, 200, { session: history.addNote(s.userId, m[1], body) });
    if ((m = p.match(/^\/api\/me\/sessions\/(S-[0-9a-f]{16})\/decision$/)) && method === 'POST') return sendJson(res, 200, { session: history.decide(s.userId, m[1], body) });
    if (p === '/api/me/reports' && method === 'GET') return sendJson(res, 200, { reports: community.mine(s.userId) });
    if (p === '/api/me/objections' && method === 'GET') return sendJson(res, 200, { objections: community.myObjections(s.userId) });
    if ((m = p.match(/^\/api\/me\/reports\/(R-[0-9a-f]{16})\/appeal$/)) && method === 'POST') return sendJson(res, 200, { report: community.appeal(s.userId, m[1], body) });
    if (p === '/api/me/notifications' && method === 'GET') return sendJson(res, 200, { notifications: community.notifications(s.userId) });
    if (p === '/api/me/notifications/read' && method === 'POST') { community.markRead(s.userId); return sendJson(res, 200, { ok: true }); }
    if (p === '/api/me/export' && method === 'GET') {
      return sendJson(res, 200, { exportedAt: new Date().toISOString(), user: accounts.publicUser(s.user), scans: history.list(s.userId), sessions: history.sessions(s.userId).map((x) => history.session(s.userId, x.id)), reports: community.mine(s.userId), notifications: community.notifications(s.userId), recovery: accounts.recoveryStatus(s.userId) });
    }
    throw new AppError(404, 'not_found', 'Manzil topilmadi.');
  }

  // Slow or stuck clients cannot hold connections open forever.
  server.requestTimeout = 30_000;
  server.headersTimeout = 15_000;
  server.keepAliveTimeout = 5_000;
  const port = await listen(server, host, opt.port ?? 5178);
  origin = `http://${host === '::1' ? '[::1]' : host}:${port}`;
  log({ level: 'info', event: 'listening', port, webRoot: path.basename(webRoot) });
  if (publicOrigin) origin = publicOrigin;
  return {
    port, origin, engine, db, payment, accounts, admin, reputation, ai, dataMode, community, pay, paySim,
    close: () => new Promise((r) => { clearInterval(cleanup); obs.stop(); server.closeAllConnections?.(); server.close(() => { db.close(); payment.close(); r(undefined); }); }),
  };
}

/**
 * Fixed-window limiter per client address for /api requests.
 * take() returns 0 when allowed, otherwise seconds until the window resets.
 * @param {{limit:number, windowMs:number, now?:()=>number}} cfg
 */
export function createRateLimiter({ limit, windowMs, now = Date.now }) {
  /** @type {Map<string, {start:number, count:number}>} */
  const hits = new Map();
  return {
    take(key) {
      const t = now();
      let w = hits.get(key);
      if (!w || t - w.start >= windowMs) {
        if (hits.size > 10_000) hits.clear();
        w = { start: t, count: 0 };
        hits.set(key, w);
      }
      w.count++;
      return w.count > limit ? Math.max(1, Math.ceil((w.start + windowMs - t) / 1000)) : 0;
    },
  };
}

function resolveWebRoot() {
  const dist = path.join(here, '..', '..', 'dist', 'web');
  if (fs.existsSync(path.join(dist, 'index.html'))) return dist;
  const web = path.join(here, '..', 'web');
  if (fs.existsSync(path.join(here, '..', '..', 'web', 'index.html'))) return path.join(here, '..', '..', 'web'); // release layout
  return web;
}

/** Port busy → next free port (M14.04). Origin follows the real port. */
function listen(server, host, port) {
  return new Promise((resolve, reject) => {
    let tries = 0;
    const attempt = (p) => {
      server.once('error', (e) => {
        if (/** @type {any} */ (e).code === 'EADDRINUSE' && tries < 20 && p !== 0) { tries++; attempt(p + 1); } else reject(e);
      });
      server.listen(p, host, () => resolve(/** @type {any} */ (server.address()).port));
    };
    attempt(port);
  });
}

const PLATFORM_ROUTES = new Set(['/api/config', '/api/scan', '/api/reputation', '/api/alerts', '/api/reports', '/api/ai/status', '/api/ai/analyse', '/api/reports/objection', '/api/partners/request']);

function routeTemplate(u) {
  return u.split('?')[0].replace(/D-[a-f0-9]{12}/g, ':deal').replace(/N-[a-f0-9]{10}/g, ':dispute').replace(/scenarios\/[^/]+$/, 'scenarios/:key')
    .replace(/[CSRA]-[0-9a-f-]{6,}/g, ':id').replace(/\/users\/[^/]+\/role/, '/users/:login/role');
}

function serveStatic(res, root, p) {
  if (p === '/' || p === '') p = '/index.html';
  let rel;
  try { rel = decodeURIComponent(p); } catch { return sendJson(res, 400, { code: 'bad_path', message: 'Noto‘g‘ri yo‘l' }); }
  const file = path.resolve(root, '.' + rel);
  if (!file.startsWith(path.resolve(root) + path.sep) && file !== path.resolve(root)) return sendJson(res, 404, { code: 'not_found', message: 'Topilmadi' });
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) {
      if (!path.extname(rel)) return serveStatic(res, root, '/index.html'); // SPA fallback
      return sendJson(res, 404, { code: 'not_found', message: 'Topilmadi' });
    }
    res.writeHead(200, {
      'Content-Type': MIME[/** @type {'.js'} */ (path.extname(file).toLowerCase())] || 'application/octet-stream',
      'Content-Security-Policy': CSP, 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
      'Cache-Control': 'no-store', 'Cross-Origin-Opener-Policy': 'same-origin',
    });
    fs.createReadStream(file).pipe(res);
  });
}

function sendJson(res, status, data) { sendRaw(res, status, JSON.stringify(data)); }
function sendRaw(res, status, text) {
  if (res.headersSent) return;
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(text);
}
function setCookie(res, id) {
  res.setHeader('Set-Cookie', `co_sid=${id}; HttpOnly; SameSite=Strict; Path=/; Max-Age=86400`);
}
function readCookie(req) {
  const c = String(req.headers.cookie || '');
  const m = c.match(/(?:^|;\s*)co_sid=([A-Za-z0-9_-]{20,64})/);
  return m ? m[1] : '';
}
function checkOrigin(req, origin) {
  const o = req.headers.origin;
  const site = req.headers['sec-fetch-site'];
  if (o && o !== origin) throw new AppError(403, 'origin_forbidden', 'Boshqa manbadan so‘rov rad etildi.');
  if (!o && site && site !== 'same-origin' && site !== 'none') throw new AppError(403, 'origin_forbidden', 'Boshqa manbadan so‘rov rad etildi.');
}
function checkCsrf(req, expected) {
  const got = String(req.headers['x-csrf-token'] || '');
  const a = Buffer.from(got); const b = Buffer.from(String(expected));
  if (a.length !== b.length || !timingSafeEqual(a, b)) throw new AppError(403, 'csrf_failed', 'Xavfsizlik tokeni mos emas. Sahifani yangilang.');
}
/** Raw body for signed partner events (16 KiB cap). @param {http.IncomingMessage} req @returns {Promise<Buffer>} */
function readRaw(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > 16 * 1024) { reject(new AppError(413, 'too_large', 'So‘rov juda katta.')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > 16 * 1024) { reject(new AppError(413, 'too_large', 'So‘rov juda katta.')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      const ct = String(req.headers['content-type'] || '');
      if (!ct.includes('application/json')) return reject(new AppError(415, 'json_required', 'Faqat JSON qabul qilinadi.'));
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { reject(new AppError(422, 'json_invalid', 'JSON noto‘g‘ri.')); }
    });
    req.on('error', reject);
  });
}

// CLI
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const portArg = process.argv.find((a) => a.startsWith('--port='));
  startServer({ port: portArg ? Number(portArg.split('=')[1]) : Number(process.env.PORT || 5178) })
    .then((s) => {
      process.stdout.write(`\nCHECK-OUT demo: ${s.origin}/\n(Demo · haqiqiy pul ishlatilmaydi. To‘xtatish: Ctrl+C)\n\n`);
      if (process.argv.includes('--open') && process.platform === 'win32') {
        // local browser only; the URL is the loopback origin printed above
        import('node:child_process').then(({ spawn }) => spawn('cmd', ['/c', 'start', '', `${s.origin}/`], { detached: true, stdio: 'ignore' }).unref());
      }
      const stop = () => s.close().then(() => process.exit(0));
      process.on('SIGINT', stop); process.on('SIGTERM', stop);
    })
    .catch((e) => { process.stderr.write(`Ishga tushmadi: ${e.message}\n`); process.exit(1); });
}
