// MVP-022: report moderation and anti-abuse — duplicates, one-reporter-one-vote, concurrent moderators,
// appeal by a second moderator, reopen on objection, expiry and signal recalculation. Synthetic data only.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { tempDir } from './helpers.mjs';
import { startServer } from '../../apps/api/server.js';
import { openDb, MIGRATIONS } from '../../apps/api/db.js';

let srv; let dir;
before(async () => { dir = tempDir(); srv = await startServer({ port: 0, dataDir: dir, quiet: true, authRateLimit: { limit: 500, windowMs: 60_000 }, reportRateLimit: { limit: 500, windowMs: 60_000 } }); });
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
async function user(role = 'user') {
  const c = client(); const login = `mod_t${++n}`;
  await c.call('POST', '/api/auth/register', { login, password: 'parol12345' });
  if (role !== 'user') srv.db.prepare('UPDATE users SET role = ? WHERE login = ?').run(role, login);
  return c;
}
const report = (domain, extra = {}) => ({ incident: 'prepayment', targetKind: 'domain', targetKey: domain, description: 'Oldindan pul so‘radi, keyin javob bermadi', consent: true, ...extra });
const communityCount = async (c, domain) => (await c.call('POST', '/api/scan', { kind: 'link', input: domain })).body.result.signals.find((s) => s.id === 'rep_community')?.params.count ?? 0;

test('[MVP-022] duplicate: same reporter cannot open a second report on the same target (account and anonymous)', async () => {
  const u = await user();
  assert.equal((await u.call('POST', '/api/reports', report('dup-shop.uz'))).status, 201);
  const again = await u.call('POST', '/api/reports', report('dup-shop.uz', { incident: 'fake_shop', description: 'Boshqacha matn bilan qayta yubordim' }));
  assert.equal(again.status, 409); assert.equal(again.body.code, 'report_duplicate');
  const anon = client();
  assert.equal((await anon.call('POST', '/api/reports', report('dup-shop.uz'))).status, 201, 'a different reporter is not a duplicate');
  assert.equal((await anon.call('POST', '/api/reports', report('dup-shop.uz'))).status, 409, 'same address, anonymous');
  assert.equal((await u.call('POST', '/api/reports', report('other-shop.uz'))).status, 201, 'another target is fine');
  const rows = srv.db.prepare("SELECT reporterKey FROM reports WHERE targetKey = 'dup-shop.uz'").all();
  assert.ok(rows.every((r) => /^[0-9a-f]{64}$/.test(r.reporterKey)), 'reporter key is a salted hash, never an IP or id');
  assert.ok(!JSON.stringify(rows).includes('127.0.0.1'));
});

test('[MVP-022] one reporter, one vote: repeated approved rows from one reporter count once', async () => {
  const mod = await user('moderator');
  const a = await user(); const b = await user();
  const ra = (await a.call('POST', '/api/reports', report('vote-shop.uz'))).body.report;
  const rb = (await b.call('POST', '/api/reports', report('vote-shop.uz'))).body.report;
  for (const r of [ra, rb]) assert.equal((await mod.call('POST', `/api/admin/reports/${r.id}`, { decision: 'approved', expectedVersion: 1 })).status, 200);
  assert.equal(await communityCount(a, 'vote-shop.uz'), 2);
  // A row slipping past the duplicate check (e.g. via an old client) from reporter A adds nothing.
  const key = srv.db.prepare('SELECT reporterKey FROM reports WHERE id = ?').get(ra.id).reporterKey;
  srv.db.prepare("INSERT INTO reports (id, incident, targetKind, targetKey, description, status, createdAt, reporterKey, updatedAt) VALUES ('R-00000000000000aa', 'prepayment', 'domain', 'vote-shop.uz', 'qo‘shimcha nusxa yozuvi', 'approved', ?, ?, ?)").run(Date.now(), key, Date.now());
  assert.equal(await communityCount(a, 'vote-shop.uz'), 2);
});

