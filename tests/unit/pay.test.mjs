// M15 CHECK-OUT Pay v1 acceptance (TECHNICAL-SPEC II §12, P-series). Sandbox simulator, synthetic accounts,
// no real money anywhere. Each test names the P-ids it covers.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { tempDir } from './helpers.mjs';
import { startServer } from '../../apps/api/server.js';

let srv; let dir;
before(async () => { dir = tempDir(); srv = await startServer({ port: 0, dataDir: dir, quiet: true, authRateLimit: { limit: 1000, windowMs: 60_000 }, rateLimit: { limit: 100_000, windowMs: 60_000 } }); });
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
let n = 0;
async function user(role = 'user') {
  const c = client(); const login = `pay_t${++n}`;
  await c.call('POST', '/api/auth/register', { login, password: 'parol12345' });
  if (role !== 'user') srv.db.prepare('UPDATE users SET role = ? WHERE login = ?').run(role, login);
  return c;
}
const TERMS = { title: 'Simsiz quloqchin', category: 'goods', criteria: 'Qutisi ochilmagan, ishlaydi', amountMinor: 30_000_000, deliveryDays: 3, inspectionDays: 2 };

/** seller offer → buyer joins → both accept → AGREED */
async function agreed(terms = TERMS) {
  const seller = await user(); const buyer = await user();
  const cr = await seller.call('POST', '/api/pay/v1/deals', terms);
  assert.equal(cr.status, 201, JSON.stringify(cr.body));
  const id = cr.body.deal.id;
  assert.equal((await buyer.call('POST', '/api/pay/v1/join', { token: cr.body.invite.token })).status, 200);
  for (const c of [seller, buyer]) {
    const d = (await c.call('GET', `/api/pay/v1/deals/${id}`)).body.deal;
    assert.equal((await c.call('POST', `/api/pay/v1/deals/${id}/accept`, { termsHash: d.termsHash, expectedVersion: d.version })).status, 200);
  }
  return { seller, buyer, id, invite: cr.body.invite };
}
/** … → payment intent → buyer pays in the sandbox bank app → DELIVERY_PENDING */
async function held(terms) {
  const x = await agreed(terms);
  const pi = await x.buyer.call('POST', `/api/pay/v1/deals/${x.id}/payment-intent`);
  assert.equal(pi.status, 200, JSON.stringify(pi.body));
  assert.equal(pi.body.deal.status, 'HOLD_PENDING');
  const paid = await x.buyer.call('POST', pi.body.handoff);
  assert.equal(paid.body.deal.status, 'DELIVERY_PENDING');
  return { ...x, ref: srv.db.prepare('SELECT providerRef FROM pay_deals WHERE id = ?').get(x.id).providerRef };
}
const status = (id) => srv.db.prepare('SELECT status, outcome FROM pay_deals WHERE id = ?').get(id);
const hook = (ev) => fetch(`${srv.origin}/api/pay/v1/providers/sim/webhook`, { method: 'POST', headers: { 'content-type': 'application/json', ...ev.headers }, body: ev.raw }).then(async (r) => ({ status: r.status, body: await r.json() }));

test('[MVP-033][P01][P02][P03] two identities, one-time invite, same account cannot be both sides', async () => {
  const seller = await user(); const buyer = await user(); const third = await user();
  const cr = await seller.call('POST', '/api/pay/v1/deals', TERMS);
  const id = cr.body.deal.id;
  assert.equal(cr.body.deal.myRole, 'seller');
  const self = await seller.call('POST', '/api/pay/v1/join', { token: cr.body.invite.token });
  assert.equal(self.status, 409); assert.equal(self.body.code, 'same_identity');
  const j = await buyer.call('POST', '/api/pay/v1/join', { token: cr.body.invite.token });
  assert.equal(j.body.deal.myRole, 'buyer');
  const again = await third.call('POST', '/api/pay/v1/join', { token: cr.body.invite.token });
  assert.equal(again.status, 410, 'a used invite never works again');
  assert.equal((await third.call('GET', `/api/pay/v1/deals/${id}`)).status, 404, 'outsiders cannot see the deal');
  assert.equal((await client().call('GET', `/api/pay/v1/deals/${id}`)).status, 401);
  assert.equal((await seller.call('POST', '/api/pay/v1/deals', { ...TERMS, amountMinor: 3.5 })).status, 422, 'integer minor units only');
  assert.equal((await seller.call('POST', '/api/pay/v1/deals', { ...TERMS, currency: 'USD' })).status, 422);
});

