// MVP-028: observability and budget alerts — 5xx rate, p95 latency, traffic spike, auth abuse, AI failures,
// global AI cap / token budget; open → escalate → resolve; webhook payload carries no request data; admin-only endpoint.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { tempDir } from './helpers.mjs';
import { openDb } from '../../apps/api/db.js';
import { Observability, percentile } from '../../apps/api/services/observability.js';
import { startServer } from '../../apps/api/server.js';

const dirs = []; const dbs = [];
after(() => { for (const d of dbs) d.close(); for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });

function rig(extra = {}) {
  const dir = tempDir(); dirs.push(dir);
  const db = openDb(dir + '/t.db'); dbs.push(db);
  let now = Date.UTC(2026, 11, 19, 10, 0, 0);
  const logs = []; const sent = [];
  const cfg = { globalDailyLimit: 100 };
  const fetchImpl = /** @type {any} */ (async (url, init) => { sent.push({ url, body: JSON.parse(init.body) }); return new Response('ok'); });
  const o = new Observability(db, { now: () => now, log: (e) => logs.push(e), ai: { config: () => cfg }, webhook: 'https://hooks.example.test/alert', fetchImpl, tokenBudget: 10_000, ...extra });
  return { db, o, logs, sent, cfg, tick: (ms) => { now += ms; }, at: () => now };
}
const hit = (o, n, status = 200, ms = 20, route = '/api/scan/message', method = 'POST') => { for (let i = 0; i < n; i++) o.record({ route, method, status, ms }); };
const ids = (o) => o.evaluate().map((f) => f.id).sort();

test('[MVP-028] percentile is nearest-rank and safe on empty input', () => {
  assert.equal(percentile([], 95), 0);
  assert.equal(percentile([5], 99), 5);
  assert.equal(percentile(Array.from({ length: 100 }, (_, i) => i + 1), 95), 95);
});

test('[MVP-028] 5xx rate opens a critical alert once, resolves when traffic is healthy; webhook has numbers only', () => {
  const r = rig();
  hit(r.o, 18); hit(r.o, 1, 500);
  assert.deepEqual(ids(r.o), [], 'below minRequests → no rate alert');
  hit(r.o, 1); hit(r.o, 2, 503);
  assert.deepEqual(ids(r.o), ['http_5xx']);
  r.o.evaluate(); r.o.evaluate();
  assert.equal(r.db.prepare("SELECT COUNT(*) AS n FROM alert_events WHERE rule = 'http_5xx'").get().n, 1, 'no duplicate while still firing');
  assert.equal(r.sent.length, 1);
  const body = JSON.stringify(r.sent[0].body);
  assert.match(body, /"rule":"http_5xx".*"level":"critical"/);
  assert.doesNotMatch(body, /scan\/message|POST|cookie|ip/i, 'webhook carries no route, method or client data');
  r.tick(6 * 60_000); hit(r.o, 30);
  assert.deepEqual(ids(r.o), []);
  assert.ok(r.db.prepare("SELECT resolvedAt FROM alert_events WHERE rule = 'http_5xx'").get().resolvedAt);
  assert.equal(r.sent.at(-1).body.state, 'resolved');
  assert.ok(r.logs.some((e) => e.event === 'alert.open' && e.code === 'http_5xx'));
});

test('[MVP-028] p95 latency (AI routes excluded), traffic spike, auth abuse, 429 flood', () => {
  const r = rig();
  hit(r.o, 30, 200, 2500, '/api/ai/analyse');
  assert.deepEqual(ids(r.o), [], 'slow AI calls do not count against the local p95 target');
  hit(r.o, 30, 200, 2600);
  assert.ok(ids(r.o).includes('latency_p95'));
  const s = rig();
  for (let m = 0; m < 15; m++) { hit(s.o, 5); s.tick(60_000); }
  hit(s.o, 80);
  assert.ok(ids(s.o).includes('traffic_spike'), 'last minute 80 vs median 5');
  const a = rig();
  hit(a.o, 20, 401, 10, '/api/auth/login');
  hit(a.o, 50, 429);
  const fa = ids(a.o);
  assert.ok(fa.includes('auth_abuse') && fa.includes('rate_limited'), fa.join());
});

