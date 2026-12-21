// Sources (M05) T12–T13, history (M06) T15, OCR helpers (M03) T10–T11, scan guard (M02) T09.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findCandidates, classifyUrl } from '../../packages/sources/parse.js';
import { lookupLocal, lookup } from '../../packages/sources/catalog.js';
import { readHistory, setHistoryEnabled, addHistory, clearHistory, HISTORY_LIMITS } from '../../packages/ui/history.js';
import { sniffType, flagTokens, LIMITS } from '../../packages/ocr/ocr.js';
import { createScanGuard } from '../../apps/extension/scan-guard.js';

test('[M05.01][T12] full URL → host only shown, query/fragment dropped, nothing opened', () => {
  const c = classifyUrl('https://shop.example/item?order=demo#x');
  assert.equal(c.kind, 'web');
  assert.equal(c.host, 'shop.example');
  assert.equal(c.hadQuery, true);
  assert.ok(!JSON.stringify(c).includes('order=demo'), 'query not kept in candidate');
  const r = lookupLocal(c);
  assert.equal(r.status, 'sample_match');
  assert.equal(r.ownership, 'not_checked');
});

test('[M05.02][T13] look-alike domain is a mismatch, not a match', () => {
  const r = lookupLocal(classifyUrl('https://shop.example.other.example/'));
  assert.equal(r.status, 'sample_mismatch');
  assert.equal(r.ownership, 'not_checked');
});

test('[M05.03][T13] @handle gives no ownership verdict; private invite is not forwarded', () => {
  const cands = findCandidates('Sotuvchi @demo_sotuvchi, kanal t.me/+AbCdEfGhIjK123');
  const handle = cands.find((c) => c.kind === 'handle');
  const invite = cands.find((c) => c.kind === 'telegram_invite');
  assert.ok(handle && invite);
  assert.equal(lookupLocal(handle).status, 'unknown');
  assert.equal(lookupLocal(invite).status, 'unchecked');
  assert.ok(!JSON.stringify(invite).includes('AbCdEfGhIjK123'), 'invite token redacted');
});

test('[M05.04][T13] two channels in one text → two candidates (user must choose)', () => {
  const cands = findCandidates('t.me/checkout_demo_sample yoki t.me/checkout_demo_second');
  assert.equal(cands.filter((c) => c.kind === 'telegram_public').length, 2);
  const a = lookupLocal(cands[0]);
  assert.equal(a.status, 'sample_match');
  assert.equal(a.ownership, 'not_checked');
});

test('[M05.05][T12] credentials and non-http schemes rejected', () => {
  assert.equal(classifyUrl('https://user:pass@shop.example/').kind, 'rejected');
  assert.equal(classifyUrl('javascript:alert(1)').kind, 'rejected');
});

test('[M05.06][T07] source adapter timeout/error → explicit status, never a match', async () => {
  const c = classifyUrl('t.me/checkout_demo_sample');
  const t = await lookup(c, { simulate: 'timeout', timeoutMs: 50 });
  assert.notEqual(t.status, 'sample_match');
  const e = await lookup(c, { simulate: 'error' });
  assert.equal(e.status, 'error');
});

function memStore() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), dump: () => [...m.values()].join('') };
}

test('[M06.06][T15] history off by default; on → only time+type; limits; clear', () => {
  const s = memStore();
  assert.equal(readHistory(s).enabled, false);
  addHistory(s, 'risk');
  assert.equal(readHistory(s).items.length, 0, 'nothing stored while off');
  setHistoryEnabled(s, true);
  const now = Date.now();
  for (let i = 0; i < 25; i++) addHistory(s, 'risk', now + i);
  addHistory(s, 'Oldin pul, keyin admin', now); // free text refused
  const h = readHistory(s, now + 30);
  assert.equal(h.items.length, HISTORY_LIMITS.max);
  for (const it of h.items) assert.deepEqual(Object.keys(it).sort(), ['at', 'type']);
  assert.ok(!s.dump().includes('admin'), 'no chat text in storage');
  assert.equal(readHistory(s, now + 8 * 86400_000).items.length, 0, '7-day expiry');
  clearHistory(s);
  assert.equal(readHistory(s).items.length, 0);
  setHistoryEnabled(s, false);
  assert.equal(s.dump(), '', 'turning off deletes the key');
});

test('[M03.02][T11] file type sniffed from bytes, not extension; limits fixed', () => {
  assert.equal(sniffType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), 'image/png');
  assert.equal(sniffType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])), 'image/jpeg');
  assert.equal(sniffType(new Uint8Array([0x25, 0x50, 0x44, 0x46])), null);
  assert.equal(LIMITS.maxBytes, 8 * 1024 * 1024);
});

