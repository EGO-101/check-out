// MVP-029 / T40: encrypted backup → restore drill on a live server, restart consistency, tamper/wrong key,
// newer-schema refusal, health shows release + schema for rollback checks.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { tempDir } from './helpers.mjs';
import { startServer } from '../../apps/api/server.js';
import { MIGRATIONS } from '../../apps/api/db.js';
import { createBackup, readBackup, restoreBackup } from '../../apps/api/services/backup.js';
import { DatabaseSync } from 'node:sqlite';

const KEY = 'test-backup-key-0123456789';
const dirs = [];
after(() => { for (const d of dirs) { try { fs.rmSync(d, { recursive: true, force: true }); } catch { /* windows handle */ } } });
const mk = () => { const d = tempDir(); dirs.push(d); return d; };

async function client(srv) {
  const c = { cookie: '', csrf: '' };
  c.call = async (method, p, body) => {
    const r = await fetchRetry(srv.origin + p, { method, headers: { 'content-type': 'application/json', origin: srv.origin, ...(c.cookie ? { cookie: c.cookie } : {}), ...(c.csrf ? { 'x-csrf-token': c.csrf } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    const sc = r.headers.get('set-cookie'); if (sc) c.cookie = sc.split(';')[0];
    const j = await r.json().catch(() => null); if (j?.csrfToken) c.csrf = j.csrfToken;
    return { status: r.status, body: j };
  };
  return c;
}
// a restarted server may get the old port back; a pooled keep-alive socket to it then resets once
const fetchRetry = async (url, init) => { try { return await fetch(url, init); } catch (e) { if (e?.cause?.code !== 'ECONNRESET') throw e; return fetch(url, init); } };
const opts = (dataDir) => ({ port: 0, dataDir, quiet: true, observability: { manual: true }, authRateLimit: { limit: 500, windowMs: 60_000 } });

test('[MVP-029][T40] backup a live server, lose data, restore, restart: accounts and sessions come back as of the backup', async () => {
  const data = mk(); const bdir = mk();
  let srv = await startServer(opts(data));
  const file = path.join(bdir, 'one.cobak'); let b;
  try {
  const a = await client(srv);
  assert.equal((await a.call('POST', '/api/auth/register', { login: 'before_backup', password: 'parol12345' })).status, 201);
  b = await createBackup(data, file, KEY, { release: 'abc123' });      // online: server still running
  assert.deepEqual(b.header.files.map((f) => f.name).sort(), ['checkout.db', 'mfa.key', 'sim-partner.db'].filter((n) => fs.existsSync(path.join(data, n))).sort());
  assert.equal(b.header.schema.at(-1), MIGRATIONS.at(-1).id);
  const raw = fs.readFileSync(file);
  assert.ok(!raw.includes(Buffer.from('before_backup')) && !raw.includes(Buffer.from('SQLite format')), 'backup bytes are encrypted');
  const c = await client(srv);
  assert.equal((await c.call('POST', '/api/auth/register', { login: 'after_backup', password: 'parol12345' })).status, 201);
  } finally { await srv.close(); }

  fs.rmSync(path.join(data, 'checkout.db'));                                   // disaster
  const r = restoreBackup(file, data, KEY);
  assert.ok(r.restored.includes('checkout.db'));
  srv = await startServer(opts(data));                                         // restart on restored data
  try {
    const h = await (await fetchRetry(srv.origin + '/api/health')).json();
    assert.equal(h.ok, true);
    assert.equal(h.schema, MIGRATIONS.at(-1).id, 'health reports the schema for rollback checks');
    const x = await client(srv);
    assert.equal((await x.call('POST', '/api/auth/login', { login: 'before_backup', password: 'parol12345' })).status, 200, 'pre-backup account restored');
    const y = await client(srv);
    assert.equal((await y.call('POST', '/api/auth/login', { login: 'after_backup', password: 'parol12345' })).status, 401, 'state is exactly the backup point');
    const db = new DatabaseSync(path.join(data, 'checkout.db'), { readOnly: true });
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok'); db.close();
  } finally { await srv.close(); }
});

test('[MVP-029] wrong key, tampered byte, foreign file and weak key are refused; nothing is changed', async () => {
  const data = mk(); const bdir = mk();
  const srv = await startServer(opts(data)); await srv.close();
  const file = path.join(bdir, 't.cobak');
  await createBackup(data, file, KEY);
  const before = fs.readFileSync(path.join(data, 'checkout.db'));
  assert.throws(() => restoreBackup(file, data, 'another-key-0123456789'), /backup_auth/);
  const t = fs.readFileSync(file); t[t.length - 10] ^= 1; fs.writeFileSync(path.join(bdir, 'bad.cobak'), t);
  assert.throws(() => restoreBackup(path.join(bdir, 'bad.cobak'), data, KEY), /backup_auth/);
  fs.writeFileSync(path.join(bdir, 'x.cobak'), 'not a backup at all, definitely not');
  assert.throws(() => readBackup(path.join(bdir, 'x.cobak'), KEY), /backup_format/);
  await assert.rejects(createBackup(data, path.join(bdir, 'w.cobak'), 'short'), /backup_key_weak/);
  assert.deepEqual(fs.readFileSync(path.join(data, 'checkout.db')), before, 'failed restores leave data untouched');
  assert.ok(!fs.readdirSync(data).some((f) => f.includes('pre-restore')));
});

test('[MVP-029] rollback guard: a backup from a newer schema is refused by older code; an older backup restores and migrates forward', async () => {
  const data = mk(); const bdir = mk();
  const srv = await startServer(opts(data)); await srv.close();
  const db = new DatabaseSync(path.join(data, 'checkout.db'));
  db.prepare('INSERT INTO schema_migrations (id, appliedAt) VALUES (?, ?)').run('999_future', new Date().toISOString()); db.close();
  const file = path.join(bdir, 'future.cobak');
  await createBackup(data, file, KEY);
  assert.deepEqual(readBackup(file, KEY).newer, ['999_future']);
  assert.throws(() => restoreBackup(file, data, KEY), /backup_schema_newer/);
  // older schema: build a db with the first migrations only, back it up, restore, start → migrated to current
  const old = mk();
  const { openDb } = await import('../../apps/api/db.js');
  openDb(path.join(old, 'checkout.db'), { upTo: 8 }).close();
  const oldFile = path.join(bdir, 'old.cobak');
  await createBackup(old, oldFile, KEY);
  const target = mk();
  restoreBackup(oldFile, target, KEY);
  const s2 = await startServer(opts(target));
  try { assert.equal((await (await fetchRetry(s2.origin + '/api/health')).json()).schema, MIGRATIONS.at(-1).id); } finally { await s2.close(); }
});
