// Build provenance (M02, M14) — T37.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const root = path.resolve(import.meta.dirname, '..', '..');

test('[M02.07][T37] manifest: only sidePanel + activeTab + scripting, no host permissions, no remote code in CSP', () => {
  const m = JSON.parse(fs.readFileSync(path.join(root, 'apps', 'extension', 'manifest.json'), 'utf8'));
  assert.equal(m.manifest_version, 3);
  assert.deepEqual([...m.permissions].sort(), ['activeTab', 'scripting', 'sidePanel']);
  assert.equal(m.host_permissions, undefined);
  assert.ok(!/https?:/.test(m.content_security_policy.extension_pages));
});

test('[M14.02][T37] third-party notices list every vendored component with licence', () => {
  const n = fs.readFileSync(path.join(root, 'THIRD_PARTY_NOTICES.md'), 'utf8');
  for (const s of ['tesseract.js', 'tesseract.js-core', 'uzb', 'uzb_cyrl', 'jsQR', 'Apache-2.0']) assert.ok(n.includes(s), s);
});

test('[M14.03][T37] built vendor files match their recorded SHA-256 and source', { skip: !fs.existsSync(path.join(root, 'dist', 'web', 'vendor', 'MANIFEST.json')) && 'dist yo‘q (npm run build)' }, () => {
  const dir = path.join(root, 'dist', 'web', 'vendor');
  const man = JSON.parse(fs.readFileSync(path.join(dir, 'MANIFEST.json'), 'utf8'));
  assert.ok(Object.keys(man).length >= 9);
  for (const [rel, info] of Object.entries(man)) {
    const sha = createHash('sha256').update(fs.readFileSync(path.join(dir, rel))).digest('hex');
    assert.equal(sha, info.sha256, rel);
    assert.match(info.from, /^node_modules\//);
  }
});

test('[M14.04][T37] no secrets or local data in the source tree that ships', () => {
  const bad = [];
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.(db|db-wal|db-shm|pem|key)$|^\.env$/.test(e.name)) bad.push(p); } };
  for (const d of ['apps', 'packages', 'dist'].map((x) => path.join(root, x))) if (fs.existsSync(d)) walk(d);
  assert.deepEqual(bad, []);
});