test('[MVP-028] AI failures and budget: warn at 80 %, critical at the global cap, token budget', () => {
  const r = rig();
  const ins = r.db.prepare('INSERT INTO ai_runs (actor, provider, model, promptVersion, status, ms, rejected, tokensIn, tokensOut, at) VALUES (?,?,?,?,?,?,?,?,?,?)');
  for (let i = 0; i < 5; i++) ins.run('a', 'mock', 'm', '1.0.0', 'timeout', 10_000, 0, 0, 0, r.at());
  assert.deepEqual(ids(r.o), ['ai_failures']);
  for (let i = 0; i < 75; i++) ins.run('a', 'mock', 'm', '1.0.0', 'ok', 100, 0, 50, 60, r.at());
  const f = r.o.evaluate();
  assert.equal(f.find((x) => x.id === 'ai_global_cap')?.level, 'warn', '80/100 requests');
  assert.equal(f.find((x) => x.id === 'ai_token_budget')?.level, 'warn', '8250/10000 tokens');
  for (let i = 0; i < 20; i++) ins.run('a', 'mock', 'm', '1.0.0', 'ok', 100, 0, 50, 60, r.at());
  const g = r.o.evaluate();
  assert.equal(g.find((x) => x.id === 'ai_global_cap')?.level, 'critical');
  assert.equal(r.db.prepare("SELECT COUNT(*) AS n FROM alert_events WHERE rule = 'ai_global_cap'").get().n, 2, 'escalation closes warn, opens critical');
  r.cfg.globalDailyLimit = 0;
  assert.ok(!r.o.evaluate().some((x) => x.id === 'ai_global_cap'), 'no cap configured → no alert');
});

test('[MVP-028] alerts survive a restart; webhook only over https', () => {
  const r = rig();
  hit(r.o, 20, 500);
  r.o.evaluate();
  const again = new Observability(r.db, { now: r.at, ai: { config: () => ({}) } });
  assert.ok(again.active.has('http_5xx'), 'open alert reloaded from the db');
  const plain = new Observability(r.db, { webhook: 'http://insecure.example.test' });
  assert.equal(plain.webhook, null);
});

test('[MVP-028] /api/admin/observability: admin only, counts real requests, no client data in the snapshot', async () => {
  const dir = tempDir(); dirs.push(dir);
  const srv = await startServer({ port: 0, dataDir: dir, quiet: true, observability: { manual: true }, authRateLimit: { limit: 200, windowMs: 60_000 } });
  try {
    const c = { cookie: '', csrf: '' };
    const call = async (method, p, body) => {
      const r = await fetch(srv.origin + p, { method, headers: { 'content-type': 'application/json', origin: srv.origin, ...(c.cookie ? { cookie: c.cookie } : {}), ...(c.csrf ? { 'x-csrf-token': c.csrf } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
      const sc = r.headers.get('set-cookie'); if (sc) c.cookie = sc.split(';')[0];
      const j = await r.json().catch(() => null); if (j?.csrfToken) c.csrf = j.csrfToken;
      return { status: r.status, body: j };
    };
    assert.equal((await call('GET', '/api/admin/observability')).status, 401);
    await call('POST', '/api/auth/register', { login: 'obs_admin', password: 'parol12345' });
    assert.equal((await call('GET', '/api/admin/observability')).status, 403);
    srv.db.prepare("UPDATE users SET role = 'admin' WHERE login = 'obs_admin'").run();
    for (let i = 0; i < 3; i++) await call('GET', '/api/health');
    await call('GET', '/api/nope-404');
    const r = await call('GET', '/api/admin/observability');
    assert.equal(r.status, 200);
    const o = r.body.observability;
    assert.ok(o.http.requests >= 6);
    assert.ok(o.http.routes.some((x) => x.route === 'GET /api/health' && x.n === 3));
    assert.ok(o.http.status['4xx'] >= 2);
    assert.ok(o.http.routes.some((x) => /^GET \(4\d\d\)$/.test(x.route)), 'unknown paths are grouped');
    assert.ok(!o.http.routes.some((x) => /nope/.test(x.route)));
    assert.doesNotMatch(JSON.stringify(o), /127\.0\.0\.1|obs_admin|parol|cookie/i);
  } finally { await srv.close(); }
});
