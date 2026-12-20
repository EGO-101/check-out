// MVP-002: real card reputation lookup stays closed until an approved tokenisation exists.
// The unsalted SHA-256 card key is reversible by enumerating one BIN, so outside demo mode it is never
// matched, stored or accepted for objections; a card report keeps only first4/last4.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { tempDir } from './helpers.mjs';
import { startServer } from '../../apps/api/server.js';
import { cardKey } from '../../apps/api/services/reputation.js';
import { CARD_HASH_PREFIX } from '../../packages/risk/identifiers.js';
import { luhnValid } from '../../packages/analysis/cards.js';

const dirs = []; const servers = [];
after(async () => { for (const s of servers) await s.close(); for (const d of dirs) { try { fs.rmSync(d, { recursive: true, force: true }); } catch { /* windows */ } } });
async function boot(dataMode) {
  const dir = tempDir(); dirs.push(dir);
  const srv = await startServer({ port: 0, dataDir: dir, quiet: true, dataMode, observability: { manual: true }, reportRateLimit: { limit: 100, windowMs: 60_000 } });
  servers.push(srv);
  const call = async (method, p, body) => {
    const r = await fetch(srv.origin + p, { method, headers: { 'content-type': 'application/json', origin: srv.origin }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: r.status, body: await r.json().catch(() => null) };
  };
  return { srv, dir, call };
}
const DEMO_CARD = '8600999900001116';
const report = (key) => ({ incident: 'card_request', targetKind: 'card', targetKey: key, targetDisplay: '8600 •••• •••• 1116', description: 'Oldindan to‘lov so‘radi va yo‘qoldi', consent: true });

test('[MVP-002] why: the client card key is reversible — one BIN with Luhn is a small search space', () => {
  // a 16-digit card in a known 6-digit BIN leaves 9 free digits + Luhn check digit → 10^9 candidates;
  // shown here on a 4-free-digit slice so the test stays fast: every hash in the slice is recovered.
  const bin = '860099990000'; const target = cardKey(DEMO_CARD);
  let found = null;
  for (let i = 0; i < 10_000 && !found; i++) {
    const d = bin + String(i).padStart(4, '0');
    if (luhnValid(d) && createHash('sha256').update(CARD_HASH_PREFIX + d).digest('hex') === target) found = d;
  }
  assert.equal(found, DEMO_CARD);
});

test('[MVP-002] production: card lookup closed, card report keeps no key, card objection refused, config says so', async () => {
  const { dir, call } = await boot('production');
  const cfg = await call('GET', '/api/config');
  assert.equal(cfg.body.privacy.cardLookup, false);
  const rep = await call('POST', '/api/reputation', { items: [{ kind: 'card', key: cardKey(DEMO_CARD) }, { kind: 'domain', key: 'example.uz' }] });
  assert.equal(rep.status, 200);
  const card = rep.body.results.find((r) => r.kind === 'card');
  assert.deepEqual(card.matches, []); assert.equal(card.closed, true); assert.equal(card.key, '');
  const scan = await call('POST', '/api/scan', { kind: 'card', input: { hash: cardKey(DEMO_CARD), last4: '1116', first4: '8600', network: 'uzcard', luhn: true, length: 16 } });
  assert.equal(scan.status, 200);
  assert.ok(!scan.body.result.signals.some((s) => /^rep_/.test(s.id) && s.id !== 'rep_unavailable'), 'no reputation hit for a card in production');
  const r = await call('POST', '/api/reports', report(cardKey(DEMO_CARD)));
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.equal((await call('POST', '/api/reports', report(''))).status, 409, 'dedup still works on the masked display');
  assert.equal((await call('POST', '/api/reports', { ...report(''), targetDisplay: 'nonsense' })).status, 422);
  const ob = await call('POST', '/api/reports/objection', { targetKind: 'card', targetKey: cardKey(DEMO_CARD), targetDisplay: '8600 •••• •••• 1116', text: 'Bu mening kartam, shikoyat xato yuborilgan.', consent: true });
  assert.equal(ob.status, 422); assert.equal(ob.body.code, 'card_lookup_closed');
  const db = new DatabaseSync(path.join(dir, 'checkout.db'), { readOnly: true });
  try {
    const rows = db.prepare("SELECT targetKey, targetDisplay FROM reports WHERE targetKind = 'card'").all();
    assert.equal(rows.length, 1);
    assert.equal(rows[0].targetKey, '', 'no card key stored');
    assert.equal(rows[0].targetDisplay, '8600 •••• •••• 1116');
  } finally { db.close(); }
  const bytes = fs.readFileSync(path.join(dir, 'checkout.db'));
  assert.ok(!bytes.includes(Buffer.from(cardKey(DEMO_CARD))) && !bytes.includes(Buffer.from(DEMO_CARD)), 'neither the card nor its hash is anywhere in the database file');
});

test('[MVP-002] demo: synthetic card fixtures still match (hackathon scenarios unchanged)', async () => {
  const { call } = await boot('demo');
  assert.equal((await call('GET', '/api/config')).body.privacy.cardLookup, true);
  const rep = await call('POST', '/api/reputation', { items: [{ kind: 'card', key: cardKey(DEMO_CARD) }] });
  assert.ok(rep.body.results[0].matches.some((m) => m.source === 'demo'));
});