test('[MVP-022] concurrency: two moderators deciding at once produce exactly one outcome', async () => {
  const m1 = await user('moderator'); const m2 = await user('moderator');
  const u = await user();
  for (let i = 0; i < 5; i++) {
    const r = (await u.call('POST', '/api/reports', report(`race-${i}.uz`))).body.report;
    const [x, y] = await Promise.all([
      m1.call('POST', `/api/admin/reports/${r.id}`, { decision: 'approved', expectedVersion: 1 }),
      m2.call('POST', `/api/admin/reports/${r.id}`, { decision: 'rejected', expectedVersion: 1, reason: 'dalil yetarli emas' }),
    ]);
    const codes = [x.status, y.status].sort();
    assert.deepEqual(codes, [200, 409], `round ${i}: one wins, one conflicts`);
    const loser = x.status === 409 ? x : y;
    assert.equal(loser.body.code, 'report_conflict');
    const winner = x.status === 200 ? x : y;
    const row = srv.db.prepare('SELECT status, version FROM reports WHERE id = ?').get(r.id);
    assert.equal(row.status, winner.body.report.status);
    assert.equal(row.version, 2);
    const finals = srv.db.prepare("SELECT COUNT(*) n FROM moderation_actions WHERE reportId = ? AND action IN ('approved','rejected')").get(r.id).n;
    assert.equal(Number(finals), 1, 'one final decision in the audit trail');
  }
  // a stale version is refused even when sequential
  const r = (await u.call('POST', '/api/reports', report('stale.uz'))).body.report;
  assert.equal((await m1.call('POST', `/api/admin/reports/${r.id}`, { decision: 'review', expectedVersion: 1 })).status, 200);
  const stale = await m2.call('POST', `/api/admin/reports/${r.id}`, { decision: 'approved', expectedVersion: 1 });
  assert.equal(stale.status, 409); assert.equal(stale.body.code, 'report_conflict');
  assert.equal((await m2.call('POST', `/api/admin/reports/${r.id}`, { decision: 'approved', expectedVersion: 2 })).status, 200);
  const closed = await m1.call('POST', `/api/admin/reports/${r.id}`, { decision: 'rejected' });
  assert.equal(closed.status, 409); assert.equal(closed.body.code, 'report_closed', 'a decided report changes only through appeal/reopen');
});

test('[MVP-022] appeal: reporter contests a rejection once; another moderator decides; history is audited', async () => {
  const m1 = await user('moderator'); const m2 = await user('moderator');
  const u = await user(); const stranger = await user();
  const r = (await u.call('POST', '/api/reports', report('appeal-shop.uz'))).body.report;
  assert.equal((await u.call('POST', `/api/me/reports/${r.id}/appeal`, { text: 'Hali qaror yo‘q, lekin baribir' })).status, 409, 'nothing to appeal while pending');
  await m1.call('POST', `/api/admin/reports/${r.id}`, { decision: 'rejected', reason: 'dalil yo‘q' });
  const mine = (await u.call('GET', '/api/me/reports')).body.reports.find((x) => x.id === r.id);
  assert.equal(mine.canAppeal, true);
  assert.equal((await u.call('POST', `/api/me/reports/${r.id}/appeal`, { text: 'qisqa' })).status, 422);
  assert.equal((await stranger.call('POST', `/api/me/reports/${r.id}/appeal`, { text: 'Bu meniki emas, lekin urinaman' })).status, 404);
  const ap = await u.call('POST', `/api/me/reports/${r.id}/appeal`, { text: 'Chek va yozishma skrinshoti bor, qayta ko‘ring' });
  assert.equal(ap.status, 200); assert.equal(ap.body.report.status, 'appealed');
  assert.ok((await m2.call('GET', '/api/admin/reports')).body.reports.some((x) => x.id === r.id && x.status === 'appealed' && x.appealText), 'appeal is back in the open queue');
  const self = await m1.call('POST', `/api/admin/reports/${r.id}`, { decision: 'rejected' });
  assert.equal(self.status, 409); assert.equal(self.body.code, 'appeal_needs_other_moderator');
  assert.equal((await m2.call('POST', `/api/admin/reports/${r.id}`, { decision: 'approved' })).status, 200);
  assert.equal(await communityCount(u, 'appeal-shop.uz'), 1);
  assert.equal((await u.call('POST', `/api/me/reports/${r.id}/appeal`, { text: 'Yana bir marta urinib ko‘raman' })).status, 409, 'one appeal only');
  const hist = (await m1.call('GET', `/api/admin/reports/${r.id}/history`)).body.history.map((h) => h.action);
  assert.deepEqual(hist, ['submit', 'rejected', 'appeal', 'approved']);
  assert.equal((await u.call('GET', `/api/admin/reports/${r.id}/history`)).status, 403, 'history is staff-only');
});