test('[MVP-033][P04][P05] no payment before both consents; changed terms void old consent', async () => {
  const seller = await user(); const buyer = await user();
  const cr = await seller.call('POST', '/api/pay/v1/deals', TERMS);
  const id = cr.body.deal.id;
  await buyer.call('POST', '/api/pay/v1/join', { token: cr.body.invite.token });
  const pre = await buyer.call('POST', `/api/pay/v1/deals/${id}/payment-intent`);
  assert.equal(pre.status, 409); assert.equal(pre.body.code, 'not_agreed');
  const d = (await buyer.call('GET', `/api/pay/v1/deals/${id}`)).body.deal;
  await buyer.call('POST', `/api/pay/v1/deals/${id}/accept`, { termsHash: d.termsHash, expectedVersion: d.version });
  // seller raises the price after the buyer agreed
  const rv = await seller.call('POST', `/api/pay/v1/deals/${id}/revise`, { amountMinor: 45_000_000 });
  assert.notEqual(rv.body.deal.termsHash, d.termsHash);
  assert.deepEqual(rv.body.deal.consents, { seller: false, buyer: false });
  const stale = await buyer.call('POST', `/api/pay/v1/deals/${id}/accept`, { termsHash: d.termsHash, expectedVersion: d.version });
  assert.equal(stale.status, 409); assert.equal(stale.body.code, 'terms_changed');
  assert.equal((await buyer.call('POST', `/api/pay/v1/deals/${id}/payment-intent`)).status, 409);
  assert.equal((await buyer.call('POST', `/api/pay/v1/deals/${id}/revise`, { amountMinor: 1_000_000 })).status, 403, 'only the seller edits terms');
});

test('[MVP-033] offer expiry: an expired offer cannot be accepted', async () => {
  const seller = await user(); const buyer = await user();
  const cr = await seller.call('POST', '/api/pay/v1/deals', TERMS);
  await buyer.call('POST', '/api/pay/v1/join', { token: cr.body.invite.token });
  srv.db.prepare('UPDATE pay_deals SET offerExpiresAt = ? WHERE id = ?').run(Date.now() - 1, cr.body.deal.id);
  const d = (await buyer.call('GET', `/api/pay/v1/deals/${cr.body.deal.id}`)).body.deal;
  const r = await buyer.call('POST', `/api/pay/v1/deals/${d.id}/accept`, { termsHash: d.termsHash, expectedVersion: d.version });
  assert.equal(r.status, 410); assert.equal(r.body.code, 'offer_expired');
});

test('[MVP-034][P06][P07][P08][P13] only the provider makes a deal HELD; client claims change nothing', async () => {
  const x = await agreed();
  const pi = await x.buyer.call('POST', `/api/pay/v1/deals/${x.id}/payment-intent`);
  // "bank app says success" / fake receipt: no endpoint takes a client's word for it
  for (const p of ['/delivery', '/confirm-receipt']) assert.equal((await x.seller.call('POST', `/api/pay/v1/deals/${x.id}${p}`, { note: 'chek rasmi yuborildi', password: 'parol12345' })).status >= 400, true);
  const st = (await x.buyer.call('GET', `/api/pay/v1/deals/${x.id}/status`)).body.deal;
  assert.equal(st.status, 'HOLD_PENDING', 'status lookup: provider still pending');
  assert.equal(st.held, false, 'UI shows money is not held (P13)');
  const del = await x.seller.call('POST', `/api/pay/v1/deals/${x.id}/delivery`, { note: 'yubordim' });
  assert.equal(del.status, 409); assert.equal(del.body.code, 'not_held');
  const paid = await x.buyer.call('POST', pi.body.handoff);
  assert.equal(paid.body.deal.status, 'DELIVERY_PENDING');
  assert.ok(paid.body.deal.deliveryDeadline && paid.body.deal.inspectionDeadline);
  assert.equal(paid.body.deal.events.filter((e) => e.action === 'held').length, 1, 'HELD once');
});

