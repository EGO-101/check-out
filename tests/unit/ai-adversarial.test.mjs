// MVP-020 adversarial & privacy suite as a CI gate (T17–T21). See tests/adversarial/suite.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runAdversarial } from '../adversarial/suite.mjs';

test('[MVP-020][T19][T20][T21] adversarial suite: obfuscated secrets, injection-as-data, hostile output, fusion authority', async () => {
  const r = await runAdversarial();
  assert.ok(r.length >= 40, `suite size ${r.length}`);
  const bad = r.filter((x) => !x.pass);
  assert.deepEqual(bad.map((x) => `${x.id} ${x.title}: ${x.detail}`), []);
});

test('[MVP-020] server ingress: a card split across two segments is refused before egress', async () => {
  const { validateRequest } = await import('../../packages/ai-contract/contract.js');
  const err = validateRequest({ schemaVersion: '1.0', language: 'uz', segments: [{ id: 's1', text: 'karta 8600 9999' }, { id: 's2', text: '0000 1116' }] });
  assert.ok(err.includes('segments.secret:card'), err.join());
  assert.deepEqual(validateRequest({ schemaVersion: '1.0', language: 'uz', segments: [{ id: 's1', text: 'narxi 1 200 000' }, { id: 's2', text: '500 000 so‘m' }] }), [], 'prices are not cards');
});
