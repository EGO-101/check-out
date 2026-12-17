import assert from 'node:assert/strict';
import test from 'node:test';
import { parse } from 'tldts';
import { clearImageArchive, comparePaymentDomains, findImageMatches, imageFingerprint, publicSource, readImageArchive, saveImageReference } from '../../packages/sources/osint.js';

test('OSINT compares registrable domains and rejects crafted or invalid URL references', () => {
  assert.equal(comparePaymentDomains('https://pay.example.co.uk/a', 'example.co.uk', parse).status, 'match');
  assert.equal(comparePaymentDomains('https://example.co.uk.pay-demo.net/a', 'example.co.uk', parse).status, 'mismatch');
  assert.equal(comparePaymentDomains('other.github.io', 'payments.github.io', parse).status, 'mismatch');
  assert.equal(comparePaymentDomains('https://example.co.uk@pay-demo.net', 'example.co.uk', parse).status, 'invalid_payment');
  assert.equal(comparePaymentDomains('http://127.0.0.1/a', '', parse).status, 'invalid_payment');
  assert.equal(comparePaymentDomains('example.co.uk', '', parse).status, 'missing_reference');
});

test('image archive keeps normalized sources and drops references to the current post', () => {
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key),
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  };
  assert.equal(publicSource('https://t.me/+DEMO'), null);
  assert.equal(publicSource('https://t.me/joinchat/123'), null);
  const source = publicSource('https://t.me/s/DemoShop/123?auth=abc#image');
  assert.equal(source, 'https://t.me/demoshop/123');
  const pixels = Array.from({ length: 81 }, (_, i) => i % 9 * 28);
  const hash = imageFingerprint(pixels);
  assert.equal(imageFingerprint(pixels.map((p) => p * 0.8 + 15)), hash);
  assert.equal(imageFingerprint(new Uint8Array(81)), null);
  assert.equal(saveImageReference(storage, hash, source), 'saved');
  assert.equal(saveImageReference(storage, hash, source), 'existing');
  const entries = readImageArchive(storage);
  assert.equal(findImageMatches(entries, hash)[0].source, source);
  assert.equal(findImageMatches(entries, hash, source).length, 0);
  assert.equal(findImageMatches(entries, imageFingerprint(pixels.map((p) => 255 - p))).length, 0);
  clearImageArchive(storage);
  assert.deepEqual(readImageArchive(storage), []);
});
