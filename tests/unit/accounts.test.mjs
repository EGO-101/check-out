// Accounts: register, sign in, lockout, CSRF, saved checks hold no message text, delete.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from '../../apps/api/server.js';
import { tempDir } from './helpers.mjs';

/** @type {Awaited<ReturnType<typeof startServer>>} */ let srv;
before(async () => { srv = await startServer({ port: 0, dataDir: tempDir(), quiet: true }); });
after(async () => { await srv.close(); });

function client() {
  let cookie = ''; let csrf = '';
  const call = async (method, p, body, extra = {}) => {
    const headers = { 'content-type': 'application/json', origin: srv.origin, ...(cookie ? { cookie } : {}), ...(csrf ? { 'x-csrf-token': csrf } : {}), ...extra };
    const res = await fetch(srv.origin + p, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const sc = res.headers.get('set-cookie');
    if (sc) cookie = sc.split(';')[0];
    const data = await res.json().catch(() => null);
    if (data && 'csrfToken' in data) csrf = data.csrfToken || '';
    return { status: res.status, data, setCookie: sc };
  };
  return { call, setCsrf(v) { csrf = v; } };
}

test('register → me → logout → login; cookie is HttpOnly + Strict; password never echoed', async () => {
  const c = client();
  const r = await c.call('POST', '/api/auth/register', { login: 'Aziz_01', password: 'qalqon2026', name: ' Aziz ' });
  assert.equal(r.status, 201);
  assert.equal(r.data.user.login, 'aziz_01');
  assert.equal(r.data.user.name, 'Aziz');
  assert.match(r.setCookie, /HttpOnly/); assert.match(r.setCookie, /SameSite=Strict/);
  assert.doesNotMatch(JSON.stringify(r.data), /qalqon2026|passHash|salt/);
  assert.equal((await c.call('GET', '/api/auth/me')).data.user.login, 'aziz_01');
  assert.equal((await c.call('POST', '/api/auth/logout', {})).status, 200);
  assert.equal((await c.call('GET', '/api/auth/me')).data.user, null);
  assert.equal((await c.call('POST', '/api/auth/login', { login: 'AZIZ_01', password: 'qalqon2026' })).status, 200);
  assert.equal((await c.call('POST', '/api/auth/register', { login: 'aziz_01', password: 'boshqa2026x' })).status, 409);
});

test('weak input is rejected with a clear message', async () => {
  const c = client();
  assert.equal((await c.call('POST', '/api/auth/register', { login: 'ab', password: 'qalqon2026' })).data.code, 'login_invalid');
  assert.equal((await c.call('POST', '/api/auth/register', { login: 'bobur', password: 'qisqa1' })).data.code, 'password_short');
  assert.equal((await c.call('POST', '/api/auth/register', { login: 'bobur', password: 'faqatharf' })).data.code, 'password_weak');
});

test('wrong password and unknown login give the same answer; 5 misses lock the account', async () => {
  const c = client();
  await c.call('POST', '/api/auth/register', { login: 'dilnoza', password: 'xavfsiz2026' });
  const a = await c.call('POST', '/api/auth/login', { login: 'dilnoza', password: 'notogri000' });
  const b = await c.call('POST', '/api/auth/login', { login: 'yoq_odam', password: 'notogri000' });
  assert.equal(a.status, 401); assert.equal(b.status, 401); assert.equal(a.data.message, b.data.message);
  for (let i = 0; i < 4; i++) await c.call('POST', '/api/auth/login', { login: 'dilnoza', password: 'notogri000' });
  const locked = await c.call('POST', '/api/auth/login', { login: 'dilnoza', password: 'xavfsiz2026' });
  assert.equal(locked.status, 429); assert.equal(locked.data.code, 'account_locked');
});

test('saved checks keep only time and type; CSRF required; other users cannot see them', async () => {
  const c = client();
  await c.call('POST', '/api/auth/register', { login: 'jasur', password: 'tekshir2026' });
  const r = await c.call('POST', '/api/me/checks', { type: 'risk', text: 'Kanal narxi 450 000, oldin pul', quote: 'avans' });
  assert.equal(r.status, 201);
  assert.deepEqual(Object.keys(r.data.checks[0]).sort(), ['at', 'type']);
  assert.doesNotMatch(JSON.stringify(r.data), /Kanal|avans/);
  assert.equal((await c.call('POST', '/api/me/checks', { type: 'hack' })).status, 422);
  c.setCsrf('wrong-token-wrong-token-xx');
  assert.equal((await c.call('POST', '/api/me/checks', { type: 'risk' })).status, 403);
  const other = client();
  await other.call('POST', '/api/auth/register', { login: 'malika', password: 'boshqa2026' });
  assert.deepEqual((await other.call('GET', '/api/me/checks')).data.checks, []);
  assert.equal((await client().call('GET', '/api/me/checks')).status, 401);
});

test('settings save; account delete needs the password and removes everything', async () => {
  const c = client();
  await c.call('POST', '/api/auth/register', { login: 'sardor', password: 'sozlama2026' });
  const s = await c.call('PUT', '/api/me/settings', { theme: 'light', accent: 'blue', evil: 'x', name: 'Sardor' });
  assert.deepEqual(s.data.user.settings, { theme: 'light', accent: 'blue' });
  assert.equal(s.data.user.name, 'Sardor');
  assert.equal((await c.call('DELETE', '/api/me', { password: 'notogri000' })).status, 403);
  assert.equal((await c.call('DELETE', '/api/me', { password: 'sozlama2026' })).status, 200);
  assert.equal((await client().call('POST', '/api/auth/login', { login: 'sardor', password: 'sozlama2026' })).status, 401);
});

test('cross-origin sign-in is refused', async () => {
  const c = client();
  const r = await c.call('POST', '/api/auth/login', { login: 'jasur', password: 'tekshir2026' }, { origin: 'https://evil.example' });
  assert.equal(r.status, 403);
});
