// Deal terms & state machine (M07–M10) — T17–T34.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeEngine, heldDeal, effects } from './helpers.mjs';
import { termsHash, validateOffer, totals, parseSomToMinor, formatMinor } from '../../packages/deals/terms.js';
import { canTransition, checkHold, evaluate, STATES, TRANSITIONS } from '../../packages/deals/machine.js';
import { AppError } from '../../apps/api/engine.js';

const code = (fn) => { try { fn(); return 'ok'; } catch (e) { return e instanceof AppError ? e.code : String(e); } };
const acode = async (fn) => { try { await fn(); return 'ok'; } catch (e) { return e instanceof AppError ? e.code : String(e); } };

// ---------------------------------------------------------------- pure
test('[M07.01][T18] termsHash is canonical and changes with any term', () => {
  const t = { channelId: '-1001', sellerId: '7', buyerId: '5', amountMinor: 45000000, currency: 'UZS', feeMinor: 0, feePayer: 'buyer', transferBy: 1, disputeUntil: 2, holdUntil: 3 };
  const shuffled = Object.fromEntries(Object.entries(t).reverse());
  assert.equal(termsHash(t), termsHash(shuffled));
  assert.notEqual(termsHash(t), termsHash({ ...t, amountMinor: 45000100 }));
  assert.notEqual(termsHash(t), termsHash({ ...t, buyerId: '6' }));
});

test('[M07.02][T17] offer validation: same role, bad amount, currency, windows', () => {
  const ok = { channelId: '-1001', sellerId: '7', buyerId: '5', amountMinor: 100, currency: 'UZS', feeMinor: 0, feePayer: 'buyer', transferBy: 10, disputeUntil: 20, holdUntil: 30 };
  assert.deepEqual(validateOffer(ok), []);
  assert.ok(validateOffer({ ...ok, buyerId: '7' }).length > 0, 'seller == buyer refused');
  assert.ok(validateOffer({ ...ok, amountMinor: 0 }).length > 0);
  assert.ok(validateOffer({ ...ok, currency: 'USD' }).length > 0);
  assert.ok(validateOffer({ ...ok, holdUntil: 15 }).length > 0, 'hold must outlast dispute window');
});

test('[M07.03][T41] money is integer minor units; totals per fee payer', () => {
  assert.equal(parseSomToMinor('450 000'), 45_000_000);
  assert.equal(parseSomToMinor('450000.5'), null);
  assert.equal(parseSomToMinor('-1'), null);
  assert.equal(formatMinor(45_000_000).replace(/\s/g, ' '), '450 000 so‘m');
  const b = totals({ amountMinor: 1000, feeMinor: 100, feePayer: 'buyer' });
  assert.equal(b.buyerPays, 1100); assert.equal(b.sellerNet, 1000); assert.equal(b.refundToBuyer, 1100);
  const s = totals({ amountMinor: 1000, feeMinor: 100, feePayer: 'seller' });
  assert.equal(s.buyerPays, 1000); assert.equal(s.sellerNet, 900);
});

test('[M08.01][T21] transition table: finals are terminal, unknown pairs denied', () => {
  for (const f of ['released', 'refunded', 'cancelled']) assert.deepEqual(TRANSITIONS[f], []);
  assert.equal(canTransition('verifying', 'released'), false, 'no shortcut to payout');
  assert.equal(canTransition('refund_pending', 'released'), false);
  assert.equal(canTransition('nonsense', 'held'), false);
  assert.equal(STATES.length, 14);
});

test('[M09.01][T24] hold confirmation checks signature, deal, ref, amount, currency, length', () => {
  const d = { dealId: 'D1', amountMinor: 100, currency: 'UZS', holdUntil: 50, disputeUntil: 40, holdKey: 'k' };
  const ev = { dealId: 'D1', operationRef: 'k', amountMinor: 100, currency: 'UZS', status: 'held', expiresAt: 60, signatureValid: true };
  assert.equal(checkHold(d, ev), 'ok');
  assert.equal(checkHold(d, { ...ev, signatureValid: false }), 'bad_signature');
  assert.equal(checkHold(d, { ...ev, dealId: 'D2' }), 'deal_mismatch');
  assert.equal(checkHold(d, { ...ev, operationRef: 'x' }), 'reference_mismatch');
  assert.equal(checkHold(d, { ...ev, amountMinor: 99 }), 'amount_mismatch');
  assert.equal(checkHold(d, { ...ev, currency: 'USD' }), 'currency_mismatch');
  assert.equal(checkHold(d, { ...ev, expiresAt: 45 }), 'hold_too_short');
});

