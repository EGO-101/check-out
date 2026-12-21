// Platform API integration tests: a real server on a temp DB (path with a space), synthetic data only.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { tempDir } from './helpers.mjs';
import { startServer } from '../../apps/api/server.js';
import { prepareCard } from '../../packages/risk/identifiers.js';
import { Admin } from '../../apps/api/services/admin.js';

let srv; let dir;
before(async () => { dir = tempDir(); srv = await startServer({ port: 0, dataDir: dir, quiet: true, authRateLimit: { limit: 200, windowMs: 60_000 } }); });
after(async () => { await srv.close(); fs.rmSync(dir, { recursive: true, force: true }); });

function client() {
  const c = { cookie: '', csrf: '' };
  c.call = async (method, p, body, headers = {}) => {
    const r = await fetch(srv.origin + p, { method, headers: { 'content-type': 'application/json', origin: srv.origin, ...(c.cookie ? { cookie: c.cookie } : {}), ...(c.csrf ? { 'x-csrf-token': c.csrf } : {}), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
    const sc = r.headers.get('set-cookie'); if (sc) c.cookie = sc.split(';')[0];
    const j = await r.json().catch(() => null);
    if (j?.csrfToken) c.csrf = j.csrfToken;
    return { status: r.status, body: j };
  };
  return c;
}

test('[PLAT-A01] anonymous scan works; card scan needs a prepared hash, never a number', async () => {
  const c = client();
  const link = await c.call('POST', '/api/scan', { kind: 'link', input: 'paymee.uz/login' });
  assert.equal(link.status, 200);
  assert.equal(link.body.result.level, 'high');
  assert.ok(link.body.result.signals.some((s) => s.source === 'demo'), 'demo fixture is labelled demo');
  const raw = await c.call('POST', '/api/scan', { kind: 'card', input: '8600999900001116' });
  assert.equal(raw.status, 422, 'raw card number is refused');
  const p = await prepareCard('8600 9999 0000 1116');
  const ok = await c.call('POST', '/api/scan', { kind: 'card', input: p.card });
  assert.equal(ok.body.result.level, 'high');
  const seller = await c.call('POST', '/api/scan', { kind: 'seller', input: { note: 'free text' } });
  assert.equal(seller.status, 422, 'free text never goes to the server');
});

test('[PLAT-A02] cross-origin POST is refused', async () => {
  const c = client();
  const r = await c.call('POST', '/api/scan', { kind: 'link', input: 'a.uz' }, { origin: 'https://evil.example' });
  assert.equal(r.status, 403);
});

test('A configured but unimplemented external adapter cannot claim to be enabled', () => {
  const admin = new Admin(srv.db, { env: { WEB_RISK_API_KEY: 'synthetic-test', AI_API_KEY: 'synthetic-test' } });
  for (const id of ['google_web_risk', 'ai_explanations']) {
    const adapter = admin.integrations().find((a) => a.id === id);
    assert.equal(adapter.configured, true);
    assert.equal(adapter.available, false);
    assert.equal(adapter.enabled, false);
    assert.throws(() => admin.setIntegration('test', id, { enabled: true }), (e) => e.code === 'integration_not_implemented');
  }
});

test('[PLAT-A03] history: summaries are masked server-side; filters; delete; stats from own rows only', async () => {
  const a = client(); const b = client();
  await a.call('POST', '/api/auth/register', { login: 'alice_p', password: 'parol12345' });
  await b.call('POST', '/api/auth/register', { login: 'bob_p', password: 'parol12345' });
  const s = await a.call('POST', '/api/me/scans', { kind: 'card', level: 'high', score: 80, summary: 'karta 8600 9999 0000 1116 va hisob 20208000123456789012', signals: [{ id: 'rep_demo', sev: 'high' }, { id: 'bogus', sev: 'high' }] });
  assert.equal(s.status, 201);
  assert.ok(!/\d{8}/.test(s.body.scan.summary.replace(/\s/g, '')), s.body.scan.summary);
  assert.deepEqual(s.body.scan.signals.map((x) => x.id), ['rep_demo'], 'unknown rule ids are dropped');
  await a.call('POST', '/api/me/scans', { kind: 'link', level: 'low', score: 0, summary: 'payme.uz', signals: [] });
  srv.db.prepare('UPDATE scans SET at = ? WHERE id = ?').run(Date.parse('2026-12-18T23:00:00+05:00'), s.body.scan.id);
  srv.db.prepare("UPDATE scans SET at = ? WHERE kind = 'link' AND summary = 'payme.uz'").run(Date.parse('2026-12-19T00:00:00+05:00'));
  assert.deepEqual((await a.call('GET', '/api/me/scans?from=2026-12-18&to=2026-12-18')).body.scans.map(x => x.id), [s.body.scan.id]);
  assert.equal((await a.call('GET', '/api/me/scans?sort=oldest')).body.scans[0].id, s.body.scan.id);
  assert.equal((await a.call('GET', '/api/me/scans?sort=score')).body.scans[0].id, s.body.scan.id);
  assert.equal((await a.call('PUT', '/api/me/settings', { palette: 'golden' })).body.user.settings.palette, 'emerald');
  assert.equal((await a.call('PUT', '/api/me/settings', { palette: 'ruby', theme: 'light' })).body.user.settings.palette, 'ruby');
  assert.equal((await a.call('PUT', '/api/me/settings', { palette: 'emerald' })).body.user.settings.theme, 'light');
  assert.equal((await a.call('GET', '/api/me/scans?level=high')).body.scans.length, 1);
  assert.equal((await a.call('GET', '/api/me/scans?q=payme')).body.scans.length, 1);
  assert.equal((await b.call('GET', '/api/me/scans')).body.scans.length, 0, 'no cross-user leakage');
  const st = (await a.call('GET', '/api/me/stats')).body.stats;
  assert.equal(st.total, 2); assert.equal(st.byLevel.high, 1); assert.equal(st.signals, 1);
  assert.equal((await b.call('DELETE', `/api/me/scans/${s.body.scan.id}`)).status, 200);
  assert.equal((await a.call('GET', '/api/me/scans')).body.scans.length, 2, 'another user cannot delete');
  await a.call('DELETE', '/api/me/scans');
  assert.equal((await a.call('GET', '/api/me/scans')).body.scans.length, 0);
});

test('[PLAT-A04] purchase session: scans, notes, decision and timeline', async () => {
  const a = client();
  await a.call('POST', '/api/auth/register', { login: 'sess_user', password: 'parol12345' });
  const s = (await a.call('POST', '/api/me/sessions', { title: 'Yangi telefon xaridi' })).body.session;
  await a.call('POST', '/api/me/scans', { kind: 'link', level: 'high', score: 70, summary: 'paymee.uz', sessionId: s.id, signals: [] });
  await a.call('POST', `/api/me/sessions/${s.id}/notes`, { text: 'Sotuvchi video qo‘ng‘iroqdan bosh tortdi' });
  const d = (await a.call('POST', `/api/me/sessions/${s.id}/decision`, { decision: 'cancelled' })).body.session;
  assert.equal(d.status, 'closed');
  assert.deepEqual(d.events.map((e) => e.type), ['created', 'scan', 'note', 'decision']);
  assert.equal(d.scans.length, 1);
  assert.equal((await a.call('POST', `/api/me/sessions/${s.id}/decision`, { decision: 'maybe' })).status, 422);
});

test('[PLAT-A05] reports: consent required, pending first, moderation by role only, approved → unverified community signal', async () => {
  const user = client(); const anon = client(); const mod = client();
  await user.call('POST', '/api/auth/register', { login: 'reporter1', password: 'parol12345' });
  await mod.call('POST', '/api/auth/register', { login: 'moder1', password: 'parol12345' });
  const base = { incident: 'prepayment', targetKind: 'domain', targetKey: 'fake-shop-test.uz', description: 'Oldindan pul so‘radi va javob bermadi' };
  assert.equal((await user.call('POST', '/api/reports', base)).status, 422, 'consent required');
  const r = await user.call('POST', '/api/reports', { ...base, consent: true });
  assert.equal(r.body.report.status, 'pending');
  assert.equal((await anon.call('POST', '/api/reports', { ...base, consent: true })).status, 201, 'anonymous report allowed');
  assert.equal((await user.call('GET', '/api/admin/reports')).status, 403, 'user cannot moderate');
  // pending reports do not affect results yet
  assert.ok(!(await anon.call('POST', '/api/scan', { kind: 'link', input: 'fake-shop-test.uz' })).body.result.signals.some((s) => s.id === 'rep_community'));
  srv.db.prepare("UPDATE users SET role = 'moderator' WHERE login = 'moder1'").run();
  const q = (await mod.call('GET', '/api/admin/reports')).body.reports;
  assert.equal(q.length, 2);
  assert.equal((await mod.call('GET', '/api/admin/stats')).status, 403, 'moderator is not admin');
  for (const x of q) await mod.call('POST', `/api/admin/reports/${x.id}`, { decision: 'approved' });
  const after = (await anon.call('POST', '/api/scan', { kind: 'link', input: 'fake-shop-test.uz' })).body.result;
  const c = after.signals.find((s) => s.id === 'rep_community');
  assert.equal(c.params.count, 2);
  assert.equal(c.source, 'community');
  assert.ok((await user.call('GET', '/api/me/notifications')).body.notifications.some((n) => n.type === 'report_approved'));
});

test('[PLAT-A06] admin: rules change results; official integration cannot be enabled; audit records actions; roles guarded', async () => {
  const adm = client(); const u = client();
  await adm.call('POST', '/api/auth/register', { login: 'admin_t', password: 'parol12345' });
  await u.call('POST', '/api/auth/register', { login: 'plain_t', password: 'parol12345' });
  srv.db.prepare("UPDATE users SET role = 'admin' WHERE login = 'admin_t'").run();
  assert.equal((await u.call('PUT', '/api/admin/rules/link_shortener', { enabled: false })).status, 403);
  await adm.call('PUT', '/api/admin/rules/link_shortener', { enabled: false });
  assert.ok(!(await u.call('POST', '/api/scan', { kind: 'link', input: 'bit.ly/x' })).body.result.signals.some((s) => s.id === 'link_shortener'));
  await adm.call('PUT', '/api/admin/rules/link_shortener', { enabled: true });
  assert.equal((await adm.call('PUT', '/api/admin/integrations/official_card_registry', { enabled: true })).status, 409);
  assert.equal((await adm.call('PUT', '/api/admin/integrations/google_web_risk', { enabled: true })).status, 409, 'needs server-side key');
  await adm.call('PUT', '/api/admin/integrations/demo_fixtures', { enabled: false });
  assert.ok(!(await u.call('POST', '/api/scan', { kind: 'link', input: 'paymee.uz' })).body.result.signals.some((s) => s.id === 'rep_demo'), 'demo source switched off');
  await adm.call('PUT', '/api/admin/integrations/demo_fixtures', { enabled: true });
  assert.equal((await adm.call('PUT', '/api/admin/users/admin_t/role', { role: 'user' })).status, 409, 'cannot demote self');
  assert.equal((await adm.call('PUT', '/api/admin/users/plain_t/role', { role: 'moderator' })).status, 200);
  const audit = (await adm.call('GET', '/api/admin/audit')).body.audit.map((a) => a.action);
  for (const a of ['rule.update', 'integration.update', 'user.role', 'denied']) assert.ok(audit.includes(a), a);
  const integ = (await adm.call('GET', '/api/admin/integrations')).body.integrations;
  assert.ok(!JSON.stringify(integ).match(/key=|secret/i), 'no secret values returned');
});

test('[PLAT-A07] export contains only the user’s own data; account deletion cascades', async () => {
  const a = client();
  await a.call('POST', '/api/auth/register', { login: 'export_me', password: 'parol12345' });
  await a.call('POST', '/api/me/scans', { kind: 'phone', level: 'caution', score: 30, summary: '+7 ••• ••', signals: [] });
  const ex = (await a.call('GET', '/api/me/export')).body;
  assert.equal(ex.user.login, 'export_me');
  assert.equal(ex.scans.length, 1);
  assert.equal((await a.call('DELETE', '/api/me', { password: 'parol12345' })).status, 200);
  const n = srv.db.prepare("SELECT COUNT(*) AS n FROM scans s LEFT JOIN users u ON u.id = s.userId WHERE u.id IS NULL").get().n;
  assert.equal(Number(n), 0, 'no orphaned scans');
});

test('[PLAT-A08] public alerts and config are served; static pages carry CSP', async () => {
  const c = client();
  assert.ok((await c.call('GET', '/api/alerts')).body.alerts.length >= 3);
  const cfg = (await c.call('GET', '/api/config')).body;
  assert.equal(cfg.demo, true);
  const page = await fetch(srv.origin + '/');
  assert.match(page.headers.get('content-security-policy') || '', /default-src 'self'/);
});
