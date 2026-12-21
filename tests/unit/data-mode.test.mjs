// MVP-003 / T38: demo fixtures never reach a production result; one data file never serves both modes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { tempDir } from './helpers.mjs';
import { startServer } from '../../apps/api/server.js';
import { openDb } from '../../apps/api/db.js';
import { resolveDataMode, sealDataMode } from '../../apps/api/services/data-mode.js';
import { Reputation, cardKey } from '../../apps/api/services/reputation.js';
import { prepareCard } from '../../packages/risk/identifiers.js';
import { MockProvider } from '../../apps/api/services/ai-providers/mock.js';

const opts = (dir, dataMode) => ({ port: 0, dataDir: dir, quiet: true, dataMode, authRateLimit: { limit: 200, windowMs: 60_000 } });

function client(srv) {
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

/** The same synthetic inputs that hit demo fixtures in demo mode. */
async function probe(c) {
  const link = (await c.call('POST', '/api/scan', { kind: 'link', input: 'http://paymee.uz/login' })).body.result;
  const card = (await c.call('POST', '/api/scan', { kind: 'card', input: (await prepareCard('8600 9999 0000 1116')).card })).body.result;
  const user = (await c.call('POST', '/api/scan', { kind: 'username', input: '@payme_support_uz' })).body.result;
  const rep = (await c.call('POST', '/api/reputation', { items: [{ kind: 'domain', key: 'paymee.uz' }, { kind: 'phone', key: '+998990000001' }] })).body.results;
  const hasDemo = (r) => r.demo || r.signals.some((s) => s.source === 'demo');
  return { link, card, user, rep, anyDemo: [link, card, user].some(hasDemo) || rep.some((r) => r.matches.some((m) => m.source === 'demo')) };
}

test('[MVP-003][T38] demo mode labels fixture hits as DEMO (control)', async () => {
  const dir = tempDir();
  const srv = await startServer(opts(dir, 'demo'));
  try {
    const c = client(srv);
    const h = (await c.call('GET', '/api/health')).body;
    assert.equal(h.dataMode, 'demo'); assert.equal(h.demo, true);
    const r = await probe(c);
    assert.ok(r.anyDemo, 'control: the probe inputs really are demo fixtures');
    assert.equal(r.card.level, 'high');
    assert.ok(r.link.demo && r.card.demo, 'demo results carry the demo flag');
  } finally { await srv.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('[MVP-003][T38] production: no demo source in scan, card, username or reputation results', async () => {
  const dir = tempDir();
  const srv = await startServer(opts(dir, 'production'));
  try {
    const c = client(srv);
    const h = (await c.call('GET', '/api/health')).body;
    assert.equal(h.dataMode, 'production'); assert.equal(h.demo, false);
    const cfg = (await c.call('GET', '/api/config')).body;
    assert.equal(cfg.demo, false); assert.equal(cfg.sources.demo, false);
    assert.equal(Number(srv.db.prepare('SELECT COUNT(*) n FROM demo_fixtures').get().n), 0, 'nothing seeded');
    const r = await probe(c);
    assert.equal(r.anyDemo, false, 'no demo signal or match in production');
    assert.notEqual(r.card.level, 'high', 'demo card is not a known-bad card in production');
    // Even a fixture row planted by hand (bad migration, manual SQL) is never read in production.
    srv.db.prepare('INSERT INTO demo_fixtures (kind, key, display, label, createdAt) VALUES (?,?,?,?,?)').run('domain', 'paymee.uz', 'paymee.uz', 'demo_phishing', Date.now());
    srv.db.prepare('INSERT INTO demo_fixtures (kind, key, display, label, createdAt) VALUES (?,?,?,?,?)').run('card', cardKey('8600999900001116'), '8600 •••• 1116', 'demo_card_reports', Date.now());
    const again = await probe(c);
    assert.equal(again.anyDemo, false, 'planted fixtures stay invisible');
  } finally { await srv.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('Production refuses simulated AI observations', async () => {
  const dir = tempDir();
  const srv = await startServer({ ...opts(dir, 'production'), aiProvider: new MockProvider() });
  try {
    const status = (await client(srv).call('GET', '/api/ai/status')).body.ai;
    assert.equal(status.mode, 'local');
    assert.equal(status.available, false);
  } finally { await srv.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('[MVP-003] production: admin cannot enable or add demo data; demo history and Classic demo routes refused', async () => {
  const dir = tempDir();
  const srv = await startServer(opts(dir, 'production'));
  try {
    const adm = client(srv);
    await adm.call('POST', '/api/auth/register', { login: 'admin_dm', password: 'parol12345' });
    srv.db.prepare("UPDATE users SET role = 'admin' WHERE login = 'admin_dm'").run();
    const integ = (await adm.call('GET', '/api/admin/integrations')).body.integrations.find((x) => x.id === 'demo_fixtures');
    assert.equal(integ.enabled, false); assert.equal(integ.configured, false);
    const en = await adm.call('PUT', '/api/admin/integrations/demo_fixtures', { enabled: true });
    assert.equal(en.status, 409); assert.equal(en.body.code, 'demo_disabled');
    const add = await adm.call('POST', '/api/admin/fixtures', { kind: 'domain', key: 'evil-demo.uz', label: 'demo_custom' });
    assert.equal(add.status, 409); assert.equal(add.body.code, 'demo_disabled');
    assert.deepEqual((await adm.call('GET', '/api/admin/fixtures')).body.fixtures, []);
    const st = (await adm.call('GET', '/api/admin/stats')).body.stats;
    assert.equal(st.dataMode, 'production'); assert.equal(st.fixtures, 0);

    const demoScan = await adm.call('POST', '/api/me/scans', { kind: 'link', level: 'high', score: 80, summary: 'x', demo: true });
    assert.equal(demoScan.status, 422); assert.equal(demoScan.body.code, 'demo_in_production');
    assert.equal((await adm.call('POST', '/api/me/scans', { kind: 'link', level: 'low', score: 5, summary: 'ok' })).status, 201);
    assert.equal(Number(srv.db.prepare('SELECT COUNT(*) n FROM scans WHERE demo = 1').get().n), 0);

    const anon = client(srv);
    const ses = await anon.call('POST', '/api/demo/session');
    assert.equal(ses.status, 403); assert.equal(ses.body.code, 'demo_disabled');
    assert.equal((await anon.call('GET', '/api/deals')).status, 403);
    assert.equal((await anon.call('GET', '/api/demo/scenarios')).status, 403);
  } finally { await srv.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('[MVP-003] the data file is sealed: a demo DB never opens in production and vice versa', async () => {
  const demoDir = tempDir();
  const prodDir = tempDir();
  try {
    await (await startServer(opts(demoDir, 'demo'))).close();
    await assert.rejects(startServer(opts(demoDir, 'production')), /demo/);
    await (await startServer(opts(prodDir, 'production'))).close();
    await assert.rejects(startServer(opts(prodDir, 'demo')), /production/);
    // reopening in the same mode keeps working
    await (await startServer(opts(prodDir, 'production'))).close();
  } finally { for (const d of [demoDir, prodDir]) fs.rmSync(d, { recursive: true, force: true }); }
});

test('[MVP-003] legacy DB without a seal: production refuses it when it holds demo data, accepts it when empty', () => {
  const dir = tempDir();
  try {
    const dirty = openDb(path.join(dir, 'dirty.db'));
    new Reputation(dirty).seed(); // legacy demo start wrote fixtures before the seal existed
    assert.throws(() => sealDataMode(dirty, 'production'), /demo/);
    assert.equal(sealDataMode(dirty, 'demo'), 'demo', 'a legacy demo DB stays a demo DB');
    dirty.close();
    const clean = openDb(path.join(dir, 'clean.db'));
    assert.equal(sealDataMode(clean, 'production'), 'production');
    assert.throws(() => sealDataMode(clean, 'demo'), /production/);
    clean.close();
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('[MVP-003] data mode must be explicit and valid; default is demo', async () => {
  assert.equal(resolveDataMode(undefined, {}), 'demo');
  assert.equal(resolveDataMode(undefined, { CHECKOUT_DATA_MODE: 'Production' }), 'production');
  assert.throws(() => resolveDataMode(undefined, { CHECKOUT_DATA_MODE: 'prod' }), /CHECKOUT_DATA_MODE/);
  const dir = tempDir();
  try {
    await assert.rejects(startServer(opts(dir, /** @type {any} */ ('staging'))), /CHECKOUT_DATA_MODE/);
    assert.equal(fs.existsSync(path.join(dir, 'checkout.db')), false, 'nothing is written on a bad mode');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