test('[MVP-022] objection: an approved report can be reopened with a reason; the public signal is recalculated', async () => {
  const m1 = await user('moderator'); const m2 = await user('moderator');
  const u = await user();
  const r = (await u.call('POST', '/api/reports', report('objection.uz'))).body.report;
  await m1.call('POST', `/api/admin/reports/${r.id}`, { decision: 'approved' });
  assert.equal(await communityCount(u, 'objection.uz'), 1);
  assert.equal((await m2.call('POST', `/api/admin/reports/${r.id}`, { decision: 'reopen' })).status, 422, 'reason required');
  assert.equal((await m2.call('POST', `/api/admin/reports/${r.id}`, { decision: 'reopen', reason: 'egasi e’tiroz bildirdi' })).body.report.status, 'appealed');
  assert.equal(await communityCount(u, 'objection.uz'), 0, 'a contested report stops counting');
  assert.equal((await m2.call('POST', `/api/admin/reports/${r.id}`, { decision: 'rejected', reason: 'e’tiroz asosli' })).status, 200);
  assert.equal(await communityCount(u, 'objection.uz'), 0);
});

test('[MVP-022] expiry: stale pending and aged approved reports expire; the signal drops', async () => {
  const mod = await user('moderator'); const u = await user(); const v = await user();
  const old = (await u.call('POST', '/api/reports', report('expire-old.uz'))).body.report;
  const appr = (await v.call('POST', '/api/reports', report('expire-appr.uz'))).body.report;
  await mod.call('POST', `/api/admin/reports/${appr.id}`, { decision: 'approved' });
  assert.equal(await communityCount(u, 'expire-appr.uz'), 1);
  const day = 86400_000;
  srv.db.prepare('UPDATE reports SET updatedAt = ?, createdAt = ? WHERE id = ?').run(Date.now() - 31 * day, Date.now() - 31 * day, old.id);
  srv.db.prepare('UPDATE reports SET moderatedAt = ? WHERE id = ?').run(Date.now() - 366 * day, appr.id);
  assert.ok(srv.community.expire() >= 2);
  assert.equal(srv.db.prepare('SELECT status FROM reports WHERE id = ?').get(old.id).status, 'expired');
  assert.equal(await communityCount(u, 'expire-appr.uz'), 0, 'signal recalculated');
  const late = await mod.call('POST', `/api/admin/reports/${old.id}`, { decision: 'approved' });
  assert.equal(late.status, 409); assert.equal(late.body.code, 'report_expired');
  assert.equal((await u.call('POST', '/api/reports', report('expire-old.uz'))).status, 201, 'an expired report does not block a fresh one');
});

test('[MVP-022] moderator hints: reused evidence and bursts on one target are flagged, never shown publicly', async () => {
  const mod = await user('moderator');
  const a = await user(); const b = await user();
  const ev = 'https://t.me/c/123/456 chek nusxasi';
  await a.call('POST', '/api/reports', report('flag-shop.uz', { evidence: ev }));
  const rb = (await b.call('POST', '/api/reports', report('flag-shop.uz', { evidence: ev }))).body.report;
  const now = Date.now();
  for (let i = 0; i < 5; i++) srv.db.prepare("INSERT INTO reports (id, incident, targetKind, targetKey, description, createdAt, reporterKey, updatedAt) VALUES (?, 'prepayment', 'domain', 'flag-shop.uz', 'ommaviy shikoyat matni', ?, ?, ?)").run(`R-00000000000001${i}0`, now, `bulk${i}`, now);
  const row = (await mod.call('GET', '/api/admin/reports')).body.reports.find((x) => x.id === rb.id);
  assert.ok(row.flags.includes('evidence_reused'));
  assert.ok(row.flags.includes('burst'));
  assert.ok(row.sameTarget >= 6);
  const mine = (await b.call('GET', '/api/me/reports')).body.reports.find((x) => x.id === rb.id);
  assert.equal(mine.flags, undefined, 'reporters never see moderator hints');
});

test('[MVP-022] 009_moderation keeps existing reports (status, text) and marks them as legacy reporters', () => {
  const d = tempDir();
  try {
    const file = path.join(d, 'legacy.db');
    const idx = MIGRATIONS.findIndex((m) => m.id === '009_moderation');
    const db = openDb(file, { upTo: idx });
    db.prepare("INSERT INTO reports (id, incident, targetKind, targetKey, description, status, createdAt) VALUES ('R-0000000000000bbb', 'phishing_link', 'domain', 'legacy.uz', 'eski shikoyat matni', 'approved', 5)").run();
    db.close();
    const db2 = openDb(file);
    const r = db2.prepare("SELECT * FROM reports WHERE id = 'R-0000000000000bbb'").get();
    assert.equal(r.status, 'approved'); assert.equal(r.description, 'eski shikoyat matni');
    assert.equal(r.version, 1); assert.equal(r.reporterKey, 'legacy:R-0000000000000bbb');
    assert.throws(() => db2.prepare("UPDATE reports SET status = 'bogus' WHERE id = 'R-0000000000000bbb'").run(), /CHECK/);
    db2.close();
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});
