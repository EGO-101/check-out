// MVP-001 regression: a full (synthetic) card number must never be stored or returned by the
// report API — not in targetDisplay, description, evidence, the DB file, user export, moderator
// queue or the log. Synthetic test numbers only (Luhn-valid, never issued).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { tempDir } from './helpers.mjs';
import { startServer } from '../../apps/api/server.js';
import { openDb, migrate } from '../../apps/api/db.js';
import { prepareCard } from '../../packages/risk/identifiers.js';
import { maskPan, safeCardDisplay, containsFullPan } from '../../apps/api/services/privacy.js';

const PANS = ['8600999900001116', '9860999900002224', '4111111111111111', '6262000000000000', '5614681234567890123', '3782822463100'];
const FULL = '8600999900001116';

let srv; let dir; const logs = [];
before(async () => {
  dir = tempDir();
  srv = await startServer({ port: 0, dataDir: dir, quiet: true, log: (e) => logs.push(JSON.stringify(e)), authRateLimit: { limit: 200, windowMs: 60_000 }, reportRateLimit: { limit: 100, windowMs: 60_000 } });
});
after(async () => { await srv.close(); fs.rmSync(dir, { recursive: true, force: true }); });

function client() {
  const c = { cookie: '', csrf: '' };
  c.call = async (method, p, body) => {
    const r = await fetch(srv.origin + p, { method, headers: { 'content-type': 'application/json', origin: srv.origin, ...(c.cookie ? { cookie: c.cookie } : {}), ...(c.csrf ? { 'x-csrf-token': c.csrf } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    const sc = r.headers.get('set-cookie'); if (sc) c.cookie = sc.split(';')[0];
    const text = await r.text();
    let j = null; try { j = JSON.parse(text); } catch { /* not json */ }
    if (j?.csrfToken) c.csrf = j.csrfToken;
    return { status: r.status, body: j, text };
  };
  return c;
}

/** every 13–19 digit run, ignoring spaces/dashes between digits; opaque ids, SHA-256 keys and JSON number fields (timestamps), UUIDs are not card numbers */
const hasPan = (s) => containsFullPan(String(s).replace(/\b[0-9a-f]{64}\b/g, '#').replace(/\b[A-Z]-[0-9a-f]{12,16}\b/g, '#').replace(/":\d+/g, '":#').replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, '#'));

test('[MVP-001] policy helpers: mask keeps first4/last4 only; display whitelist', () => {
  for (const p of PANS) {
    const m = maskPan(`karta ${p} ga tashlang`);
    assert.ok(!hasPan(m), `masked: ${m}`);
    assert.ok(m.includes(p.slice(0, 4)) && m.includes(p.slice(-4)));
  }
  assert.equal(maskPan('8600 9999 0000 1116'), '8600 •••• •••• 1116');
  assert.equal(maskPan('8600-9999-0000-1116'), '8600 •••• •••• 1116');
  assert.equal(maskPan('+998 90 123 45 67'), '+998 90 123 45 67', 'phone untouched');
  assert.equal(safeCardDisplay('8600 •••• •••• 1116'), '8600 •••• •••• 1116');
  assert.equal(safeCardDisplay(FULL), '8600 •••• •••• 1116', 'full number is re-masked, not stored');
  assert.equal(safeCardDisplay('8600 9999 0000 1116'), '8600 •••• •••• 1116');
  assert.equal(safeCardDisplay('86009999 •••• 1116'), '', 'extra digits in a "masked" value are refused');
  assert.equal(safeCardDisplay('hello'), '');
});

test('[MVP-001][T15] full card number in targetDisplay/description/evidence never reaches DB, API, export, admin or log', async () => {
  const user = client(); const mod = client();
  await user.call('POST', '/api/auth/register', { login: 'pan_user', password: 'parol12345' });
  await mod.call('POST', '/api/auth/register', { login: 'pan_mod', password: 'parol12345' });
  srv.db.prepare("UPDATE users SET role = 'moderator' WHERE login = 'pan_mod'").run();
  const p = await prepareCard('8600 9999 0000 1116');
  const r = await user.call('POST', '/api/reports', {
    incident: 'card_request', targetKind: 'card', targetKey: p.card.hash,
    targetDisplay: FULL, // attacker / buggy client sends the full number
    description: `Sotuvchi 8600 9999 0000 1116 kartaga oldindan pul so‘radi, keyin 4111-1111-1111-1111 ni ham berdi`,
    evidence: `skrinshotda 9860999900002224 yozilgan`,
    consent: true,
  });
  assert.equal(r.status, 201, r.text);
  assert.ok(!hasPan(r.text), 'submit response');

  const mine = await user.call('GET', '/api/me/reports');
  assert.ok(!hasPan(mine.text), 'my reports');
  assert.equal(mine.body.reports[0].targetDisplay, '8600 •••• •••• 1116');
  const exp = await user.call('GET', '/api/me/export');
  assert.ok(!hasPan(exp.text), 'export');
  const q = await mod.call('GET', '/api/admin/reports');
  assert.equal(q.status, 200);
  assert.ok(!hasPan(q.text), 'moderator queue');
  const row = srv.db.prepare('SELECT * FROM reports').all();
  assert.ok(!hasPan(JSON.stringify(row)), 'database rows');
  assert.ok(!hasPan(logs.join('\n')), 'logs');
  // description keeps more than 140 characters (masking must not silently truncate)
  const long = 'Batafsil: ' + 'sotuvchi javob bermadi. '.repeat(15);
  const r2 = await user.call('POST', '/api/reports', { incident: 'prepayment', targetKind: 'other', description: long, consent: true });
  assert.equal(r2.status, 201);
  const saved = srv.db.prepare('SELECT description FROM reports WHERE id = ?').get(r2.body.report.id);
  assert.equal(String(saved.description), long.trim().slice(0, 500));
});

test('[MVP-001][T29] migration re-masks rows written by older versions', () => {
  const d = tempDir();
  const file = path.join(d, 'old.db');
  const db = openDb(file, { upTo: 4 }); // schema as shipped before the fix
  db.prepare("INSERT INTO reports (id, userId, incident, targetKind, targetKey, targetDisplay, description, evidence, createdAt) VALUES ('R-0000000000000001', NULL, 'card_request', 'card', ?, ?, ?, ?, 1)")
    .run('a'.repeat(64), FULL, `karta ${FULL}`, '4111 1111 1111 1111');
  db.prepare("INSERT INTO users (id, login, salt, passHash, createdAt) VALUES ('U-1','old_user','s','x',1)").run();
  db.prepare("INSERT INTO scans (id, userId, kind, level, score, summary, at) VALUES ('S-1','U-1','message','high',80,?,1)").run(`pay to ${FULL}`);
  migrate(db);
  const all = JSON.stringify([db.prepare('SELECT * FROM reports').all(), db.prepare('SELECT * FROM scans').all()]);
  assert.ok(!hasPan(all), all);
  assert.ok(all.includes('8600 •••• •••• 1116'));
  db.close();
  fs.rmSync(d, { recursive: true, force: true });
});
