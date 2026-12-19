// Stage 3 local modules: fake-receipt checker (P06 rule) and the APK inspector (ZIP + Android Binary XML).
// The APK fixture is built here byte by byte (real AXML chunks, real ZIP with deflate) — nothing downloaded.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { parseReceipt, compareReceipt, toMinor } from '../../packages/receipt/receipt.js';
import { analyseApk, parseAxml, zipEntries } from '../../packages/apk/apk.js';

test('[RECEIPT-1] parses Payme / Click / bank receipt text (amount, date, time, txn, last4, status)', () => {
  assert.equal(toMinor('1 250 000,00'), 125_000_000);
  assert.equal(toMinor('300,000'), 30_000_000);
  const p = parseReceipt('Payme\nTo‘lov muvaffaqiyatli\nSumma: 300 000 so‘m\nKarta: 8600 **** **** 1116\n18.12.2026 14:32\nTranzaksiya ID: 6123abc45def');
  assert.equal(p.provider, 'payme'); assert.equal(p.amountMinor, 30_000_000); assert.equal(p.date, '2026-12-18'); assert.equal(p.time, '14:32');
  assert.equal(p.last4, '1116'); assert.equal(p.txnId, '6123abc45def'); assert.equal(p.status, 'success');
  const ru = parseReceipt('Click\nПлатёж успешно выполнен\nСумма 1 250 000,00 сум\nЧек № 99887766\n2026-12-18');
  assert.equal(ru.amountMinor, 125_000_000); assert.equal(ru.date, '2026-12-18'); assert.equal(ru.txnId, '99887766'); assert.equal(ru.status, 'success');
});

test('[RECEIPT-2][P06] never SAFE: best case says "no editing signs, confirm in the bank app"; contradictions are named', () => {
  const ok = compareReceipt(parseReceipt('Payme\nMuvaffaqiyatli\n300 000 so‘m\n**** 1116\n18.12.2026 14:32\nID: 6123abc45def'), { amountSom: 300000, last4: '1116', today: '2026-12-18' }, { exif: false });
  assert.equal(ok.verdict, 'no_edit_signs');
  assert.ok(ok.findings.some((f) => f.id === 'confirm_in_bank'), 'always tells to confirm in the bank');
  assert.ok(ok.findings.some((f) => f.id === 'exif_missing_normal' && f.sev === 'info'), 'missing EXIF is not an error');
  assert.ok(!JSON.stringify(ok).match(/safe|genuine|haqiqiy|real/i), 'no SAFE / GENUINE wording anywhere');
  const bad = compareReceipt(parseReceipt('Payme\nMuvaffaqiyatli\n30 000 so‘m\n**** 9999\n25.12.2026'), { amountSom: 300000, last4: '1116', today: '2026-12-18' });
  assert.equal(bad.verdict, 'contradiction');
  for (const id of ['amount_mismatch', 'card_mismatch', 'future_date']) assert.ok(bad.findings.some((f) => f.id === id), id);
  const thin = compareReceipt(parseReceipt('rasm xira'), { amountSom: 300000 });
  assert.equal(thin.verdict, 'incomplete');
  const pend = compareReceipt(parseReceipt('Click\nВ обработке\n300 000 сум\n18.12.2026\nЧек № 12345678'), { amountSom: 300000 });
  assert.ok(pend.findings.some((f) => f.id === 'status_pending'));
});

// ---- minimal AXML + ZIP writers (test fixture only)
function axml(elements) {
  const strings = [];
  const S = (s) => { let i = strings.indexOf(s); if (i < 0) { strings.push(s); i = strings.length - 1; } return i; };
  const NS = S('http://schemas.android.com/apk/res/android');
  const chunks = [];
  for (const el of elements) {
    const name = S(el.name);
    const attrs = Object.entries(el.attrs).map(([k, v]) => [S(k), S(v)]);
    const b = Buffer.alloc(16 + 20 + 20 * attrs.length);
    b.writeUInt16LE(0x0102, 0); b.writeUInt16LE(16, 2); b.writeUInt32LE(b.length, 4); b.writeUInt32LE(1, 8); b.writeUInt32LE(0xffffffff, 12);
    b.writeUInt32LE(0xffffffff, 16); b.writeUInt32LE(name, 20); b.writeUInt16LE(20, 24); b.writeUInt16LE(20, 26); b.writeUInt16LE(attrs.length, 28);
    attrs.forEach(([k, v], i) => { const o = 36 + i * 20; b.writeUInt32LE(NS, o); b.writeUInt32LE(k, o + 4); b.writeUInt32LE(i % 2 ? 0xffffffff : v, o + 8); b.writeUInt16LE(8, o + 12); b[o + 15] = 0x03; b.writeUInt32LE(v, o + 16); });
    const e = Buffer.alloc(24); e.writeUInt16LE(0x0103, 0); e.writeUInt16LE(16, 2); e.writeUInt32LE(24, 4); e.writeUInt32LE(0xffffffff, 16); e.writeUInt32LE(name, 20);
    chunks.push(b, e);
  }
  const data = Buffer.concat(strings.map((s) => { const x = Buffer.alloc(2 + s.length * 2 + 2); x.writeUInt16LE(s.length, 0); for (let i = 0; i < s.length; i++) x.writeUInt16LE(s.charCodeAt(i), 2 + i * 2); return x; }));
  const pad = (4 - (data.length % 4)) % 4;
  const pool = Buffer.alloc(28 + 4 * strings.length + data.length + pad);
  pool.writeUInt16LE(0x0001, 0); pool.writeUInt16LE(28, 2); pool.writeUInt32LE(pool.length, 4); pool.writeUInt32LE(strings.length, 8);
  pool.writeUInt32LE(28 + 4 * strings.length, 20);
  let off = 0; strings.forEach((s, i) => { pool.writeUInt32LE(off, 28 + i * 4); off += 2 + s.length * 2 + 2; });
  data.copy(pool, 28 + 4 * strings.length);
  const body = Buffer.concat([pool, ...chunks]);
  const head = Buffer.alloc(8); head.writeUInt16LE(0x0003, 0); head.writeUInt16LE(8, 2); head.writeUInt32LE(8 + body.length, 4);
  return Buffer.concat([head, body]);
}
function zip(files) {
  const locals = []; const central = []; let offset = 0;
  for (const [name, raw, method] of files) {
    const data = method === 8 ? zlib.deflateRawSync(raw) : raw;
    const n = Buffer.from(name);
    const crc = zlib.crc32(raw);
    const l = Buffer.alloc(30); l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(20, 4); l.writeUInt16LE(method, 8); l.writeUInt32LE(crc, 14); l.writeUInt32LE(data.length, 18); l.writeUInt32LE(raw.length, 22); l.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(method, 10); c.writeUInt32LE(crc, 16); c.writeUInt32LE(data.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(offset, 42);
    locals.push(l, n, data); central.push(c, n); offset += 30 + n.length + data.length;
  }
  const cd = Buffer.concat(central);
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...locals, cd, end]));
}
const P = (x) => `android.permission.${x}`;

