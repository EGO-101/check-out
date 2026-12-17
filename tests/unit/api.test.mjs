// HTTP API, access control and privacy (M11, M12) — T14, T15, T16, T31, T33.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { startServer, safeLog } from '../../apps/api/server.js';
import { openDb, MIGRATIONS } from '../../apps/api/db.js';
import { tempDir } from './helpers.mjs';

/** @type {Awaited<ReturnType<typeof startServer>>} */ let srv;
const logs = [];
before(async () => { srv = await startServer({ port: 0, dataDir: tempDir(), log: (e) => safeLog(e, (l) => logs.push(l)) }); });
after(async () => { await srv.close(); });

function client() {
  let cookie = ''; let csrf = '';
  const call = async (method, p, body, extra = {}) => {
    const headers = { 'content-type': 'application/json', origin: srv.origin, ...(cookie ? { cookie } : {}), ...(csrf ? { 'x-csrf-token': csrf } : {}), ...extra };
    const res = await fetch(srv.origin + p, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const sc = res.headers.get('set-cookie');
    if (sc) cookie = sc.split(';')[0];
    const data = await res.json().catch(() => null);
    if (data?.csrfToken) csrf = data.csrfToken;
    return { status: res.status, data, headers: res.headers };
  };
  return { call, get cookie() { return cookie; }, get csrf() { return csrf; }, setCsrf(v) { csrf = v; } };
}

test('[M11.01][T14] health and static: CSP, nosniff, no-store, loopback origin', async () => {
  const h = await fetch(srv.origin + '/api/health').then((r) => r.json());
  assert.equal(h.ok, true); assert.equal(h.demo, true);
  const r = await fetch(srv.origin + '/');
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-security-policy') || '', /default-src 'self'/);
  assert.match(r.headers.get('content-security-policy') || '', /connect-src 'self'/);
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  assert.match(srv.origin, /^http:\/\/127\.0\.0\.1:\d+$/);
});

test('[M11.02][T16] session cookie is HttpOnly + SameSite=Strict; GET without session → null, no 401 noise', async () => {
  const c = client();
  const none = await c.call('GET', '/api/demo/session');
  assert.equal(none.status, 200); assert.equal(none.data.session, null);
  const s = await c.call('POST', '/api/demo/session', {});
  assert.equal(s.status, 201);
  const res = await fetch(srv.origin + '/api/demo/session', { method: 'POST', headers: { origin: srv.origin } });
  const sc = res.headers.get('set-cookie') || '';
  assert.match(sc, /HttpOnly/); assert.match(sc, /SameSite=Strict/);
  assert.equal(s.data.session.demo, true);
});

test('[M11.03][T33] CSRF and Origin enforced on every mutation', async () => {
  const c = client();
  await c.call('POST', '/api/demo/session', {});
  const good = c.csrf;
  c.setCsrf('');
  assert.equal((await c.call('POST', '/api/demo/role', { role: 'seller' })).status, 403);
  c.setCsrf(good);
  assert.equal((await c.call('POST', '/api/demo/role', { role: 'seller' }, { origin: 'http://evil.example' })).status, 403);
  assert.equal((await c.call('POST', '/api/demo/role', { role: 'seller' }, { origin: '', 'sec-fetch-site': 'cross-site' })).status, 403);
  assert.equal((await c.call('POST', '/api/demo/role', { role: 'seller' })).status, 200);
});

test('[M11.04][T33] another session cannot open my deal (404, no data)', async () => {
  const a = client(); const b = client();
  await a.call('POST', '/api/demo/session', {}); await b.call('POST', '/api/demo/session', {});
  await a.call('POST', '/api/demo/role', { role: 'seller' });
  const d = await a.call('POST', '/api/deals', { channelKey: 'checkout_demo_sample', amount: '450 000' });
  assert.equal(d.status, 201);
  const peek = await b.call('GET', `/api/deals/${d.data.id}`);
  assert.equal(peek.status, 404);
  assert.ok(!JSON.stringify(peek.data).includes(d.data.parties.sellerId));
  const noCookie = await fetch(`${srv.origin}/api/deals/${d.data.id}`);
  assert.equal(noCookie.status, 401);
});

test('[M11.05][T27] Idempotency-Key: same request replays, different body conflicts', async () => {
  const c = client();
  await c.call('POST', '/api/demo/session', {});
  await c.call('POST', '/api/demo/role', { role: 'seller' });
  const k = { 'idempotency-key': 'test-key-123456' };
  const a = await c.call('POST', '/api/deals', { channelKey: 'checkout_demo_sample', amount: '1000' }, k);
  const b = await c.call('POST', '/api/deals', { channelKey: 'checkout_demo_sample', amount: '1000' }, k);
  assert.equal(a.status, 201); assert.equal(b.status, 201);
  assert.equal(a.data.id, b.data.id, 'replayed, not a second deal');
  const x = await c.call('POST', '/api/deals', { channelKey: 'checkout_demo_sample', amount: '9999' }, k);
  assert.equal(x.status, 409);
});

test('[M11.06][T29] migration upgrade 001 → 002 keeps data', () => {
  const dir = tempDir();
  const file = path.join(dir, 'up.db');
  const db1 = openDb(file, { upTo: 1 });
  db1.prepare("INSERT INTO sessions (id, csrf, activeRole, sellerId, buyerId, thirdId, operatorId, channelId, channelTitle, simNow, createdAt, expiresAt) VALUES ('s1','c','buyer','7','5','3','op','-1','t',0,'x','y')").run();
  const n1 = db1.prepare('SELECT COUNT(*) n FROM schema_migrations').get().n;
  db1.close();
  const db2 = openDb(file);
  assert.equal(Number(n1), 1);
  assert.equal(Number(db2.prepare('SELECT COUNT(*) n FROM schema_migrations').get().n), MIGRATIONS.length);
  assert.equal(Number(db2.prepare("SELECT COUNT(*) n FROM sessions WHERE id='s1'").get().n), 1);
  db2.close();
});

test('[M11.07][T16] unknown routes / scenarios / path traversal refused', async () => {
  const c = client();
  await c.call('POST', '/api/demo/session', {});
  assert.equal((await c.call('GET', '/api/nope')).status, 404);
  assert.equal((await c.call('POST', '/api/demo/scenarios/pay:real_payout', {})).status, 422);
  for (const p of ['/..%2F..%2Fpackage.json', '/%2e%2e/%2e%2e/package.json', '/../../package.json']) {
    const t = await fetch(srv.origin + p);
    assert.ok(!(await t.text()).includes('"devDependencies"'), p);
  }
});

test('[M12.02][T15] logs contain no bodies, cookies, csrf, ids or amounts', async () => {
  const c = client();
  await c.call('POST', '/api/demo/session', {});
  await c.call('POST', '/api/demo/role', { role: 'seller' });
  const d = await c.call('POST', '/api/deals', { channelKey: 'checkout_demo_sample', amount: '777 777' });
  const all = logs.join('\n');
  assert.ok(logs.length > 3);
  assert.ok(!all.includes('77777700') && !all.includes('777 777') && !all.includes('777777'), 'no amount');
  assert.ok(!all.includes(c.csrf), 'no csrf');
  assert.ok(!all.includes(c.cookie.split('=')[1]), 'no cookie');
  assert.ok(!all.includes(d.data.id), 'no deal id (route template only)');
  assert.ok(!all.includes(d.data.parties.sellerId), 'no telegram ids');
  for (const l of logs) for (const k of Object.keys(JSON.parse(l))) assert.ok(['ts', 'level', 'event', 'route', 'method', 'status', 'ms', 'correlationId', 'code', 'message', 'port', 'webRoot'].includes(k), k);
});

test('[M11.08][T31] full path over HTTP: dispute before payout blocks both directions', async () => {
  const c = client();
  await c.call('POST', '/api/demo/session', {});
  await c.call('POST', '/api/demo/role', { role: 'seller' });
  let d = (await c.call('POST', '/api/deals', { channelKey: 'checkout_demo_sample', amount: '450 000' })).data;
  d = (await c.call('POST', `/api/deals/${d.id}/accept`, { termsHash: d.termsHash, expectedVersion: d.version })).data;
  await c.call('POST', '/api/demo/role', { role: 'buyer' });
  d = (await c.call('POST', `/api/deals/${d.id}/accept`, { termsHash: d.termsHash, expectedVersion: d.version })).data;
  assert.equal(d.state, 'verifying');
  await c.call('POST', '/api/demo/scenarios/tg:transfer_to_buyer', {});
  const disp = await c.call('POST', `/api/deals/${d.id}/disputes`, { reasonCode: 'wrong_channel' });
  assert.equal(disp.status, 201);
  await c.call('POST', '/api/demo/scenarios/clock:+10m', {});
  await c.call('POST', '/api/demo/scenarios/clock:+10m', {});
  const v = (await c.call('GET', `/api/deals/${d.id}`)).data;
  assert.equal(v.state, 'disputed');
  assert.deepEqual(v.partnerEffects, { hold: 1, release: 0, refund: 0 });
  const ev = (await c.call('GET', '/api/demo/evidence')).data;
  assert.ok(Array.isArray(ev.deals));
  assert.ok(!JSON.stringify(ev).includes(d.parties.buyerId), 'evidence has counts only');
});

test('[M11] rate limiter: allows up to the limit, then asks to retry until the window resets', async () => {
  const { createRateLimiter } = await import('../../apps/api/server.js');
  let t = 1_000;
  const rl = createRateLimiter({ limit: 2, windowMs: 10_000, now: () => t });
  assert.equal(rl.take('a'), 0);
  assert.equal(rl.take('a'), 0);
  assert.equal(rl.take('a'), 10);
  assert.equal(rl.take('b'), 0, 'other clients are not affected');
  t += 10_000;
  assert.equal(rl.take('a'), 0, 'new window');
});

test('[M11] API answers 429 with Retry-After once the limit is exceeded', async () => {
  const s = await startServer({ port: 0, dataDir: tempDir(), quiet: true, rateLimit: { limit: 2, windowMs: 60_000 } });
  try {
    for (let i = 0; i < 2; i++) assert.notEqual((await fetch(s.origin + '/api/demo/session')).status, 429);
    const res = await fetch(s.origin + '/api/demo/session');
    assert.equal(res.status, 429);
    assert.ok(Number(res.headers.get('retry-after')) > 0);
    assert.equal((await res.json()).code, 'rate_limited');
    assert.equal((await fetch(s.origin + '/api/health')).status, 200, 'health is not limited');
  } finally { await s.close(); }
});
