// Risk Engine v1.1 regressions (Session 3, stage 1A). Every fix has positive cases AND look-alike
// negatives, so false positives stay at zero. SINOV-60 and channel-cases are checked by npm run evaluate.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { analyse, viewFor } from '../../packages/analysis/analyse.js';
import { findCards, cardNetwork } from '../../packages/analysis/cards.js';
import { analyseLink } from '../../packages/risk/link.js';
import { analyseUsername, analysePhone, prepareCard } from '../../packages/risk/identifiers.js';
import { levelOf, sig } from '../../packages/risk/core.js';
import { checkMessage } from '../../packages/risk/checks.js';
import { fuse } from '../../packages/risk/fusion.js';
import { maskPan, containsFullPan } from '../../apps/api/services/privacy.js';
import { redactText } from '../../packages/ai-contract/contract.js';

const risk = (t) => analyse(t).urgentAdvance === true;
const ids = (r) => r.signals.map((s) => s.id);

test('[V11-1] two-sentence window: pressure and the advance demand in neighbouring sentences', () => {
  for (const t of ['Вақт тугаяпти. Олдиндан пул юборинг.', '5 daqiqa qoldi! Avansni kutyapman.', 'Avansni yuboring. Hozir boshqa xaridor bor.', 'Сначала деньги, потом товар. Быстрее.']) assert.ok(risk(t), t);
  for (const t of [
    'Hozir band qilaman. Tovarni ko‘rib to‘layman.',
    'Shoshilmang. Avvalo tovarni ko‘ring, keyin pul yuboring.',
    'Bugun soat 18 gacha ishlaymiz. Kelib ko‘rib, keyin to‘laysiz.',
    'Tez yetkazamiz? Avans kerakmi?',
    '5 daqiqa qoldi.\nOldindan pul yubormang!',
  ]) assert.equal(risk(t), false, t);
});

test('[V11-2] Uzbek dialect and Telegram short forms', () => {
  for (const t of ['Hozi tashen avansni', 'Хози аванс ташаворин.', 'Darrov pulni otkazvorin', 'Tez avans kk', 'Hozir avansni tashlab yuboring']) assert.ok(risk(t), t);
  for (const t of ['Pul kk emas, kelib ko‘ring.', 'Hozi kelaman, avans kerakmas.', 'Tovarni olgach tashavorin pulni, hozir shart emas.']) assert.equal(risk(t), false, t);
});

test('[V11-3] Russian pressure and prepayment, with negation and question guards', () => {
  for (const t of ['Срочно переведите предоплату, иначе отдам другому.', 'Скиньте аванс прямо сейчас.', 'Быстрее, сначала деньги.', 'Нужна предоплата срочно, отдам другому.']) assert.ok(risk(t), t);
  for (const t of ['Без предоплаты. Срочно не надо.', 'Предоплата нужна? Когда можно забрать?', 'Оплатите при получении, можно срочно.', 'Не переводите деньги заранее, срочно приезжайте посмотреть.']) assert.equal(risk(t), false, t);
});

test('[V11-4] short bank names and new official brands', () => {
  assert.ok(analyseLink('sqb-bonus.xyz').signals.some((s) => s.id === 'link_brand_misuse'));
  assert.ok(analyseLink('http://tbc.top/login').signals.some((s) => s.id === 'link_lookalike'));
  assert.ok(analyseLink('nbu-kompensatsiya.site').signals.some((s) => s.id === 'link_brand_misuse'));
  assert.ok(analyseLink('my.gov-uz.click').signals.length > 0);
  assert.ok(analyseUsername('@tbc_support_uz').signals.some((s) => s.id === 'user_impersonation'));
  assert.ok(analyseUsername('@sqb_bonus_bot').signals.some((s) => s.id === 'user_impersonation'));
  // look-alike negatives: the short name inside another word is not a brand claim
  for (const d of ['alifbo.uz', 'atbcx.uz', 'snbuild.com', 'sqbx.uz', 'government-news.com']) {
    assert.ok(!analyseLink(d).signals.some((s) => /lookalike|brand/.test(s.id)), d);
  }
  for (const u of ['@government_fan', '@alifbo_darslari', '@nbuilder_uz']) assert.ok(!analyseUsername(u).signals.some((s) => s.id === 'user_impersonation'), u);
  // new official domains are LOW/official; their look-alikes are flagged
  for (const d of ['pochta.uz', 'asaxiy.uz', 'alifshop.uz', 'zoodpay.com', 'bts.uz', 'yandex.uz']) assert.ok(analyseLink(d).official, d);
  assert.ok(analyseLink('asaxiy-bonus.xyz').signals.some((s) => s.id === 'link_brand_misuse'));
  assert.ok(analyseLink('zoodpey.com').signals.some((s) => s.id === 'link_lookalike'));
});