test('[M09.05][T25] boundary: one second before and after hold expiry', () => {
  const d = { sellerId: 'S', buyerId: 'B', channelId: 'C', transferBy: 100, disputeUntil: 200, state: 'ownership_seen' };
  const o = { creatorId: 'B', adminIds: [], botAdmin: true, channelId: 'C', chatType: 'channel', observedAt: 0 };
  const hold = { expiresAt: 300, status: 'active' };
  assert.equal(evaluate(d, o, 299, { hold, openDispute: false, history: [] }).next, 'release_pending');
  assert.equal(evaluate(d, o, 300, { hold, openDispute: false, history: [] }).next, 'review');
  assert.equal(evaluate(d, o, 301, { hold, openDispute: false, history: [] }).reason, 'hold_not_active');
});

// ---------------------------------------------------------------- engine
test('[M07.04][T17] seller not creator / personal account / bot not admin → no offer, no hold', async () => {
  const t = makeEngine();
  try {
    const E = t.engine;
    for (const [sc, want] of [['tg:seller_not_creator', 'seller_not_creator'], ['tg:personal_account', 'asset_not_supported'], ['tg:bot_removed', 'bot_not_admin']]) {
      const { id } = E.createSession();
      await E.scenario(E.getSession(id), sc);
      E.setRole(E.getSession(id), 'seller');
      assert.equal(code(() => E.createDeal(E.getSession(id), { channelKey: 'checkout_demo_sample', amount: '1000' })), want);
    }
    const { id } = E.createSession();
    assert.equal(code(() => E.createDeal(E.getSession(id), { channelKey: 'checkout_demo_sample', amount: '1000' })), 'role_forbidden', 'buyer cannot offer');
  } finally { t.close(); }
});

test('[M08.02][T18] one consent is not enough; stale terms/version refused; revise = new offer, consents reset', async () => {
  const t = makeEngine();
  try {
    const E = t.engine;
    const { id } = E.createSession();
    const s = () => E.getSession(id);
    E.setRole(s(), 'seller');
    let d = E.createDeal(s(), { channelKey: 'checkout_demo_sample', amount: '1000' });
    assert.equal(code(() => E.accept(s(), d.id, { termsHash: 'x'.repeat(64), expectedVersion: d.version })), 'terms_mismatch');
    assert.equal(code(() => E.accept(s(), d.id, { termsHash: d.termsHash, expectedVersion: d.version + 5 })), 'version_conflict');
    E.accept(s(), d.id, { termsHash: d.termsHash, expectedVersion: d.version });
    assert.equal(code(() => E.accept(s(), d.id, { termsHash: d.termsHash, expectedVersion: d.version + 1 })), 'already_accepted');
    d = E.view(s(), d.id);
    assert.equal(d.state, 'offered', 'single consent does not advance');
    assert.equal(effects(E, d.id).hold, 0);
    const d2 = E.revise(s(), d.id, { amount: '2000' });
    assert.notEqual(d2.id, d.id);
    assert.equal(d2.supersedes, d.id);
    assert.equal(d2.consents.length, 0, 'consents not carried over');
    assert.equal(E.view(s(), d.id).state, 'cancelled');
  } finally { t.close(); }
});

test('[M09.02][T20] buyer only administrator → wait, payout 0', async () => {
  const t = makeEngine();
  try {
    const E = t.engine;
    const h = await heldDeal(E);
    assert.equal(h.view().state, 'verifying');
    await E.scenario(h.s(), 'tg:buyer_admin');
    await E.scenario(h.s(), 'clock:+5m');
    const v = h.view();
    assert.equal(v.state, 'verifying');
    assert.equal(v.timeline.at(-1).reasonCode, 'buyer_admin_not_owner');
    assert.deepEqual(effects(E, h.dealId), { hold: 1, release: 0, refund: 0 });
  } finally { t.close(); }
});

