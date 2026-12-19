// MVP-021 Session Intelligence: identity mismatch across one purchase + ownership (T27) + deletion policy (M08).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { tempDir } from './helpers.mjs';
import { startServer } from '../../apps/api/server.js';
import { intelligence, checkPhone, checkUsername, checkMessage, maskPhoneDisplay } from '../../packages/risk/checks.js';

test('[MVP-021] identity mismatch: different phones / Telegram accounts in one session → signals with masked evidence', async () => {
  const p1 = await checkPhone('+998 90 123 45 67'); const p2 = await checkPhone('+998 91 765 43 21');
  const u1 = await checkUsername('@seller_uz'); const u2 = await checkUsername('@seller_uz_shop');
  const out = intelligence([{ kind: 'phone', result: p1 }, { kind: 'phone', result: p2 }, { kind: 'username', result: u1 }, { kind: 'username', result: u2 }]);
  const ids = out.checks.map((c) => c.id);
  assert.ok(ids.includes('intel_phone_mismatch') && ids.includes('intel_user_mismatch'), ids.join());
  assert.ok(out.signals.some((s) => s.id === 'intel_phone_mismatch') && out.signals.some((s) => s.id === 'intel_user_mismatch'));
  const phoneList = String(out.checks.find((c) => c.id === 'intel_phone_mismatch').params.list);
  assert.ok(!/123|765/.test(phoneList), `phones masked in evidence: ${phoneList}`);
  assert.notEqual(out.level, 'low');
  // same contact twice (different spelling) → consistent, no signal
  const same = intelligence([{ kind: 'phone', result: p1 }, { kind: 'phone', result: await checkPhone('998901234567') }, { kind: 'username', result: u1 }, { kind: 'username', result: await checkUsername('@Seller_UZ') }]);
  assert.deepEqual(same.checks.filter((c) => !c.ok), [], JSON.stringify(same.checks));
  // contacts inside chat messages are compared too
  const m1 = await checkMessage('Yozing @seller_uz, tel +998 90 123 45 67'); const m2 = await checkMessage('Endi @seller_uz_shop ga yozing');
  assert.ok(intelligence([{ kind: 'message', result: m1 }, { kind: 'message', result: m2 }]).checks.some((c) => c.id === 'intel_user_mismatch'));
  assert.equal(maskPhoneDisplay('+998 90 123 45 67'), '+998 90 ••• •• 67');
});

let srv; let dir;
before(async () => { dir = tempDir(); srv = await startServer({ port: 0, dataDir: dir, quiet: true, authRateLimit: { limit: 200, windowMs: 60_000 } }); });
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

test('[MVP-021][T27] ownership: another user gets the same 404 as a non-existent session; no data, no existence leak', async () => {
  const a = client(); const b = client();
  await a.call('POST', '/api/auth/register', { login: 'sess_owner', password: 'parol12345' });
  await b.call('POST', '/api/auth/register', { login: 'sess_other', password: 'parol12345' });
  const s = (await a.call('POST', '/api/me/sessions', { title: 'iPhone 13, OLX' })).body.session;
  await a.call('POST', '/api/me/scans', { kind: 'phone', level: 'caution', score: 40, summary: '+998 90 ••• •• 67', sessionId: s.id, signals: [] });
  const ghost = 'S-0000000000000000';
  const probes = [['GET', ''], ['DELETE', ''], ['POST', '/notes', { text: 'x' }], ['POST', '/decision', { decision: 'paid' }]];
  for (const [method, sub, body] of probes) {
    const real = await b.call(method, `/api/me/sessions/${s.id}${sub}`, body);
    const none = await b.call(method, `/api/me/sessions/${ghost}${sub}`, body);
    if (method === 'DELETE') { assert.equal(real.status, 200); assert.deepEqual(real.body, none.body, 'delete is a no-op either way'); continue; }
    assert.equal(real.status, 404, `${method} ${sub}`); const strip = (x) => { const { correlationId, ...rest } = x || {}; return rest; };
    assert.deepEqual(strip(real.body), strip(none.body), `${method} ${sub}: same answer as missing`);
  }
  const inject = await b.call('POST', '/api/me/scans', { kind: 'phone', level: 'low', score: 0, summary: 'x', sessionId: s.id, signals: [] });
  assert.equal(inject.status, 404, 'cannot add a check to someone else’s session');
  assert.deepEqual((await b.call('GET', '/api/me/sessions')).body.sessions, []);
  const exp = JSON.stringify((await b.call('GET', '/api/me/export')).body);
  assert.ok(!exp.includes(s.id) && !exp.includes('iPhone'), 'export of B has nothing of A');
  const mine = (await a.call('GET', `/api/me/sessions/${s.id}`)).body.session;
  assert.equal(mine.scans.length, 1); assert.equal(mine.decision, '', 'B could not decide for A');
});

test('[MVP-021][M08] deleting a session deletes its stored checks; other history stays', async () => {
  const a = client();
  await a.call('POST', '/api/auth/register', { login: 'sess_delete', password: 'parol12345' });
  const s = (await a.call('POST', '/api/me/sessions', { title: 'Divan' })).body.session;
  await a.call('POST', '/api/me/scans', { kind: 'username', level: 'unknown', score: 0, summary: '@seller_uz', sessionId: s.id, signals: [] });
  await a.call('POST', '/api/me/scans', { kind: 'username', level: 'unknown', score: 0, summary: '@other_check', signals: [] });
  assert.equal((await a.call('DELETE', `/api/me/sessions/${s.id}`)).status, 200);
  const left = (await a.call('GET', '/api/me/scans')).body.scans.map((x) => x.summary);
  assert.deepEqual(left, ['@other_check']);
  assert.equal(Number(srv.db.prepare('SELECT COUNT(*) n FROM scans WHERE sessionId = ?').get(s.id).n), 0);
});
