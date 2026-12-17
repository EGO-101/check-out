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
import { openDb } from './db.js';
import { Engine, AppError, SCENARIOS } from './engine.js';
import { TelegramAdapter, PaymentAdapter } from './adapters.js';
import { Accounts, readUserCookie, setUserCookie, clearUserCookie } from './accounts.js';

const here = path.dirname(fileURLToPath(import.meta.url));

/** Fields allowed in logs. Bodies, cookies, query strings and ids are never logged. */
const LOG_FIELDS = ['ts', 'level', 'event', 'route', 'method', 'status', 'ms', 'correlationId', 'code', 'message', 'port', 'webRoot'];
export function safeLog(entry, sink = (/** @type {string} */ l) => process.stdout.write(l + '\n')) {
  /** @type {Record<string, unknown>} */ const out = { ts: new Date().toISOString() };
  for (const k of LOG_FIELDS) if (k in entry) out[k] = entry[k];
  sink(JSON.stringify(out));
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.wasm': 'application/wasm', '.gz': 'application/gzip', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.md': 'text/markdown; charset=utf-8', '.webp': 'image/webp', '.jpg': 'image/jpeg' };
const CSP = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self'; img-src 'self' data: blob:; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'";

/**
 * @param {{port?:number, host?:string, dataDir?:string, webRoot?:string, log?:(e:object)=>void, realNow?:()=>number, quiet?:boolean, rateLimit?:{limit:number, windowMs:number}, authRateLimit?:{limit:number, windowMs:number}}} [opt]
 */