test('[APK-1] real AXML string pool and attributes are parsed (not a byte regex)', () => {
  const x = axml([{ name: 'manifest', attrs: { package: 'uz.bank.bonus' } }, { name: 'uses-permission', attrs: { name: P('READ_SMS') } }]);
  const r = parseAxml(new Uint8Array(x));
  assert.deepEqual(r.elements.map((e) => e.name), ['manifest', 'uses-permission']);
  assert.equal(r.elements[0].attrs.package, 'uz.bank.bonus');
  assert.equal(r.elements[1].attrs.name, P('READ_SMS'));
  assert.throws(() => parseAxml(new TextEncoder().encode('<manifest/>')), /not_axml/);
});

test('[APK-2][MVP-016] a "Taklifnoma.apk"-style trojan: SMS + accessibility + installer → HIGH; harmless app → LOW', async () => {
  const bad = axml([
    { name: 'manifest', attrs: { package: 'com.taklifnoma.photo' } },
    ...['RECEIVE_SMS', 'READ_SMS', 'REQUEST_INSTALL_PACKAGES', 'SYSTEM_ALERT_WINDOW', 'INTERNET'].map((p) => ({ name: 'uses-permission', attrs: { name: P(p) } })),
    { name: 'service', attrs: { name: '.Helper', permission: P('BIND_ACCESSIBILITY_SERVICE') } },
  ]);
  const apk = zip([['classes.dex', Buffer.from('dex\n035'), 0], ['AndroidManifest.xml', bad, 8], ['res/a.png', Buffer.alloc(10), 0]]);
  assert.equal(zipEntries(apk).length, 3);
  const r = await analyseApk(apk);
  assert.equal(r.ok, true);
  assert.equal(r.packageName, 'com.taklifnoma.photo');
  assert.equal(r.level, 'high');
  for (const p of ['RECEIVE_SMS', 'READ_SMS', 'BIND_ACCESSIBILITY_SERVICE', 'REQUEST_INSTALL_PACKAGES', 'SYSTEM_ALERT_WINDOW']) assert.ok(r.dangerous.some((d) => d.name === P(p)), p);
  assert.ok(r.permissions.includes(P('INTERNET')) && !r.dangerous.some((d) => d.name === P('INTERNET')), 'INTERNET alone is not dangerous');

  const okApk = zip([['AndroidManifest.xml', axml([{ name: 'manifest', attrs: { package: 'uz.notes' } }, { name: 'uses-permission', attrs: { name: P('INTERNET') } }]), 0]]);
  const ok = await analyseApk(okApk);
  assert.equal(ok.level, 'low'); assert.deepEqual(ok.dangerous, []);
});

test('[APK-3] broken inputs fail closed with a code, never crash', async () => {
  assert.deepEqual(await analyseApk(new Uint8Array([1, 2, 3])), { ok: false, code: 'not_zip' });
  assert.deepEqual(await analyseApk(zip([['readme.txt', Buffer.from('hi'), 0]])), { ok: false, code: 'no_manifest' });
  assert.deepEqual(await analyseApk(zip([['AndroidManifest.xml', Buffer.from('<manifest package="x"/>'), 0]])), { ok: false, code: 'not_axml' });
});

test('[QR-1][MVP-016] vendored jsQR fallback decodes QR codes (synthetic fixtures, no network)', async () => {
  const { default: jsQR } = await import('jsqr');
  const { encodeQr } = await import('../fixtures/make-qr.mjs');
  for (const text of ['http://paymee.uz/login', 'https://t.me/joinchat/AAAAAE', 'tel:+998901234567']) {
    const m = encodeQr(text); const s = 5, q = 4, n = (m.length + 2 * q) * s;
    const d = new Uint8ClampedArray(n * n * 4).fill(255);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const my = Math.floor(y / s) - q, mx = Math.floor(x / s) - q;
      if (my >= 0 && mx >= 0 && my < m.length && mx < m.length && m[my][mx]) { const o = (y * n + x) * 4; d[o] = d[o + 1] = d[o + 2] = 0; }
    }
    assert.equal(jsQR(d, n, n)?.data, text);
  }
  assert.equal(jsQR(new Uint8ClampedArray(40 * 40 * 4).fill(255), 40, 40), null, 'blank image → no code');
});