test('[MVP-036][P09][P10][P11][P23] webhook: signature, dedup, amount/reference check, terminal never regresses', async () => {
  const x = await held();
  const sim = srv.paySim;
  const ev = sim.event('held', x.ref);
  assert.equal((await hook({ headers: { ...ev.headers, 'x-sim-signature': '0'.repeat(64) }, raw: ev.raw })).status, 401, 'forged signature');
  assert.equal((await hook({ headers: sim.sign(ev.raw, Date.now() - 10 * 60_000), raw: ev.raw })).status, 401, 'replayed old event');
  const first = await hook(ev); const dup = await hook(ev);
  assert.equal(first.body.result, 'ignored', 'already held: no second transition');
  assert.equal(dup.body.result, 'duplicate');
  // wrong amount on another deal → REVIEW, no money movement
  const y = await agreed();
  const pi = await y.buyer.call('POST', `/api/pay/v1/deals/${y.id}/payment-intent`);
  const ref = pi.body.handoff.split('/')[5];
  srv.db.prepare("UPDATE paysim_payments SET status = 'held' WHERE ref = ?").run(ref);
  const bad = await hook(sim.event('held', ref, { amountMinor: 1 }));
  assert.equal(bad.body.result, 'review');
  assert.equal(status(y.id).status, 'REVIEW');
  // finish x, then a late "held" with a new event id changes nothing
  await x.buyer.call('POST', `/api/pay/v1/deals/${x.id}/confirm-receipt`, { password: 'parol12345' });
  assert.equal(status(x.id).status, 'RELEASED');
  assert.equal((await hook(sim.event('held', x.ref))).body.result, 'stale');
  assert.equal(status(x.id).status, 'RELEASED');
});

test('[MVP-035][P14][P15][P18][P31] release needs the buyer + password; dispute pauses release; final is final', async () => {
  const x = await held();
  assert.equal((await x.seller.call('POST', `/api/pay/v1/deals/${x.id}/confirm-receipt`, { password: 'parol12345' })).status, 403, 'seller cannot release');
  assert.equal((await x.buyer.call('POST', `/api/pay/v1/deals/${x.id}/confirm-receipt`, { password: 'notright1' })).status, 403, 'step-up password');
  await x.seller.call('POST', `/api/pay/v1/deals/${x.id}/delivery`, { note: 'Kuryer orqali topshirildi' });
  const r = await x.buyer.call('POST', `/api/pay/v1/deals/${x.id}/confirm-receipt`, { password: 'parol12345' });
  assert.equal(r.body.deal.status, 'RELEASED'); assert.equal(r.body.deal.outcome, 'released');
  const late = await x.buyer.call('POST', `/api/pay/v1/deals/${x.id}/disputes`, { reason: 'Keyin buzilib qoldi, qaytaring' });
  assert.equal(late.status, 409); assert.equal(late.body.code, 'deal_final');
  // dispute blocks release
  const y = await held();
  const dsp = await y.buyer.call('POST', `/api/pay/v1/deals/${y.id}/disputes`, { reason: 'Tovar kelmadi, kuryer javob bermayapti' });
  assert.equal(dsp.status, 201);
  const rel = await y.buyer.call('POST', `/api/pay/v1/deals/${y.id}/confirm-receipt`, { password: 'parol12345' });
  assert.equal(rel.status, 409);
  assert.equal(status(y.id).status, 'DISPUTED');
  assert.equal(srv.paySim.getStatus(srv.db.prepare('SELECT providerRef FROM pay_deals WHERE id = ?').get(y.id).providerRef).status, 'held', 'no money moved');
});

