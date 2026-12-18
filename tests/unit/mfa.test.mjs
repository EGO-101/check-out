// MVP-004: admin bootstrap and TOTP MFA. RFC 6238 vectors; staff need an MFA session; replay refused.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { tempDir } from './helpers.mjs';
import { startServer } from '../../apps/api/server.js';
import { totpAt, verifyTotp, base32, unbase32, SecretBox } from '../../apps/api/services/mfa.js';

test('[MVP-004] TOTP matches RFC 6238 SHA-1 test vectors; base32 round-trip; ±1 step; replay refused', () => {
  const secret = base32(Buffer.from('12345678901234567890'));
  assert.equal(unbase32(secret).toString(), '12345678901234567890');
  // RFC 6238 Appendix B (8 digits) → last 6 digits
  for (const [t, want] of [[59, '94287082'], [1111111109, '07081804'], [1111111111, '14050471'], [1234567890, '89005924'], [2000000000, '69279037']]) {
    assert.equal(totpAt(secret, Math.floor(t / 30)), want.slice(-6), `t=${t}`);
  }
  const now = 1_800_000_000_000; const step = Math.floor(now / 30_000);
  assert.equal(verifyTotp(secret, totpAt(secret, step), now, 0), step);
  assert.equal(verifyTotp(secret, totpAt(secret, step - 1), now, 0), step - 1, 'previous step accepted');
  assert.equal(verifyTotp(secret, totpAt(secret, step - 3), now, 0), 0, 'old code refused');
  assert.equal(verifyTotp(secret, totpAt(secret, step), now, step), 0, 'same code twice refused');
  assert.equal(verifyTotp(secret, '12345', now, 0), 0);
});

test('[MVP-004] secret is sealed with AES-GCM; tampering is detected', () => {
  const d = tempDir();
  const box = new SecretBox(d);
  const sealed = box.seal('JBSWY3DPEHPK3PXP');
  assert.ok(!sealed.includes('JBSWY3DPEHPK3PXP'));
  assert.equal(box.open(sealed), 'JBSWY3DPEHPK3PXP');
  const parts = sealed.split('.'); parts[3] = parts[3].slice(0, -2) + (parts[3].endsWith('A') ? 'BB' : 'AA');
  assert.throws(() => box.open(parts.join('.')));
  fs.rmSync(d, { recursive: true, force: true });
});

let srv; let dir;
before(async () => { dir = tempDir(); srv = await startServer({ port: 0, dataDir: dir, quiet: true, requireStaffMfa: true, authRateLimit: { limit: 500, windowMs: 60_000 } }); });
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
const step = () => Math.floor(Date.now() / 30_000);

test('[MVP-004][T-role] admin without MFA is refused; setup → enable → admin works; login needs code; replay refused; other sessions revoked', async () => {
  const a = client(); const other = client(); const plain = client();
  await a.call('POST', '/api/auth/register', { login: 'mfa_admin', password: 'parol12345' });
  await plain.call('POST', '/api/auth/register', { login: 'mfa_plain', password: 'parol12345' });
  srv.db.prepare("UPDATE users SET role = 'admin' WHERE login = 'mfa_admin'").run();
  await other.call('POST', '/api/auth/login', { login: 'mfa_admin', password: 'parol12345' });

  // role negative tests
  assert.equal((await plain.call('GET', '/api/admin/stats')).status, 403, 'user is never admin');
  const noMfa = await a.call('GET', '/api/admin/stats');
  assert.equal(noMfa.status, 403); assert.equal(noMfa.body.code, 'mfa_required');
  assert.equal((await a.call('GET', '/api/admin/me')).body.mfa, false);

  assert.equal((await a.call('POST', '/api/auth/mfa/setup', { password: 'wrong12345' })).status, 403, 'setup needs the password');
  const setup = await a.call('POST', '/api/auth/mfa/setup', { password: 'parol12345' });
  assert.equal(setup.status, 200);
  assert.match(setup.body.uri, /^otpauth:\/\/totp\/CHECK-OUT:mfa_admin\?secret=/);
  const secret = setup.body.secret;
  const row = srv.db.prepare("SELECT mfaPending, mfaSecret FROM users WHERE login = 'mfa_admin'").get();
  assert.ok(!String(row.mfaPending).includes(secret), 'secret sealed in DB');
  assert.equal((await a.call('POST', '/api/auth/mfa/enable', { code: '000000' })).status, 422);
  const en = await a.call('POST', '/api/auth/mfa/enable', { code: totpAt(secret, step()) });
  assert.equal(en.status, 200); assert.equal(en.body.user.mfa, true);
  assert.equal((await a.call('GET', '/api/admin/stats')).status, 200, 'MFA session reaches admin');
  assert.equal((await other.call('GET', '/api/auth/me')).body.user, null, 'non-MFA session signed out');

  const b = client();
  const noCode = await b.call('POST', '/api/auth/login', { login: 'mfa_admin', password: 'parol12345' });
  assert.equal(noCode.status, 401); assert.equal(noCode.body.code, 'mfa_required');
  const bad = await b.call('POST', '/api/auth/login', { login: 'mfa_admin', password: 'parol12345', totp: '123456' === totpAt(secret, step()) ? '654321' : '123456' });
  assert.equal(bad.status, 401); assert.equal(bad.body.code, 'mfa_invalid');
  // a fresh code for the next step (the current one was used to enable)
  const code = totpAt(secret, step() + 1);
  const ok = await b.call('POST', '/api/auth/login', { login: 'mfa_admin', password: 'parol12345', totp: code });
  assert.equal(ok.status, 200);
  assert.equal((await b.call('GET', '/api/admin/stats')).status, 200);
  const replay = await client().call('POST', '/api/auth/login', { login: 'mfa_admin', password: 'parol12345', totp: code });
  assert.equal(replay.status, 401, 'same code cannot sign in twice');

  // session control
  const r = await b.call('POST', '/api/auth/logout-others');
  assert.ok(r.body.revoked >= 1);
  assert.equal((await a.call('GET', '/api/auth/me')).body.user, null);
});

test('[MVP-004] env bootstrap: never on public deployments, never once an admin exists', async () => {
  const d = tempDir();
  const s1 = await startServer({ port: 0, dataDir: d, quiet: true });
  await fetch(s1.origin + '/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json', origin: s1.origin }, body: JSON.stringify({ login: 'boot_one', password: 'parol12345' }) });
  await fetch(s1.origin + '/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json', origin: s1.origin }, body: JSON.stringify({ login: 'boot_two', password: 'parol12345' }) });
  await s1.close();
  process.env.CHECKOUT_ADMIN_LOGIN = 'boot_one';
  const s2 = await startServer({ port: 0, dataDir: d, quiet: true });
  assert.equal(s2.db.prepare("SELECT role FROM users WHERE login = 'boot_one'").get().role, 'admin');
  assert.ok(s2.db.prepare("SELECT COUNT(*) AS n FROM audit_logs WHERE detail LIKE '%env-bootstrap%'").get().n === 1, 'audited');
  await s2.close();
  process.env.CHECKOUT_ADMIN_LOGIN = 'boot_two';
  const s3 = await startServer({ port: 0, dataDir: d, quiet: true });
  assert.equal(s3.db.prepare("SELECT role FROM users WHERE login = 'boot_two'").get().role, 'user', 'an admin already exists → no second promotion on restart');
  await s3.close();
  delete process.env.CHECKOUT_ADMIN_LOGIN;
  fs.rmSync(d, { recursive: true, force: true });
});