test('[V11-5] three medium signals (or score ≥ 65) are HIGH', () => {
  const m = (id) => sig(id, 'rules');
  assert.equal(levelOf([m('link_no_https'), m('link_suspicious_tld'), m('link_bait_words')], false).level, 'high');
  assert.equal(levelOf([m('link_no_https'), m('link_suspicious_tld')], false).level, 'caution');
  assert.equal(levelOf([m('link_no_https'), m('link_suspicious_tld'), sig('link_many_subdomains', 'rules'), sig('link_long_query', 'rules'), sig('user_new_pattern', 'rules')], false).level, 'high', '22+22+8+8+8 = 68');
  // AI-only additions still cannot reach HIGH (fusion cap unchanged)
  const local = { kind: 'message', level: 'caution', score: 44, signals: [m('link_no_https'), m('link_suspicious_tld')], sources: ['rules'], recommendations: [], subject: '', checkedAt: '', engine: '', demo: false, insufficient: false };
  const f = fuse(/** @type {any} */ (local), { observations: [{ type: 'urgency', strength: 'strong', evidenceIds: ['s1'], explanation: '' }, { type: 'contradiction', strength: 'strong', evidenceIds: ['s1'], explanation: '' }] });
  assert.equal(f.level, 'caution', 'AI cannot push 2 local mediums over the HIGH line');
  assert.ok(f.score <= 64);
});

test('[V11-6] formats: 5614 Uzcard, dotted/slashed cards masked everywhere, phones without +', async () => {
  assert.equal(cardNetwork('5614681234567890'), 'uzcard');
  for (const t of ['karta 8600.9999.0000.1116', 'karta 8600/9999/0000/1116']) {
    const c = findCards(t);
    assert.equal(c.length, 1, t); assert.equal(c[0].last4, '1116');
    assert.ok(!containsFullPan(maskPan(t)), 'server mask covers dots and slashes');
    assert.ok(!JSON.stringify(redactText(t)).includes('9999'), 'AI redaction covers dots and slashes');
  }
  assert.equal(findCards('Sana 12.03.2026, soat 14.30').length, 0, 'dates are not cards');
  assert.ok((await prepareCard('8600.9999.0000.1116')).ok);
  assert.equal(analysePhone('90 123 45 67').e164, '+998901234567');
  const r = await checkMessage('Sotuvchi raqami 93 123 45 67, karta 8600 9999 0000 3336');
  assert.deepEqual(r.extra.elements.phones.map((p) => p.display), ['+998 93 123 45 67']);
});

test('[V11-6] modern schemes need a lure AND an unofficial link; plain mentions stay quiet', async () => {
  const on = async (t, id) => assert.ok(ids(await checkMessage(t)).includes(id), `${id}: ${t}`);
  const off = async (t, id) => assert.ok(!ids(await checkMessage(t)).includes(id), `no ${id}: ${t}`);
  await on('Kuryer: yetkazib berish uchun sug‘urta to‘lang https://bts-dostavka.top/pay', 'msg_fake_delivery');
  await on('Ваша посылка на почте, оплатите доставку: http://pochta-uz.site/oplata', 'msg_fake_delivery');
  await on('Telegram Premium tekin! Sovg‘ani oling: https://tg-premium.xyz', 'msg_tg_premium');
  await on('Jiyanimga ovoz berib yuboring iltimos: https://konkurs-ovoz.online/vote', 'msg_vote_scam');
  await off('Yetkazib berish to‘lovi 20 000 so‘m, kuryer olib boradi.', 'msg_fake_delivery');
  await off('Pochta orqali jo‘nataman, to‘lov tovarni olganda.', 'msg_fake_delivery');
  await off('Telegram Premium sotib oldim, juda qulay ekan.', 'msg_tg_premium');
  await off('Saylovda ovoz bering!', 'msg_vote_scam');
  await off('Ovoz berish uchun my.gov.uz saytiga kiring: https://my.gov.uz', 'msg_vote_scam');
});

test('[V11] SINOV-60 and channel cases stay at 100% with zero false positives', () => {
  const f = JSON.parse(fs.readFileSync(new URL('../../CHECK-OUT-Claude-Code/fixtures/SINOV-60.json', import.meta.url), 'utf8'));
  const wrong = f.filter((c) => (analyse(c.text).status === 'risk') !== c.expected);
  assert.deepEqual(wrong.map((c) => c.text), []);
  const ch = JSON.parse(fs.readFileSync(new URL('../fixtures/channel-cases.json', import.meta.url), 'utf8'));
  const cases = Array.isArray(ch) ? ch : ch.cases;
  const bad = cases.filter((c) => viewFor(analyse(c.text)) !== (c.expected ?? c.view ?? c.screen));
  assert.equal(bad.length, 0, JSON.stringify(bad.map((c) => c.text)));
});
