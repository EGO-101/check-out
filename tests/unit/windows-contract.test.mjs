// MVP-040 (Windows part): the Windows client runs the shared QuickScan module inside WebView2.
// windows-contract.json is produced on a real Windows desktop by `CHECK-OUT.exe --selftest` (see
// apps/windows/README.md). Here Node recomputes every fixture for the web surface and the contract views must match.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { quickScan, contractView } from '../../packages/risk/quickscan.js';

const FILE = 'CHECK-OUT-Progress/evidence/MVP-040/windows-contract.json';
const sinov = JSON.parse(fs.readFileSync('CHECK-OUT-Claude-Code/fixtures/SINOV-60.json', 'utf8'));
const channel = JSON.parse(fs.readFileSync('tests/fixtures/channel-cases.json', 'utf8'));

test('[MVP-040][QS-W] Windows (WebView2) = web (Node) for every SINOV-60 and channel fixture; nothing stored', { skip: !fs.existsSync(FILE) && 'no Windows self-test dump' }, async () => {
  const win = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  const texts = [...sinov.map((c) => c.text), ...channel.map((c) => c.text)];
  assert.equal(win.length, texts.length);
  for (let i = 0; i < texts.length; i++) {
    assert.equal(win[i].text, texts[i]);
    assert.equal(win[i].surface, 'windows');
    assert.deepEqual(win[i].stored, { image: false, text: false });
    const web = contractView(await quickScan({ text: texts[i], source: 'paste' }, { surface: 'web' }));
    assert.deepEqual(win[i].view, web, `fixture ${i}: ${texts[i].slice(0, 40)}`);
  }
});
