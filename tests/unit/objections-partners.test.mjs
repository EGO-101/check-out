// Stage 3: owner objections ride on the MVP-022 moderation (accept → approved reports reopened, signal
// drops); partner requests are validated, consented, masked and admin-only.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { tempDir } from './helpers.mjs';
import { startServer } from '../../apps/api/server.js';

let srv; let dir;
before(async () => { dir = tempDir(); srv = await startServer({ port: 0, dataDir: dir, quiet: true, authRateLimit: { limit: 500, windowMs: 60_000 }, reportRateLimit: { limit: 500, windowMs: 60_000 } }); });
after(async () => { await srv.close(); fs.rmSync(dir, { recursive: true, force: true }); });
function client() {
  const c = { cookie: '', csrf: '' };
  c.call = async (method, p, body) => {
    const r = await fetch(srv.origin + p, { method, headers: { 'content-type': 'application/json', origin: srv.origin, ...(c.cookie ? { cookie: c.cookie } : {}), ...(c.csrf ? { 'x-csrf-token': c.csrf } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    const sc = r.headers.get('set-cookie'); if (sc) c.cookie = sc.split(';')[0];
    const j = await r.json().catch(() => null); if (j?.csrfToken) c.csrf = j.csrfToken;
    return { status: r.status, body: j };
  };
  return c;
}
let n = 0;
async function user(role = 'user') { const c = client(); const login = `op_t${++n}`; await c.call('POST', '/api/auth/register', { login, password: 'parol12345' }); if (role !== 'user') srv.db.prepare('UPDATE users SET role = ? WHERE login = ?').run(role, login); return c; }
const count = async (c, d) => (await c.call('POST', '/api/scan', { kind: 'link', input: d })).body.result.signals.find((s) => s.id === 'rep_community')?.params.count ?? 0;

test('[OBJ-1] owner objection → moderator accepts → approved reports reopened through MVP-022, signal drops', async () => {
  const mod = await user('moderator'); const a = await user(); const b = await user(); const owner = await user();
  for (const c of [a, b]) {
    const r = (await c.call('POST', '/api/reports', { incident: 'fake_shop', targetKind: 'domain', targetKey: 'honest-shop.uz', description: 'Tovar kelmadi deb o‘yladim', consent: true })).body.report;
    await mod.call('POST', `/api/admin/reports/${r.id}`, { decision: 'approved' });
  }
  assert.equal(await count(owner, 'honest-shop.uz'), 2);
  assert.equal((await owner.call('POST', '/api/reports/objection', { targetKind: 'domain', targetKey: 'honest-shop.uz', text: 'qisqa', consent: true })).status, 422);
  assert.equal((await owner.call('POST', '/api/reports/objection', { targetKind: 'domain', targetKey: 'honest-shop.uz', text: 'Bu mening rasmiy do‘konim, buyurtmalar o‘z vaqtida topshirilgan', consent: false })).status, 422);
  const o = await owner.call('POST', '/api/reports/objection', { targetKind: 'domain', targetKey: 'honest-shop.uz', text: 'Bu mening rasmiy do‘konim, buyurtmalar o‘z vaqtida topshirilgan', consent: true });
  assert.equal(o.status, 201); assert.equal(o.body.objection.approvedReports, 2);
  assert.equal((await client().call('POST', '/api/reports/objection', { targetKind: 'domain', targetKey: 'honest-shop.uz', text: 'Ikkinchi marta yozyapman, iltimos ko‘ring', consent: true })).status, 409, 'one open objection per target');
  assert.equal((await owner.call('GET', '/api/admin/objections')).status, 403, 'queue is staff-only');
  const q = (await mod.call('GET', '/api/admin/objections')).body.objections;
  assert.equal(q.length, 1);
  const d = await mod.call('POST', `/api/admin/objections/${q[0].id}`, { decision: 'accept', reason: 'dalillar tekshirildi' });
  assert.equal(d.body.objection.status, 'accepted'); assert.equal(d.body.objection.reopened, 2);
  assert.equal(await count(owner, 'honest-shop.uz'), 0, 'contested reports stop counting');
  assert.deepEqual((await owner.call('GET', '/api/me/objections')).body.objections.map((x) => x.status), ['accepted']);
  const hist = srv.db.prepare("SELECT COUNT(*) n FROM moderation_actions WHERE action = 'reopen'").get().n;
  assert.equal(Number(hist), 2, 'same audit trail as MVP-022');
  assert.equal((await mod.call('POST', `/api/admin/objections/${q[0].id}`, { decision: 'dismiss', reason: 'x2' })).status, 409);
});

test('[PART-1] partner request: consent and contact required, stored masked, admin-only listing', async () => {
  const anon = client();
  assert.equal((await anon.call('POST', '/api/partners/request', { org: 'Bank', name: 'Ali', contact: 'yo‘q', consent: true })).status, 422);
  assert.equal((await anon.call('POST', '/api/partners/request', { org: 'Bank', name: 'Ali', contact: 'ali@bank.example', consent: false })).status, 422);
  const r = await anon.call('POST', '/api/partners/request', { org: 'Demo Bank', kind: 'bank', name: 'Ali Valiyev', contact: 'ali@bank.example', message: 'On-premise kerak. Test karta 8600 1234 5678 9012', onPremise: true, consent: true });
  assert.equal(r.status, 201);
  const u = await user();
  assert.equal((await u.call('GET', '/api/admin/partners')).status, 403);
  const adm = await user('admin');
  const list = (await adm.call('GET', '/api/admin/partners')).body.requests;
  assert.equal(list[0].org, 'Demo Bank'); assert.equal(list[0].onPremise, true);
  assert.ok(!list[0].message.includes('5678'), 'card numbers masked in stored text');
});
