// Card numbers in text (M04.10): detection, network, Luhn, masking. Synthetic numbers only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findCards, maskCards, luhnValid, cardNetwork } from '../../packages/analysis/cards.js';
import { analyse } from '../../packages/analysis/analyse.js';

const UZCARD = '8600123456789012';
const HUMO = '9860000011112224';
const VISA = '4111111111111111';

test('[M04.10][T04] Uzcard/Humo/Visa: grouped and solid forms, network and Luhn', () => {
  const text = `Uzcard: 8600 1234 5678 9012, Humo: 9860-0000-1111-2224, visa ${VISA}`;
  const cards = findCards(text);
  assert.deepEqual(cards.map((c) => c.network), ['uzcard', 'humo', 'visa']);
  assert.ok(cards.every((c) => c.luhn));
  assert.equal(text.slice(cards[0].start, cards[0].end), '8600 1234 5678 9012');
  assert.equal(cards[0].masked, '8600 •••• •••• 9012');
  assert.equal(cards[1].last4, '2224');
  assert.equal(luhnValid(UZCARD), true);
  assert.equal(luhnValid('8600123456789013'), false);
  assert.equal(cardNetwork(HUMO), 'humo');
});

test('[M04.10][T04] Uzcard prefix with a typo is kept and flagged; other bad Luhn numbers are ignored', () => {
  const [c] = findCards('kartam 8600123456789013');
  assert.equal(c.network, 'uzcard');
  assert.equal(c.luhn, false);
  assert.deepEqual(findCards('buyurtma 1234567890123456'), [], 'random 16 digits with bad Luhn is not a card');
});

test('[M04.10][T04] phone numbers, amounts, 20-digit accounts and longer runs are not cards', () => {
  for (const t of [
    '+998 90 123 45 67 ga qo‘ng‘iroq qiling',
    '450 000 so‘m, 1 500 000 so‘m',
    'Hisob: 2020 8000 1234 5678 9012',
    'Hisob raqam 20208000123456789012',
    `${UZCARD}9`,
  ]) assert.deepEqual(findCards(t), [], t);
});

test('[M04.10][T04] masking keeps length and offsets, hides middle digits only', () => {
  const text = `To‘lov: 8600 1234 5678 9012 ga, tez!`;
  const masked = maskCards(text);
  assert.equal(masked.length, text.length);
  assert.equal(masked, 'To‘lov: 8600 •••• •••• 9012 ga, tez!');
  assert.ok(!masked.includes('5678'));
  assert.equal(maskCards('karta yo‘q'), 'karta yo‘q');
});

test('[M04.10][T04] analyse returns cards; card digits are never read as an amount', () => {
  const r = analyse(`Kartaga tashlang: ${UZCARD}`);
  assert.equal(r.cards.length, 1);
  assert.equal(r.cards[0].network, 'uzcard');
  assert.ok(!('digits' in r.cards[0]), 'full number is not copied into the result');
  // Same verdict with and without the card number in the message.
  const base = '5 daqiqada 50% avans yuboring';
  const withCard = analyse(`${base}, karta ${UZCARD}`);
  assert.equal(withCard.status, analyse(base).status);
  assert.equal(withCard.urgentAdvance, true);
  for (const e of withCard.evidence) assert.ok(!/\d{4} ?\d{4} ?\d{4}/.test(e.quote), 'evidence never spans the card');
  assert.deepEqual(analyse('').cards, []);
});
