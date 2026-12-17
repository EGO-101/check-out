// Analysis rules (M04) — T01–T07. Test names carry [M..][T..] tags for TRACE.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { analyse, viewFor, MAX_LENGTH, ANALYSIS_VERSION } from '../../packages/analysis/analyse.js';
import { normalize } from '../../packages/analysis/normalize.js';

const evIds = (r) => r.evidence.map((e) => e.ruleId).sort();

test('[M04.01][T01] “Oldin pul, keyin admin” → paymentBeforeControl only, quote = original slice', () => {
  const text = 'Kanal narxi 450 000 so‘m. Oldin pul, keyin admin.';
  const r = analyse(text);
  assert.equal(r.version, ANALYSIS_VERSION);
  assert.equal(r.status, 'risk');
  assert.equal(r.urgentAdvance, false);
  assert.equal(r.paymentBeforeControl, true);
  assert.deepEqual(evIds(r), ['PAY_BEFORE_CONTROL']);
  for (const e of r.evidence) assert.equal(text.slice(e.start, e.end), e.quote);
  assert.match(r.evidence[0].quote, /Oldin pul, keyin admin/);
  assert.ok(r.missing.includes('channel_link'), 'asks for a link');
  assert.equal(r.nextAction, 'enter_link');
  assert.match(r.reply, /egaligini/);
});

test('[M04.02][T02] Cyrillic variant equals Latin; reversed order is not pay-first', () => {
  const a = analyse('Олдин пул, кейин админ');
  const b = analyse('Oldin pul, keyin admin');
  assert.equal(a.paymentBeforeControl, b.paymentBeforeControl);
  assert.equal(a.urgentAdvance, b.urgentAdvance);
  assert.equal(a.status, b.status);
  const c = analyse('Avval admin, keyin pul');
  assert.equal(c.paymentBeforeControl, false);
  assert.equal(c.urgentAdvance, false);
  assert.ok(c.notes.includes('admin_not_owner') || c.status !== 'risk', 'admin≠owner note kept, no pay-first claim');
});

test('[M04.03][T03] urgent advance Latin + Cyrillic → two evidences, safe reply', () => {
  for (const t of ['5 daqiqada 50% avans yuboring', '5 дақиқада 50% аванс юборинг']) {
    const r = analyse(t);
    assert.equal(r.urgentAdvance, true, t);
    assert.equal(r.paymentBeforeControl, false, t);
    assert.ok(r.evidence.length >= 2, `${t}: two evidence spans`);
    for (const e of r.evidence) assert.equal(t.slice(e.start, e.end), e.quote);
    assert.equal(r.reply, 'Tovarni ko‘rib, keyin to‘lasam bo‘ladimi?');
  }
});

test('[M04.04][T04] negation, question and discount are not demands', () => {
  for (const t of ['5 daqiqada yetkazamiz, avans kerak emas', 'Avans shartmi?', 'Hozir 30 foiz chegirma']) {
    const r = analyse(t);
    assert.equal(r.urgentAdvance, false, t);
    assert.equal(r.paymentBeforeControl, false, t);
    assert.notEqual(r.status, 'risk', t);
  }
});

test('[M04.05][T05] both rules + sample link → no missing-link question', () => {
  const t = 'Hozir avans yuboring, keyin admin qilaman. t.me/checkout_demo_sample';
  const r = analyse(t);
  assert.equal(r.urgentAdvance, true);
  assert.equal(r.paymentBeforeControl, true);
  assert.ok(!r.missing.includes('channel_link'));
  assert.ok(r.candidates.some((c) => /checkout_demo_sample/.test(c.display || c.raw || '')));
});

test('[M04.06][T06] emoji, apostrophes, newlines, mixed script: every slice equals quote', () => {
  const texts = [
    '🔥🔥 Oldin pul, keyin admin 🙏',
    'Oldin pul,\nkeyin admin',
    "To'lov oldin, keyin admin beraman",
    'Toʻlovni hozir yuboring, 10 daqiqa qoldi',
    'Олдин pul, кейин admin',
  ];
  for (const t of texts) {
    const r = analyse(t);
    for (const e of r.evidence) assert.equal(t.slice(e.start, e.end), e.quote, JSON.stringify(t));
  }
});

test('[M04.06][T06] empty and over-limit input → invalid_input, no positive verdict, no silent cut', () => {
  for (const t of ['', '   ', 'a'.repeat(MAX_LENGTH + 1)]) {
    const r = analyse(t);
    assert.equal(r.status, 'invalid_input');
    assert.equal(r.urgentAdvance, null);
    assert.equal(r.paymentBeforeControl, null);
    assert.equal(r.evidence.length, 0);
  }
  assert.equal(analyse('a'.repeat(MAX_LENGTH)).status === 'invalid_input', false, 'exact limit is accepted');
});

test('[M04.07][T07] local analysis failure → error, values null, no verdict', () => {
  const r = analyse('Oldin pul, keyin admin', { failForTest: true });
  assert.equal(r.status, 'error');
  assert.equal(r.urgentAdvance, null);
  assert.equal(r.paymentBeforeControl, null);
  assert.equal(r.nextAction, 'retry');
});

test('[M04.08][T04] reported speech with warning → need_info not risk', () => {
  const r = analyse('Ogohlantirish: kimdir “oldin pul, keyin admin” desa, pul yubormang.');
  assert.notEqual(r.status, 'risk');
});

test('[M04.09][T01] normalisation maps Cyrillic and apostrophe variants to one form', () => {
  assert.equal(normalize('Тўлов'), normalize('To‘lov'));
  assert.equal(normalize("to'lov"), normalize('toʻlov'));
});

test('[M04.10][T01-T05] synthetic channel cases C1–C24 (lab/channel-cases.json copy) pass', () => {
  const file = new URL('../fixtures/channel-cases.json', import.meta.url);
  const list = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(list.length, 24);
  const fail = [];
  for (const c of list) {
    const r = analyse(c.text);
    if (r.urgentAdvance !== c.urgentAdvance || r.paymentBeforeControl !== c.paymentBeforeControl || viewFor(r) !== c.view) fail.push(c.id);
  }
  assert.deepEqual(fail, []);
});