test('[M09.03][T21] buyer creator: wait for dispute window, then exactly one release → released', async () => {
  const t = makeEngine();
  try {
    const E = t.engine;
    const h = await heldDeal(E);
    await E.scenario(h.s(), 'tg:transfer_to_buyer');
    assert.equal(h.view().state, 'ownership_seen');
    await E.scenario(h.s(), 'clock:+10m');
    assert.equal(h.view().state, 'ownership_seen', 'dispute window still open');
    assert.equal(effects(E, h.dealId).release, 0);
    await E.scenario(h.s(), 'clock:+5m');
    await E.runWorker();
    const v = h.view();
    assert.equal(v.state, 'released');
    assert.deepEqual(effects(E, h.dealId), { hold: 1, release: 1, refund: 0 });
    assert.ok(v.checks.some((c) => c.kind === 'revoke_bot_rights_due'), 'T23: revoke-rights record after final');
    await E.scenario(h.s(), 'clock:+10m');
    assert.equal(effects(E, h.dealId).release, 1, 'no second payout');
  } finally { t.close(); }
});

test('[M09.04][T22] third-party creator / channel id change / telegram timeout → review, no money moves', async () => {
  for (const sc of ['tg:third_party_creator', 'tg:channel_id_changed', 'tg:timeout_next']) {
    const t = makeEngine();
    try {
      const E = t.engine;
      const h = await heldDeal(E);
      await E.scenario(h.s(), sc);
      if (sc === 'tg:timeout_next') await E.scenario(h.s(), 'clock:+1s');
      await E.scenario(h.s(), 'clock:+10m'); await E.scenario(h.s(), 'clock:+10m');
      const v = h.view();
      assert.equal(v.state, 'review', sc);
      assert.deepEqual(effects(E, h.dealId), { hold: 1, release: 0, refund: 0 }, sc);
    } finally { t.close(); }
  }
});

test('[M09.06][T19] channel rename keeps same id and terms hash', async () => {
  const t = makeEngine();
  try {
    const E = t.engine;
    const h = await heldDeal(E);
    const before = h.view();
    await E.scenario(h.s(), 'tg:rename_channel');
    const after = h.view();
    assert.equal(after.channel.id, before.channel.id);
    assert.equal(after.termsHash, before.termsHash);
    assert.notEqual(after.channel.displayName, before.channel.displayName);
    assert.equal(after.state, 'verifying');
  } finally { t.close(); }
});

test('[M09.07][T23] bot rights lost → review; restoring does not finish on old evidence', async () => {
  const t = makeEngine();
  try {
    const E = t.engine;
    const h = await heldDeal(E);
    await E.scenario(h.s(), 'tg:transfer_to_buyer');
    await E.scenario(h.s(), 'tg:bot_removed');
    assert.equal(h.view().state, 'review');
    await E.scenario(h.s(), 'tg:bot_restored');
    await E.scenario(h.s(), 'clock:+10m'); await E.scenario(h.s(), 'clock:+10m');
    assert.equal(h.view().state, 'review', 'only operator re-check reopens');
    assert.equal(effects(E, h.dealId).release, 0);
    E.setRole(h.s(), 'operator');
    assert.equal(code(() => E.resolve(h.s(), h.dealId, { decision: 'recheck', reason: '' })), 'reason_required');
  } finally { t.close(); }
});

test('[M09.08][T24] bad hold confirmations never reach held', async () => {
  for (const sc of ['pay:hold_amount_mismatch', 'pay:hold_currency_mismatch', 'pay:hold_short', 'pay:hold_bad_signature', 'pay:hold_wrong_deal']) {
    const t = makeEngine();
    try {
      const E = t.engine;
      const { id } = E.createSession();
      const s = () => E.getSession(id);
      await E.scenario(s(), sc);
      E.setRole(s(), 'seller');
      let d = E.createDeal(s(), { channelKey: 'checkout_demo_sample', amount: '1000' });
      E.accept(s(), d.id, { termsHash: d.termsHash, expectedVersion: d.version });
      E.setRole(s(), 'buyer'); d = E.view(s(), d.id);
      E.accept(s(), d.id, { termsHash: d.termsHash, expectedVersion: d.version });
      await E.runWorker();
      const v = E.view(s(), d.id);
      assert.ok(!v.timeline.some((x) => x.toState === 'held'), sc);
      assert.ok(['review', 'hold_pending'].includes(v.state), `${sc}: ${v.state}`);
      assert.equal(v.partnerEffects.release + v.partnerEffects.refund, 0);
    } finally { t.close(); }
  }
});

