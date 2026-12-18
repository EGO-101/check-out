// [MVP-003] Demo fixtures must never leak into production-mode reputation results.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { openDb } from '../../apps/api/db.js';
import { Reputation } from '../../apps/api/services/reputation.js';
import { tempDir } from './helpers.mjs';

function firstDemo(db) { return db.prepare('SELECT kind, key FROM demo_fixtures LIMIT 1').get(); }

test('[MVP-003] demo mode: seeded fixture is matched as source "demo"', () => {
  const db = openDb(path.join(tempDir(), 'd.db'));
  const rep = new Reputation(db, { demo: true });
  assert.ok(rep.seed() > 0);
  const f = firstDemo(db);
  const r = rep.lookup([{ kind: f.kind, key: f.key }])[0];
  assert.ok(r.matches.some((m) => m.source === 'demo'));
  db.close();
});

test('[MVP-003] production mode: no seeding, and existing demo rows never match', () => {
  const dir = tempDir();
  const db = openDb(path.join(dir, 'p.db'));
  new Reputation(db, { demo: true }).seed(); // old demo data present in the DB
  const f = firstDemo(db);
  const prod = new Reputation(db, { demo: false });
  const r = prod.lookup([{ kind: f.kind, key: f.key }])[0];
  assert.equal(r.matches.filter((m) => m.source === 'demo').length, 0);
  const db2 = openDb(path.join(tempDir(), 'p2.db'));
  assert.equal(new Reputation(db2, { demo: false }).seed(), 0);
  assert.equal(db2.prepare('SELECT COUNT(*) AS n FROM demo_fixtures').get().n, 0);
  db.close(); db2.close();
});