test('[M03.04][T10] OCR: uncertain digits / low-confidence tokens flagged for confirmation', () => {
  const f = flagTokens('Narx 45O 000 so‘m @demo_sotuvchi', [{ text: '45O', confidence: 40 }, { text: '000', confidence: 95 }]);
  assert.ok(f.length >= 1);
  assert.ok(f.some((x) => x.token === '45O'));
  assert.ok(f.some((x) => x.token === '@demo_sotuvchi' && x.why === 'nom'));
});

function fakeChrome() {
  const state = { tabs: [{ id: 1, windowId: 10, url: 'http://127.0.0.1:5178/#/check', active: true }, { id: 2, windowId: 10, url: 'https://example.org/', active: false }], captures: 0 };
  return {
    state,
    windows: { WINDOW_ID_NONE: -1 },
    tabs: {
      query: async ({ windowId }) => state.tabs.filter((t) => t.active && t.windowId === windowId),
      captureVisibleTab: async () => { state.captures++; return 'data:image/png;base64,AAAA'; },
    },
  };
}

test('[M02.03][T09] scan needs fresh grant; tab switch / navigation / reuse cancel it', async () => {
  const ch = fakeChrome();
  const g = createScanGuard(ch);
  assert.equal((await g.prepare()).ok, false, 'no grant before icon click');
  g.onActionClicked(ch.state.tabs[0]);
  const p = await g.prepare();
  assert.equal(p.ok, true);
  assert.equal(p.domain, '127.0.0.1:5178');
  const c = await g.capture(p.requestId);
  assert.equal(c.ok, true);
  assert.equal((await g.capture(p.requestId)).ok, false, 'one capture per grant');

  g.onActionClicked(ch.state.tabs[0]);
  const p2 = await g.prepare();
  g.onTabActivated({ tabId: 2 });
  assert.equal((await g.capture(p2.requestId)).ok, false, 'other tab cancels');

  g.onActionClicked(ch.state.tabs[0]);
  const p3 = await g.prepare();
  g.onTabUpdated(1, { status: 'loading' });
  assert.equal((await g.capture(p3.requestId)).ok, false, 'reload cancels');

  g.onActionClicked(ch.state.tabs[0]);
  const p4 = await g.prepare();
  g.onWindowFocus(99);
  assert.equal((await g.capture(p4.requestId)).ok, false, 'other window cancels');
  assert.equal(ch.state.captures, 1);
});

test('[M02.04][T09] page changing during capture discards the image', async () => {
  const ch = fakeChrome();
  const g = createScanGuard(ch);
  ch.tabs.captureVisibleTab = async () => { ch.state.tabs[0].url = 'https://evil.example/'; return 'data:image/png;base64,AAAA'; };
  g.onActionClicked(ch.state.tabs[0]);
  const p = await g.prepare();
  const c = await g.capture(p.requestId);
  assert.equal(c.ok, false);
  assert.equal(c.dataUrl, undefined);
});

test('[M02.05][T09] browser-internal pages cannot be scanned', async () => {
  const ch = fakeChrome();
  ch.state.tabs[0].url = 'chrome://settings/';
  const g = createScanGuard(ch);
  g.onActionClicked(ch.state.tabs[0]);
  assert.equal((await g.prepare()).ok, false);
});

test('[EXT-1.1] panel status reads nothing: grant state, Web Store refused, edge tab only with grant', async () => {
  const ch = fakeChrome();
  const g = createScanGuard(ch);
  const none = await g.state();
  assert.equal(none.ok, false);
  assert.equal(none.code, 'no_grant');
  assert.equal(g.grantTab(), null);
  g.onActionClicked(ch.state.tabs[0]);
  const s = await g.state();
  assert.deepEqual(s, { ok: true, domain: '127.0.0.1:5178' });
  assert.equal(g.grantTab(), 1);
  assert.equal(ch.state.captures, 0, 'state() never captures');
  g.onTabActivated({ tabId: 2 });
  assert.equal((await g.state()).ok, false, 'tab switch clears the status');
  for (const url of ['https://chromewebstore.google.com/detail/x', 'https://chrome.google.com/webstore/x', 'chrome://extensions/', 'file:///C:/a.pdf']) {
    ch.state.tabs[0].url = url;
    g.onActionClicked(ch.state.tabs[0]);
    const r = await g.state();
    assert.equal(r.code, 'not_scannable', url);
    assert.equal((await g.prepare()).ok, false, url);
  }
  assert.equal(ch.state.captures, 0);
});

test('[EXT-1.1] internal page without a URL reports "not scannable", not "page changed"', async () => {
  const ch = fakeChrome();
  delete ch.state.tabs[0].url; // Chrome gives no URL for chrome:// pages even after the icon click
  const g = createScanGuard(ch);
  g.onActionClicked(ch.state.tabs[0]);
  assert.equal((await g.state()).code, 'not_scannable');
  assert.equal((await g.prepare()).code, 'not_scannable');
});
