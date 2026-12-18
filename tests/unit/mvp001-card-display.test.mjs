// [MVP-001] Regression: a full card number must never be stored in reports.targetDisplay.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../../apps/api/db.js';
import { Community } from '../../apps/api/services/community.js';
import path from 'node:path';
import { tempDir } from './helpers.mjs';

const FULL = '4000 0012 3456 9999'; // synthetic test PAN
const HASH = 'a'.repeat(64);

function submit(c, display) {
  return c.submit(null, { incident: 'fake_shop', targetKind: 'card', targetKey: HASH, targetDisplay: display, description: 'Sotuvchi oldindan to‘lov so‘radi, keyin yo‘qoldi', consent: true });
}

test('[MVP-001] full synthetic card number is not stored in targetDisplay', () => {
  const db = openDb(path.join(tempDir(), 'c.db'));
  const c = new Community(db);
  submit(c, FULL);
  const row = db.prepare('SELECT targetDisplay FROM reports').get();
  const digits = String(row.targetDisplay).replace(/\D/g, '');
  assert.ok(digits.length <= 4, `stored too many digits: ${row.targetDisplay}`);
  assert.ok(!String(row.targetDisplay).includes('4000'));
  assert.match(String(row.targetDisplay), /9999$/);
  db.close();
});

test('[MVP-001] legacy rows holding a full number are masked by migration 005', () => {
  const dir = tempDir();
  const db = openDb(path.join(dir, 'm.db'), { upTo: 4 });
  db.prepare("INSERT INTO reports (id, userId, incident, targetKind, targetKey, targetDisplay, description, evidence, createdAt) VALUES ('R-old',NULL,'fake_shop','card',?,?,'legacy report text','',1)").run(HASH, FULL);
  db.close();
  const db2 = openDb(path.join(dir, 'm.db'));
  const r = db2.prepare("SELECT targetDisplay FROM reports WHERE id='R-old'").get();
  assert.equal(String(r.targetDisplay).replace(/\D/g, ''), '9999');
  db2.close();
});