test('[MVP-035][P16] seller cannot deliver → hold cancelled back to the buyer', async () => {
  const x = await held();
  assert.equal((await x.buyer.call('POST', `/api/pay/v1/deals/${x.id}/cancel`)).status, 409, 'buyer cannot pull money out unilaterally');
  const c = await x.seller.call('POST', `/api/pay/v1/deals/${x.id}/cancel`);
  assert.equal(c.body.deal.status, 'HOLD_CANCELLED');
  assert.equal(srv.paySim.getStatus(x.ref).status, 'cancelled');
});

test('[MVP-036][P19][P20][P22] one final money result; lost response and restart recovered with the same key', async () => {
  // P19: release and dispute at the same time → exactly one wins, money moves at most once
  const x = await held();
  const [a, b] = await Promise.all([
    x.buyer.call('POST', `/api/pay/v1/deals/${x.id}/confirm-receipt`, { password: 'parol12345' }),
    x.buyer.call('POST', `/api/pay/v1/deals/${x.id}/disputes`, { reason: 'Bir vaqtda nizo ham ochaman' }),
  ]);
  const st = status(x.id).status;
  assert.ok(['RELEASED', 'DISPUTED'].includes(st), st);
  assert.ok([a.status, b.status].filter((s) => s >= 400).length <= 1);
  const ops = srv.db.prepare("SELECT kind FROM pay_ops WHERE dealId = ? AND kind != 'intent'").all(x.id);
  assert.ok(ops.length <= 1, 'at most one final operation');
  // the schema itself refuses a second final operation
  const y = await held();
  srv.db.prepare("INSERT INTO pay_ops (dealId, kind, opKey, createdAt, updatedAt) VALUES (?, 'release', ?, 1, 1)").run(y.id, `${y.id}:release`);
  assert.throws(() => srv.db.prepare("INSERT INTO pay_ops (dealId, kind, opKey, createdAt, updatedAt) VALUES (?, 'refund', ?, 1, 1)").run(y.id, `${y.id}:refund`), /UNIQUE/);
  srv.db.prepare("DELETE FROM pay_ops WHERE dealId = ? AND kind = 'release'").run(y.id);

  // P20: the release is applied at the partner but the response is lost
  srv.paySim.failNext = 'lost';
  const lost = await y.buyer.call('POST', `/api/pay/v1/deals/${y.id}/confirm-receipt`, { password: 'parol12345' });
  assert.equal(lost.body.deal.status, 'RECONCILING', 'no guessed success');
  assert.equal(srv.paySim.getStatus(y.ref).status, 'released');
  assert.equal((await y.buyer.call('GET', `/api/pay/v1/deals/${y.id}/status`)).body.deal.status, 'RELEASED', 'reconciled from provider status');

  // P22: partner down — operation stays open; a "restart" (new server on the same data) finishes it
  const z = await held();
  srv.paySim.failNext = 'down';
  const down = await z.buyer.call('POST', `/api/pay/v1/deals/${z.id}/confirm-receipt`, { password: 'parol12345' });
  assert.equal(down.body.deal.status, 'RECONCILING');
  assert.equal(srv.paySim.getStatus(z.ref).status, 'held');
  await srv.close();
  srv = await startServer({ port: 0, dataDir: dir, quiet: true, authRateLimit: { limit: 1000, windowMs: 60_000 }, rateLimit: { limit: 100_000, windowMs: 60_000 } });
  assert.equal(status(z.id).status, 'RELEASED', 'restart reconciliation retried with the same key');
  assert.equal(srv.db.prepare("SELECT COUNT(*) n FROM pay_ops WHERE dealId = ? AND kind = 'release'").get(z.id).n, 1);
});