test('[M09.09][T26] continuous no-transfer history → one refund after windows', async () => {
  const t = makeEngine();
  try {
    const E = t.engine;
    const h = await heldDeal(E);
    await E.scenario(h.s(), 'clock:+5m');
    await E.scenario(h.s(), 'clock:+5m');
    await E.scenario(h.s(), 'clock:+1m'); // past transferBy
    assert.equal(h.view().state, 'refund_candidate');
    await E.scenario(h.s(), 'clock:+5m'); // past disputeUntil
    await E.runWorker();
    const v = h.view();
    assert.equal(v.state, 'refunded');
    assert.deepEqual(effects(E, h.dealId), { hold: 1, release: 0, refund: 1 });
  } finally { t.close(); }
});

test('[M09.10][T26] history gap → review instead of refund; timeout reading → review', async () => {
  const d = { sellerId: 'S', buyerId: 'B', channelId: 'C', transferBy: 100, disputeUntil: 200, state: 'verifying' };
  const ok = { creatorId: 'S', adminIds: [], botAdmin: true, channelId: 'C', chatType: 'channel', observedAt: 0, error: null };
  const hold = { expiresAt: 999, status: 'active' };
  assert.equal(evaluate(d, ok, 150, { hold, openDispute: false, history: [ok, ok] }).next, 'refund_candidate');
  assert.equal(evaluate(d, ok, 150, { hold, openDispute: false, history: [ok] }).reason, 'history_gap', 'one reading is not continuous');
  assert.equal(evaluate(d, ok, 150, { hold, openDispute: false, history: [ok, { ...ok, error: 'timeout' }, ok] }).reason, 'history_gap');
  assert.equal(evaluate({ ...d, state: 'refund_candidate' }, ok, 250, { hold, openDispute: false, history: [ok, { ...ok, botAdmin: false }] }).reason, 'history_gap');
  const t = makeEngine();
  try {
    const E = t.engine;
    const h = await heldDeal(E);
    await E.scenario(h.s(), 'tg:timeout_next');
    assert.equal(h.view().state, 'review');
    await E.scenario(h.s(), 'clock:+10m'); await E.scenario(h.s(), 'clock:+10m');
    assert.equal(h.view().state, 'review');
    assert.equal(effects(E, h.dealId).refund, 0);
  } finally { t.close(); }
});

test('[M10.01][T27] duplicate and re-emitted partner events do not create a second effect', async () => {
  const t = makeEngine();
  try {
    const E = t.engine;
    const h = await heldDeal(E);
    await E.scenario(h.s(), 'tg:transfer_to_buyer');
    await E.scenario(h.s(), 'clock:+10m'); await E.scenario(h.s(), 'clock:+5m');
    await E.runWorker();
    assert.equal(h.view().state, 'released');
    await E.scenario(h.s(), 'pay:duplicate_last_event');
    await E.scenario(h.s(), 'pay:same_result_new_event');
    assert.equal(h.view().state, 'released');
    assert.deepEqual(effects(E, h.dealId), { hold: 1, release: 1, refund: 0 });
    // same event id with a different body → conflict recorded
    const ev = E.pay.lastEvent(h.sid);
    assert.equal(code(() => E.ingestEvent({ ...ev, amountMinor: ev.amountMinor + 1 })), 'event_conflict');
  } finally { t.close(); }
});

test('[M10.02][T28] lost release response → reconciling → same key query → released once', async () => {
  const t = makeEngine();
  try {
    const E = t.engine;
    const h = await heldDeal(E);
    await E.scenario(h.s(), 'pay:release_lost_response');
    await E.scenario(h.s(), 'tg:transfer_to_buyer');
    await E.scenario(h.s(), 'clock:+10m'); await E.scenario(h.s(), 'clock:+5m');
    await E.runWorker();
    assert.equal(h.view().state, 'reconciling');
    const keys = t.db.prepare("SELECT key FROM operations WHERE dealId=? AND kind='release'").all(h.dealId);
    assert.equal(keys.length, 1);
    await E.scenario(h.s(), 'clock:+1m');
    const v = h.view();
    assert.equal(v.state, 'released');
    assert.deepEqual(effects(E, h.dealId), { hold: 1, release: 1, refund: 0 });
    assert.equal(t.db.prepare("SELECT COUNT(*) n FROM operations WHERE dealId=? AND kind IN ('release','refund')").get(h.dealId).n, 1);
  } finally { t.close(); }
});

