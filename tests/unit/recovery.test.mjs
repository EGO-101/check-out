// MVP-024: account recovery with one-time codes, Privacy Center AI opt-out, and the account lifecycle
// login → logout → revoke → export → delete. Synthetic accounts only.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { tempDir } from './helpers.mjs';
import { startServer } from '../../apps/api/server.js';
import { totpAt } from '../../apps/api/services/mfa.js';
import { MockProvider } from '../../apps/api/services/ai-providers/mock.js';

let srv; let dir;
before(async () => { dir = tempDir(); srv = await startServer({ port: 0, dataDir: dir, quiet: true, aiProvider: new MockProvider(), authRateLimit: { limit: 500, windowMs: 60_000 } }); });
after(async () => { await srv.close(); fs.rmSync(dir, { recursive: true, force: true }); });

function client() {
  const c = { cookie: '', csrf: '' };
  c.call = async (method, p, body) => {
    const r = await fetch(srv.origin + p, { method, headers: { 'content-type': 'application/json', origin: srv.origin, ...(c.cookie ? { cookie: c.cookie } : {}), ...(c.csrf ? { 'x-csrf-token': c.csrf } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    const sc = r.headers.get('set-cookie'); if (sc) c.cookie = sc.split(';')[0];
    const j = await r.json().catch(() => null);
    if (j?.csrfToken) c.csrf = j.csrfToken;
    return { status: r.status, body: j };
  };
  return c;
}
let n = 0;
async function account(pw = 'parol12345') {
  const c = client(); const login = `rec_t${++n}`;
  assert.equal((await c.call('POST', '/api/auth/register', { login, password: pw })).status, 201);
  return { c, login };
}

test('[MVP-024] recovery codes: password re-check, shown once, stored only as hashes, new set replaces old', async () => {
  const { c } = await account();
  assert.equal((await c.call('POST', '/api/auth/recovery-codes', { password: 'notright1' })).status, 403);
  const r = (await c.call('POST', '/api/auth/recovery-codes', { password: 'parol12345' })).body.recovery;
  assert.equal(r.codes.length, 8);
  assert.ok(r.codes.every((x) => /^[A-Z2-9]{5}-[A-Z2-9]{5}$/.test(x)));
  assert.equal(new Set(r.codes).size, 8);
  assert.equal(r.remaining, 8);
  const stored = JSON.stringify(srv.db.prepare('SELECT * FROM recovery_codes').all());
  for (const code of r.codes) { assert.ok(!stored.includes(code)); assert.ok(!stored.includes(code.replace('-', ''))); }
  const st = (await c.call('GET', '/api/auth/recovery-codes')).body.recovery;
  assert.equal(st.remaining, 8); assert.equal(st.codes, undefined, 'status never returns codes');
  const r2 = (await c.call('POST', '/api/auth/recovery-codes', { password: 'parol12345' })).body.recovery;
  assert.ok(r2.codes.every((x) => !r.codes.includes(x)));
  assert.equal((await c.call('GET', '/api/auth/recovery-codes')).body.recovery.total, 8, 'old set removed');
});

test('[MVP-024] forgotten password: code + new password → signed in, all other sessions revoked, code single-use', async () => {
  const { c, login } = await account();
  const other = client();
  await other.call('POST', '/api/auth/login', { login, password: 'parol12345' });
  const codes = (await c.call('POST', '/api/auth/recovery-codes', { password: 'parol12345' })).body.recovery.codes;
  const anon = client();
  const bad = await anon.call('POST', '/api/auth/recover', { login, code: 'AAAAA-BBBBB', password: 'yangiParol77' });
  assert.equal(bad.status, 401); assert.equal(bad.body.code, 'recovery_invalid');
  const ghost = await anon.call('POST', '/api/auth/recover', { login: 'nobody_here', code: codes[0], password: 'yangiParol77' });
  assert.equal(ghost.status, 401); assert.equal(ghost.body.code, 'recovery_invalid', 'same answer for unknown login');
  assert.equal((await anon.call('POST', '/api/auth/recover', { login, code: codes[0], password: 'short' })).status, 422);
  const ok = await anon.call('POST', '/api/auth/recover', { login, code: codes[0].toLowerCase().replace('-', ' '), password: 'yangiParol77' });
  assert.equal(ok.status, 200, 'codes are case and separator insensitive');
  assert.equal(ok.body.user.login, login);
  assert.equal((await anon.call('GET', '/api/me/stats')).status, 200, 'recovered session works');
  assert.equal((await c.call('GET', '/api/me/stats')).status, 401, 'old session revoked');
  assert.equal((await other.call('GET', '/api/me/stats')).status, 401, 'other device revoked');
  assert.equal((await client().call('POST', '/api/auth/login', { login, password: 'parol12345' })).status, 401, 'old password gone');
  assert.equal((await client().call('POST', '/api/auth/login', { login, password: 'yangiParol77' })).status, 200);
  const reuse = await client().call('POST', '/api/auth/recover', { login, code: codes[0], password: 'boshqaParol88' });
  assert.equal(reuse.status, 401, 'a used code never works again');
  assert.equal((await anon.call('GET', '/api/auth/recovery-codes')).body.recovery.remaining, 7);
  assert.ok(srv.db.prepare("SELECT 1 FROM audit_logs WHERE action = 'account.recovered'").get(), 'recovery is audited');
});

test('[MVP-024] recovery brute force locks the account like sign-in; two parallel uses of one code → one wins', async () => {
  const { c, login } = await account();
  const codes = (await c.call('POST', '/api/auth/recovery-codes', { password: 'parol12345' })).body.recovery.codes;
  const anon = client();
  for (let i = 0; i < 5; i++) await anon.call('POST', '/api/auth/recover', { login, code: `ZZZZZ-ZZZZ${i + 2}`, password: 'yangiParol77' });
  const locked = await anon.call('POST', '/api/auth/recover', { login, code: codes[0], password: 'yangiParol77' });
  assert.equal(locked.status, 429); assert.equal(locked.body.code, 'account_locked');
  srv.db.prepare('UPDATE users SET lockedUntil = 0, failedCount = 0 WHERE login = ?').run(login);
  const [a, b] = await Promise.all([
    client().call('POST', '/api/auth/recover', { login, code: codes[1], password: 'birinchiParol1' }),
    client().call('POST', '/api/auth/recover', { login, code: codes[1], password: 'ikkinchiParol2' }),
  ]);
  assert.deepEqual([a.status, b.status].sort(), [200, 401]);
});

test('[MVP-024] MFA account: recovery also needs the authenticator code', async () => {
  const { c, login } = await account();
  const setup = (await c.call('POST', '/api/auth/mfa/setup', { password: 'parol12345' })).body;
  const step = Math.floor(Date.now() / 30_000);
  assert.equal((await c.call('POST', '/api/auth/mfa/enable', { code: totpAt(setup.secret, step) })).status, 200);
  const codes = (await c.call('POST', '/api/auth/recovery-codes', { password: 'parol12345' })).body.recovery.codes;
  const anon = client();
  const need = await anon.call('POST', '/api/auth/recover', { login, code: codes[0], password: 'yangiParol77' });
  assert.equal(need.status, 401); assert.equal(need.body.code, 'mfa_required');
  const ok = await anon.call('POST', '/api/auth/recover', { login, code: codes[0], password: 'yangiParol77', totp: totpAt(setup.secret, step + 1) });
  assert.equal(ok.status, 200); assert.equal(ok.body.user.mfa, true);
});

test('[MVP-024] Privacy Center: AI "never" is enforced on the server; "ask" still needs per-request consent', async () => {
  const { c } = await account();
  const body = { consent: true, request: { schemaVersion: '1.0', language: 'uz', segments: [{ id: 's1', text: 'Avans yuboring, keyin jo‘nataman' }] } };
  const calls = srv.ai.provider.calls;
  const first = await c.call('POST', '/api/ai/analyse', body);
  assert.equal(first.status, 200, JSON.stringify(first.body)); assert.equal(first.body.ai.status, 'ok', 'default "ask" + consent reaches the provider');
  assert.equal(srv.ai.provider.calls, calls + 1);
  assert.equal((await c.call('PUT', '/api/me/settings', { aiConsent: 'never' })).body.user.settings.aiConsent, 'never');
  const off = await c.call('POST', '/api/ai/analyse', body);
  assert.equal(off.status, 403); assert.equal(off.body.code, 'ai_disabled_by_user');
  assert.equal(srv.ai.provider.calls, calls + 1, 'egress 0 when the user said never');
  assert.equal((await c.call('PUT', '/api/me/settings', { aiConsent: 'always' })).body.user.settings.aiConsent, 'never', 'unknown values ignored');
  await c.call('PUT', '/api/me/settings', { aiConsent: 'ask' });
  assert.equal((await c.call('POST', '/api/ai/analyse', body)).status, 200);
  assert.equal((await c.call('POST', '/api/ai/analyse', { ...body, consent: false })).status, 422, '"ask" never means implied consent');
});

test('[MVP-024] lifecycle: login → logout → revoke others → export (no secrets) → delete removes codes', async () => {
  const { c, login } = await account();
  const d2 = client();
  await d2.call('POST', '/api/auth/login', { login, password: 'parol12345' });
  assert.equal((await d2.call('POST', '/api/auth/logout')).status, 200);
  assert.equal((await d2.call('GET', '/api/me/stats')).status, 401, 'logout ends that session');
  const d3 = client();
  await d3.call('POST', '/api/auth/login', { login, password: 'parol12345' });
  assert.equal((await c.call('POST', '/api/auth/logout-others')).body.revoked, 1);
  assert.equal((await d3.call('GET', '/api/me/stats')).status, 401);
  const codes = (await c.call('POST', '/api/auth/recovery-codes', { password: 'parol12345' })).body.recovery.codes;
  const ex = await c.call('GET', '/api/me/export');
  assert.equal(ex.status, 200);
  const text = JSON.stringify(ex.body);
  assert.equal(ex.body.recovery.remaining, 8);
  for (const k of [...codes, 'passHash', 'salt', 'mfaSecret', 'codeHash']) assert.ok(!text.includes(k), `export never contains ${k}`);
  const uid = srv.db.prepare('SELECT id FROM users WHERE login = ?').get(login).id;
  assert.equal((await c.call('DELETE', '/api/me', { password: 'parol12345' })).status, 200);
  assert.equal(Number(srv.db.prepare('SELECT COUNT(*) n FROM recovery_codes WHERE userId = ?').get(uid).n), 0, 'codes deleted with the account');
  assert.equal((await client().call('POST', '/api/auth/recover', { login, code: codes[0], password: 'yangiParol77' })).status, 401);
});
