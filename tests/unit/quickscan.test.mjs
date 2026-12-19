// MVP-040: one QuickScan contract. Every SINOV-60 and channel fixture gives the same
// surface-independent result on web (with reputation) and extension/checker/windows (local only);
// reputation sees only minimised keys; nothing is marked as stored.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { quickScan, contractView, QUICKSCAN_CONTRACT } from '../../packages/risk/quickscan.js';
import { checkMessage } from '../../packages/risk/checks.js';

const sinov = JSON.parse(fs.readFileSync('CHECK-OUT-Claude-Code/fixtures/SINOV-60.json', 'utf8'));
const channel = JSON.parse(fs.readFileSync('tests/fixtures/channel-cases.json', 'utf8'));
const extra = [
  'Payme bonus: http://paymee.uz/login kartangizni kiriting, kod keladi, kodni ayting',
  'Tovar 8600 1234 5678 9012 kartaga oldindan, tez yuboring, boshqa xaridor bor. +7 999 123 45 67',
  'Посылка задержана, оплатите доставку: http://uzpost-track.xyz/pay',
  'Salom, ertaga uchrashamiz, tovarni ko‘rib keyin to‘layman.',
];
const texts = [...sinov.map((c) => c.text), ...channel.map((c) => c.text), ...extra];

/** reputation stub: records what it was given, finds nothing */
function recorder() { const seen = []; const fn = async (items) => { seen.push(...items); return items.map((i) => ({ ...i, matches: [] })); }; return { fn, seen }; }

test('[QS-1] same contract result on every surface for all fixtures (web with reputation = extension/checker/windows offline)', async () => {
  assert.ok(texts.length >= 88);
  let high = 0;
  for (const text of texts) {
    const web = await quickScan({ text }, { surface: 'web', reputation: recorder().fn });
    const ref = contractView(web);
    for (const surface of ['extension', 'checker', 'windows']) {
      const other = await quickScan({ text }, { surface });
      assert.deepEqual(contractView(other), ref, `${surface}: ${text}`);
      assert.equal(other.quickscan.reputation, 'off');
    }
    // the contract wraps the existing engine without changing it
    assert.deepEqual(contractView(await checkMessage(text, {})), ref, `engine: ${text}`);
    if (ref.level === 'high') high++;
  }
  assert.ok(high >= 20, `fixtures exercise HIGH (${high})`);
});

test('[QS-2] contract metadata: version, source → kind, nothing stored', async () => {
  const r = await quickScan({ text: 'АВАНСНИ ҲОЗИР ТАШЛАНГ!', source: 'ocr' }, { surface: 'extension' });
  assert.equal(r.quickscan.contract, QUICKSCAN_CONTRACT);
  assert.equal(r.kind, 'screenshot');
  assert.deepEqual(r.quickscan.stored, { image: false, text: false });
  assert.equal((await quickScan({ text: 'x', source: /** @type {any} */ ('weird') })).quickscan.source, 'paste');
  assert.equal((await quickScan({ text: 'salom dunyo bu oddiy matn' }, { surface: /** @type {any} */ ('tv') })).quickscan.surface, 'web');
});

test('[QS-3] local-first: reputation gets only minimised keys, never the text or full card digits', async () => {
  const text = extra[1];
  const rec = recorder();
  const r = await quickScan({ text }, { surface: 'web', reputation: rec.fn });
  assert.equal(r.quickscan.reputation, 'on');
  assert.ok(rec.seen.length >= 2);
  const sent = JSON.stringify(rec.seen);
  assert.ok(!sent.includes('8600 1234') && !sent.includes('8600123456789012'), 'card digits never sent');
  assert.ok(!sent.includes('yuboring'), 'message text never sent');
  assert.ok(rec.seen.every((i) => ['card', 'domain', 'phone', 'username'].includes(i.kind)));
  assert.ok(rec.seen.find((i) => i.kind === 'card').key.match(/^[0-9a-f]{64}$/), 'card as SHA-256 only');
});

test('[QS-4] reputation outage does not change the contract result', async () => {
  const text = extra[0];
  const down = await quickScan({ text }, { surface: 'web', reputation: async () => { throw new Error('offline'); } });
  assert.equal(down.quickscan.reputation, 'unavailable');
  assert.deepEqual(contractView(down), contractView(await quickScan({ text }, { surface: 'extension' })));
  assert.equal(contractView(down).level, 'high');
});