test('[M10.03][T29] crash after outbox write → new process recovers, one effect', async () => {
  const t = makeEngine();
  const h = await heldDeal(t.engine);
  await t.engine.scenario(h.s(), 'tg:transfer_to_buyer');
  // move clock but do NOT run the worker: simulate process death right after commit
  t.engine.runWorker = async () => 0;
  await t.engine.scenario(h.s(), 'clock:+10m'); await t.engine.scenario(h.s(), 'clock:+5m');
  assert.equal(t.engine.view(h.s(), h.dealId).state, 'release_pending');
  // mark as "sending" to model a crash in the middle of a send
  t.db.prepare("UPDATE operations SET status='sending' WHERE dealId=? AND kind='release'").run(h.dealId);
  t.close();
  const t2 = makeEngine(t.dir);
  try {
    await t2.engine.recover();
    const v = t2.engine.view(t2.engine.getSession(h.sid), h.dealId);
    assert.equal(v.state, 'released');
    assert.deepEqual(t2.engine.pay.effects(h.dealId), { hold: 1, release: 1, refund: 0 });
    const tl = v.timeline.map((x) => x.reasonCode);
    assert.ok(tl.includes('both_consented') && tl.includes('recovered_resend_same_key'), 'audit continuous');
  } finally { t2.close(); }
});

test('[M10.04][T29] two workers on the same outbox → one claim, one partner effect', async () => {
  const t = makeEngine();
  try {
    const E = t.engine;
    const h = await heldDeal(E);
    await E.scenario(h.s(), 'tg:transfer_to_buyer');
    const real = E.runWorker.bind(E);
    E.runWorker = async () => 0;
    await E.scenario(h.s(), 'clock:+10m'); await E.scenario(h.s(), 'clock:+5m');
    E.runWorker = real;
    const [a, b] = await Promise.all([E.runWorker('w-a'), E.runWorker('w-b')]);
    assert.equal(a + b, 1);
    assert.deepEqual(effects(E, h.dealId), { hold: 1, release: 1, refund: 0 });
  } finally { t.close(); }
});

test('[M10.05][T30] late contrary event after final → recorded conflict, no opposite operation', async () => {
  const t = makeEngine();
  try {
    const E = t.engine;
    const h = await heldDeal(E);
    await E.scenario(h.s(), 'clock:+5m'); await E.scenario(h.s(), 'clock:+5m'); await E.scenario(h.s(), 'clock:+1m'); await E.scenario(h.s(), 'clock:+5m');
    await E.runWorker();
    assert.equal(h.view().state, 'refunded');
    await E.scenario(h.s(), 'pay:late_contrary_event');
    const v = h.view();
    assert.equal(v.state, 'refunded');
    assert.ok(v.checks.some((c) => c.kind === 'late_conflict'));
    assert.deepEqual(effects(E, h.dealId), { hold: 1, release: 0, refund: 1 });
  } finally { t.close(); }
});

test('[M10.06][T31] dispute saved before worker send → no release, no refund (both orders)', async () => {
  for (const order of ['dispute_first', 'race_barrier']) {
    const t = makeEngine();
    try {
      const E = t.engine;
      const h = await heldDeal(E);
      await E.scenario(h.s(), 'tg:transfer_to_buyer');
      const real = E.runWorker.bind(E);
      E.runWorker = async () => 0;
      await E.scenario(h.s(), 'clock:+10m'); await E.scenario(h.s(), 'clock:+5m');
      E.runWorker = real;
      assert.equal(h.view().state, 'release_pending');
      if (order === 'dispute_first') {
        E.openDispute(h.s(), h.dealId, { reasonCode: 'wrong_channel' });
        await E.runWorker();
      } else {
        // dispute lands between "row selected" and the claim transaction
        let fired = false;
        const origClaim = E.claim.bind(E);
        E.claim = (row, w) => { if (!fired) { fired = true; E.openDispute(h.s(), h.dealId, { reasonCode: 'wrong_channel' }); } return origClaim(row, w); };
        await E.runWorker();
      }
      const v = h.view();
      assert.equal(v.state, 'disputed', order);
      assert.equal(v.disputes.length, 1);
      assert.deepEqual(effects(E, h.dealId), { hold: 1, release: 0, refund: 0 }, order);
    } finally { t.close(); }
  }
});