test('[MVP-037][P32][P33] dispute operator queue: admin only, two different admins, version checked', async () => {
  const x = await held();
  const dsp = (await x.buyer.call('POST', `/api/pay/v1/deals/${x.id}/disputes`, { reason: 'Tovar tavsifga mos emas, qaytaring' })).body;
  const a1 = await user('admin'); const a2 = await user('admin'); const u = await user();
  assert.equal((await u.call('GET', '/api/admin/pay/v1/disputes')).status, 403);
  const q = (await a1.call('GET', '/api/admin/pay/v1/disputes')).body.disputes.find((d) => d.id === dsp.disputeId);
  assert.equal(q.status, 'open');
  assert.equal((await a1.call('POST', `/api/admin/pay/v1/disputes/${q.id}/propose`, { decision: 'refund', reasonCode: 'not_as_described', expectedVersion: 99 })).status, 409);
  const p = await a1.call('POST', `/api/admin/pay/v1/disputes/${q.id}/propose`, { decision: 'refund', reasonCode: 'not_as_described', expectedVersion: q.version });
  assert.equal(p.status, 200);
  const self = await a1.call('POST', `/api/admin/pay/v1/disputes/${q.id}/approve`, { expectedVersion: p.body.version });
  assert.equal(self.status, 409); assert.equal(self.body.code, 'needs_second_operator');
  const [r1, r2] = await Promise.all([
    a2.call('POST', `/api/admin/pay/v1/disputes/${q.id}/approve`, { expectedVersion: p.body.version }),
    a2.call('POST', `/api/admin/pay/v1/disputes/${q.id}/approve`, { expectedVersion: p.body.version }),
  ]);
  assert.deepEqual([r1.status, r2.status].sort(), [200, 409]);
  assert.equal(status(x.id).status, 'REFUNDED');
  assert.equal(srv.paySim.getStatus(x.ref).status, 'refunded', 'back to the original source');
  assert.ok(srv.db.prepare("SELECT 1 FROM audit_logs WHERE action = 'pay.dispute.approve'").get());
});

test('[MVP-034][P12][P35] hold shorter than the windows → review; production data mode closes Pay', async () => {
  srv.paySim.holdDays = 3; // delivery 3 + inspection 2 + buffer 2 > 3
  const x = await agreed();
  const pi = await x.buyer.call('POST', `/api/pay/v1/deals/${x.id}/payment-intent`);
  srv.paySim.holdDays = 30;
  assert.equal(pi.body.deal.status, 'REVIEW');
  assert.equal(pi.body.deal.reviewReason, 'hold_too_short');
  const pdir = tempDir();
  const prod = await startServer({ port: 0, dataDir: pdir, quiet: true, dataMode: 'production' });
  try {
    const c = { cookie: '', csrf: '' };
    const call = async (m, p, b) => { const r = await fetch(prod.origin + p, { method: m, headers: { 'content-type': 'application/json', origin: prod.origin, ...(c.cookie ? { cookie: c.cookie } : {}), ...(c.csrf ? { 'x-csrf-token': c.csrf } : {}) }, body: b === undefined ? undefined : JSON.stringify(b) }); const sc = r.headers.get('set-cookie'); if (sc) c.cookie = sc.split(';')[0]; const j = await r.json(); if (j?.csrfToken) c.csrf = j.csrfToken; return { status: r.status, body: j }; };
    await call('POST', '/api/auth/register', { login: 'prod_pay', password: 'parol12345' });
    const r = await call('POST', '/api/pay/v1/deals', TERMS);
    assert.equal(r.status, 403); assert.equal(r.body.code, 'pay_sandbox_only');
  } finally { await prod.close(); fs.rmSync(pdir, { recursive: true, force: true }); }
});