export async function startServer(opt = {}) {
  const host = opt.host ?? '127.0.0.1';
  if (!['127.0.0.1', '::1', 'localhost'].includes(host)) throw new Error('Faqat loopback manzil (127.0.0.1) ruxsat etilgan.');
  if (process.env.CHECKOUT_PAYMENT_PROVIDER && process.env.CHECKOUT_PAYMENT_PROVIDER !== 'simulator') {
    throw new Error('Real to‘lov provayderi yopiq (NO-GO). Faqat simulator ishlaydi.');
  }
  const dataDir = opt.dataDir ?? path.join(here, '..', '..', '.data');
  fs.mkdirSync(dataDir, { recursive: true });
  const webRoot = opt.webRoot ?? resolveWebRoot();
  const log = opt.log ?? ((e) => { if (!opt.quiet) safeLog(e); });
  const db = openDb(path.join(dataDir, 'checkout.db'));
  const telegram = new TelegramAdapter(db);
  const payment = new PaymentAdapter(path.join(dataDir, 'sim-partner.db'));
  const engine = new Engine({ db, telegram, payment, log, realNow: opt.realNow });
  const accounts = new Accounts(db);
  engine.cleanupExpired();
  accounts.cleanup();
  await engine.recover();
  const cleanup = setInterval(() => { engine.cleanupExpired(); accounts.cleanup(); }, 10 * 60_000);
  cleanup.unref();

  let origin = '';
  const limiter = createRateLimiter(opt.rateLimit ?? { limit: 600, windowMs: 60_000 });
  const authLimiter = createRateLimiter(opt.authRateLimit ?? { limit: 20, windowMs: 60_000 });
  const server = http.createServer((req, res) => {
    const t0 = Date.now();
    const corr = randomUUID();
    handle(req, res, corr).catch((e) => {
      const err = e instanceof AppError ? e : new AppError(500, 'internal', 'Ichki xato. Qayta urinib ko‘ring.', true);
      if (!(e instanceof AppError)) log({ level: 'error', event: 'unhandled', correlationId: corr, message: String(e?.code || 'error') });
      sendJson(res, err.status, { code: err.code, message: err.message, correlationId: corr, retryable: err.retryable });
    }).finally(() => {
      log({ level: 'info', event: 'http', method: req.method, route: routeTemplate(req.url || ''), status: res.statusCode, ms: Date.now() - t0, correlationId: corr });
    });
  });

  /** @param {http.IncomingMessage} req @param {http.ServerResponse} res @param {string} corr */
  async function handle(req, res, corr) {
    const url = new URL(req.url || '/', 'http://local');
    const p = url.pathname;
    if (!p.startsWith('/api/')) return serveStatic(res, webRoot, p);
    if (p === '/api/health') return sendJson(res, 200, { ok: true, demo: true, version: '0.2.0', uptimeS: Math.round(process.uptime()) });
    const wait = limiter.take(req.socket.remoteAddress || 'local');
    if (wait > 0) {
      res.setHeader('Retry-After', String(wait));
      throw new AppError(429, 'rate_limited', `So‘rovlar juda ko‘p. ${wait} soniyadan keyin qayta urinib ko‘ring.`, true);
    }

    const method = req.method || 'GET';
    const mutating = method !== 'GET' && method !== 'HEAD';
    if (mutating) checkOrigin(req, origin);
    const body = mutating ? await readJson(req) : null;

    if (p.startsWith('/api/auth/') || p.startsWith('/api/me')) return handleAccount(req, res, p, method, body);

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

  /** Account routes. Register and sign in are guarded by the Origin check; the rest also by CSRF. */
  async function handleAccount(req, res, p, method, body) {
    // Stricter budget for password guesses, per address, on top of the per-account lock.
    if ((p === '/api/auth/login' || p === '/api/auth/register') && method === 'POST') {
      const w = authLimiter.take(req.socket.remoteAddress || 'local');
      if (w > 0) { res.setHeader('Retry-After', String(w)); throw new AppError(429, 'rate_limited', `Juda ko‘p urinish. ${w} soniyadan keyin qayta urinib ko‘ring.`, true); }
      const s = p.endsWith('register') ? await accounts.register(body) : await accounts.login(body);
      setUserCookie(res, s.token);
      return sendJson(res, p.endsWith('register') ? 201 : 200, { user: s.user, csrfToken: s.csrf });
    }
    const s = accounts.session(readUserCookie(req));
    if (p === '/api/auth/me' && method === 'GET') return sendJson(res, 200, s ? { user: accounts.publicUser(s.user), csrfToken: s.csrf } : { user: null, csrfToken: null });
    if (!s) throw new AppError(401, 'signed_out', 'Hisobga kiring.');
    if (method !== 'GET') checkCsrf(req, s.csrf);
    if (p === '/api/auth/logout' && method === 'POST') { accounts.logout(s.idHash); clearUserCookie(res); return sendJson(res, 200, { ok: true }); }
    if (p === '/api/auth/password' && method === 'POST') {
      const n = await accounts.changePassword(s.userId, body);
      setUserCookie(res, n.token);
      return sendJson(res, 200, { user: n.user, csrfToken: n.csrf });
    }
    if (p === '/api/me/checks' && method === 'GET') return sendJson(res, 200, { checks: accounts.checks(s.userId) });
    if (p === '/api/me/checks' && method === 'POST') return sendJson(res, 201, { checks: accounts.addCheck(s.userId, body) });
    if (p === '/api/me/checks' && method === 'DELETE') { accounts.clearChecks(s.userId); return sendJson(res, 200, { checks: [] }); }
    if (p === '/api/me/settings' && method === 'PUT') return sendJson(res, 200, { user: accounts.saveSettings(s.userId, body) });
    if (p === '/api/me' && method === 'DELETE') { await accounts.deleteAccount(s.userId, body); clearUserCookie(res); return sendJson(res, 200, { ok: true }); }
    throw new AppError(404, 'not_found', 'Manzil topilmadi.');
  }

  // Slow or stuck clients cannot hold connections open forever.
  server.requestTimeout = 30_000;
  server.headersTimeout = 15_000;
  server.keepAliveTimeout = 5_000;
  const port = await listen(server, host, opt.port ?? 5178);
  origin = `http://${host === '::1' ? '[::1]' : host}:${port}`;
  log({ level: 'info', event: 'listening', port, webRoot: path.basename(webRoot) });
  return {
    port, origin, engine, db, payment,
    close: () => new Promise((r) => { clearInterval(cleanup); server.closeAllConnections?.(); server.close(() => { db.close(); payment.close(); r(undefined); }); }),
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

function routeTemplate(u) {
  return u.split('?')[0].replace(/D-[a-f0-9]{12}/g, ':deal').replace(/N-[a-f0-9]{10}/g, ':dispute').replace(/scenarios\/[^/]+$/, 'scenarios/:key');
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