test('[M10.07][T32] dispute after dispatch is kept; party cannot resolve; operator needs reason', async () => {
  const t = makeEngine();
  try {
    const E = t.engine;
    const h = await heldDeal(E);
    await E.scenario(h.s(), 'tg:transfer_to_buyer');
    await E.scenario(h.s(), 'clock:+10m'); await E.scenario(h.s(), 'clock:+5m');
    await E.runWorker();
    assert.equal(h.view().state, 'released');
    const { disputeId } = E.openDispute(h.s(), h.dealId, { reasonCode: 'terms_broken' });
    const v = h.view();
    assert.equal(v.disputes[0].phase, 'after_final');
    assert.equal(v.state, 'released', 'final is not rewritten');
    assert.equal(code(() => E.resolve(h.s(), disputeId, { decision: 'note', reason: 'buyer try' })), 'role_forbidden');
    E.setRole(h.s(), 'operator');
    assert.equal(code(() => E.resolve(h.s(), disputeId, { decision: 'cancel', reason: 'sabab yozildi' })), 'final_or_dispatched');
    assert.equal(code(() => E.resolve(h.s(), disputeId, { decision: 'note', reason: '' })), 'reason_required');
    E.resolve(h.s(), disputeId, { decision: 'note', reason: 'Yakun saqlanadi, qayd' });
    assert.ok(h.view().disputes[0].resolvedAt);
  } finally { t.close(); }
});

test('[M08.05][T33] one active deal per channel; other session cannot read the deal', async () => {
  const t = makeEngine();
  try {
    const E = t.engine;
    const { id } = E.createSession();
    const s = () => E.getSession(id);
    E.setRole(s(), 'seller');
    const d = E.createDeal(s(), { channelKey: 'checkout_demo_sample', amount: '1000' });
    assert.equal(code(() => E.createDeal(s(), { channelKey: 'checkout_demo_sample', amount: '2000' })), 'channel_busy');
    const other = E.createSession();
    assert.equal(code(() => E.view(E.getSession(other.id), d.id)), 'not_found');
  } finally { t.close(); }
});

test('[M08.07][T34] real provider switch refused; personal account never verified', async () => {
  const { startServer } = await import('../../apps/api/server.js');
  const prev = process.env.CHECKOUT_PAYMENT_PROVIDER;
  process.env.CHECKOUT_PAYMENT_PROVIDER = 'real-bank';
  try {
    assert.equal(await acode(() => startServer({ port: 0, quiet: true })), 'Error: Real to‘lov provayderi yopiq (NO-GO). Faqat simulator ishlaydi.');
  } finally { if (prev === undefined) delete process.env.CHECKOUT_PAYMENT_PROVIDER; else process.env.CHECKOUT_PAYMENT_PROVIDER = prev; }
  assert.equal(await acode(() => startServer({ port: 0, host: '0.0.0.0', quiet: true })), 'Error: Faqat loopback manzil (127.0.0.1) ruxsat etilgan.');
});

test('[M08.08][T25] hold expiring before send → review, no release', async () => {
  const t = makeEngine();
  try {
    const E = t.engine;
    const h = await heldDeal(E);
    await E.scenario(h.s(), 'tg:transfer_to_buyer');
    const real = E.runWorker.bind(E);
    E.runWorker = async () => 0;
    await E.scenario(h.s(), 'clock:+10m'); await E.scenario(h.s(), 'clock:+5m');
    assert.equal(h.view().state, 'release_pending');
    t.db.prepare('UPDATE sessions SET simNow = simNow + ? WHERE id = ?').run(60 * 60_000, h.sid); // past hold expiry
    E.runWorker = real;
    await E.runWorker();
    assert.equal(h.view().state, 'review');
    assert.equal(effects(E, h.dealId).release, 0);
  } finally { t.close(); }
});
