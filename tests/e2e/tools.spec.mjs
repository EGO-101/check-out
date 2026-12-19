// Stage 3 E2E: receipt checker (P06 wording), APK inspector on a synthetic trojan, QR graceful path,
// SOS wizard (timer, masked evidence download). Nothing leaves 127.0.0.1.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const shots = path.resolve('CHECK-OUT-Progress/evidence/LOCAL-TOOLS');
fs.mkdirSync(shots, { recursive: true });
const init = () => { if (!sessionStorage.getItem('__init')) { localStorage.clear(); localStorage.setItem('checkout.prefs.v2', JSON.stringify({ lang: 'uz', palette: 'cyber', theme: 'dark' })); sessionStorage.setItem('__init', '1'); } };
async function open(page, hash, baseURL) {
  const origin = new URL(String(baseURL)).origin;
  const out = [];
  await page.route('**/*', (r) => { const u = r.request().url(); if (u.startsWith(origin) || u.startsWith('data:') || u.startsWith('blob:')) return r.continue(); out.push(u); return r.abort(); });
  await page.addInitScript(init);
  await page.goto('/' + hash);
  await expect(page.locator('#boot')).toHaveCount(0, { timeout: 10_000 });
  return out;
}

// --- tiny AXML + ZIP builders (same format as the unit test)
function axml(elements) {
  const strings = []; const S = (s) => { let i = strings.indexOf(s); if (i < 0) { strings.push(s); i = strings.length - 1; } return i; };
  const NS = S('http://schemas.android.com/apk/res/android'); const chunks = [];
  for (const el of elements) {
    const name = S(el.name); const attrs = Object.entries(el.attrs).map(([k, v]) => [S(k), S(v)]);
    const b = Buffer.alloc(36 + 20 * attrs.length);
    b.writeUInt16LE(0x0102, 0); b.writeUInt16LE(16, 2); b.writeUInt32LE(b.length, 4); b.writeUInt32LE(0xffffffff, 16); b.writeUInt32LE(name, 20); b.writeUInt16LE(20, 24); b.writeUInt16LE(20, 26); b.writeUInt16LE(attrs.length, 28);
    attrs.forEach(([k, v], i) => { const o = 36 + i * 20; b.writeUInt32LE(NS, o); b.writeUInt32LE(k, o + 4); b.writeUInt32LE(v, o + 8); b.writeUInt16LE(8, o + 12); b[o + 15] = 3; b.writeUInt32LE(v, o + 16); });
    chunks.push(b);
  }
  const data = Buffer.concat(strings.map((s) => { const x = Buffer.alloc(4 + s.length * 2); x.writeUInt16LE(s.length, 0); for (let i = 0; i < s.length; i++) x.writeUInt16LE(s.charCodeAt(i), 2 + i * 2); return x; }));
  const pool = Buffer.alloc(28 + 4 * strings.length + data.length + ((4 - (data.length % 4)) % 4));
  pool.writeUInt16LE(1, 0); pool.writeUInt16LE(28, 2); pool.writeUInt32LE(pool.length, 4); pool.writeUInt32LE(strings.length, 8); pool.writeUInt32LE(28 + 4 * strings.length, 20);
  let off = 0; strings.forEach((s, i) => { pool.writeUInt32LE(off, 28 + i * 4); off += 4 + s.length * 2; }); data.copy(pool, 28 + 4 * strings.length);
  const body = Buffer.concat([pool, ...chunks]); const head = Buffer.alloc(8); head.writeUInt16LE(3, 0); head.writeUInt16LE(8, 2); head.writeUInt32LE(8 + body.length, 4);
  return Buffer.concat([head, body]);
}
function zip(name, raw) {
  const data = zlib.deflateRawSync(raw); const n = Buffer.from(name);
  const l = Buffer.alloc(30); l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(8, 8); l.writeUInt32LE(zlib.crc32(raw), 14); l.writeUInt32LE(data.length, 18); l.writeUInt32LE(raw.length, 22); l.writeUInt16LE(n.length, 26);
  const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(zlib.crc32(raw), 16); c.writeUInt32LE(data.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(n.length, 28);
  const e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(1, 8); e.writeUInt16LE(1, 10); e.writeUInt32LE(46 + n.length, 12); e.writeUInt32LE(30 + n.length + data.length, 16);
  return Buffer.concat([l, n, data, c, n, e]);
}

test('[RECEIPT][P06] receipt checker names contradictions and never says genuine', async ({ page, baseURL }) => {
  const ext = await open(page, '#/', baseURL);
  await page.locator('[data-tool="receipt"]').click();
  await page.getByLabel('Chekdagi matn (tekshirib, tuzating)').fill('Payme\nMuvaffaqiyatli\n30 000 so‘m\n**** 9999\n18.12.2026 14:32\nID: 6123abc45def');
  await page.getByLabel('Kutilgan summa (so‘m)').fill('300 000');
  await page.getByLabel('Sizning kartangiz oxirgi 4 raqami').fill('1116');
  await page.locator('[data-receipt-check]').click();
  await expect(page.locator('[data-receipt="contradiction"]')).toBeVisible();
  await expect(page.getByText('Chekdagi summa 30000 so‘m, kutilgan 300000 so‘m')).toBeVisible();
  await page.getByLabel('Chekdagi matn (tekshirib, tuzating)').fill('Payme\nMuvaffaqiyatli\n300 000 so‘m\n**** 1116\n18.12.2026 14:32\nID: 6123abc45def');
  await page.locator('[data-receipt-check]').click();
  await expect(page.locator('[data-receipt="no_edit_signs"]')).toContainText('bank ilovasida tasdiqlang');
  await expect(page.locator('main')).not.toContainText(/haqiqiy chek|xavfsiz chek/i);
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(shots, 'receipt.png'), fullPage: true });
  expect(ext).toEqual([]);
});

test('[APK][MVP-016][T10] APK inspector flags an SMS/accessibility trojan locally; QR path is graceful', async ({ page, baseURL }) => {
  const ext = await open(page, '#/apk', baseURL);
  const manifest = axml([{ name: 'manifest', attrs: { package: 'com.taklifnoma.photo' } },
    ...['RECEIVE_SMS', 'READ_SMS', 'REQUEST_INSTALL_PACKAGES'].map((p) => ({ name: 'uses-permission', attrs: { name: `android.permission.${p}` } })),
    { name: 'service', attrs: { name: '.H', permission: 'android.permission.BIND_ACCESSIBILITY_SERVICE' } }]);
  await page.locator('#apk-file').setInputFiles({ name: 'Taklifnoma.apk', mimeType: 'application/vnd.android.package-archive', buffer: zip('AndroidManifest.xml', manifest) });
  await expect(page.locator('[data-apk="high"]')).toBeVisible();
  await expect(page.getByText('com.taklifnoma.photo', { exact: false })).toBeVisible();
  await expect(page.getByText('Kelgan SMS’larni (bank kodlarini) o‘qiydi')).toBeVisible();
  await expect(page.getByText('Ekrandagi hamma narsani ko‘radi va siz uchun bosadi')).toBeVisible();
  await page.locator('#apk-file').setInputFiles({ name: 'x.apk', mimeType: 'application/octet-stream', buffer: Buffer.from('not a zip') });
  await expect(page.locator('[data-apk="error"]')).toContainText('APK (ZIP) fayl emas');
  // QR: a plain PNG has no code; the page must say so (or that the browser cannot read QR) — never crash
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==', 'base64');
  await page.locator('#qr-file').setInputFiles({ name: 'q.png', mimeType: 'image/png', buffer: png });
  await expect(page.getByText(/QR kod topilmadi|QR o‘qishni qo‘llamaydi/)).toBeVisible();
  // a real QR with a phishing link: decoded on the device (BarcodeDetector or the jsQR fallback),
  // only analysed — never opened, no page navigation, no external request
  const pages = page.context().pages().length;
  await page.locator('#qr-file').setInputFiles('tests/fixtures/qr-paymee.png');
  await expect(page.locator('[data-qr="value"]')).toHaveText('http://paymee.uz/login');
  await expect(page.locator('#apk-h ~ * .banner.lv-high, .banner.lv.lv-high').first()).toContainText('paymee.uz');
  expect(['native', 'jsqr']).toContain(await page.locator('[data-qr="value"]').evaluate((el) => /** @type {HTMLElement} */ (el.parentElement).dataset.qrEngine));
  expect(page.context().pages().length).toBe(pages);
  expect(page.url()).toContain('#/apk');
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(shots, 'apk.png'), fullPage: true });
  expect(ext).toEqual([]);
});

test('[SOS] offline wizard: timer runs, evidence JSON keeps only the masked card', async ({ page, baseURL }) => {
  const ext = await open(page, '#/', baseURL);
  await page.locator('[data-tool="sos"]').click();
  const timer = page.locator('[data-sos="timer"]');
  await expect(timer).not.toHaveText('00:00', { timeout: 4000 });
  await page.getByLabel('Nima bo‘ldi').fill('Telefon uchun avans yubordim, sotuvchi yo‘qoldi. Karta 8600 1234 5678 9012');
  await page.getByLabel('Firibgar kartasi').fill('8600 1234 5678 9012');
  await page.getByLabel('Summa (so‘m)').fill('500000');
  const dl = page.waitForEvent('download');
  await page.locator('[data-sos="json"]').click();
  const file = await (await dl).path();
  const json = fs.readFileSync(String(file), 'utf8');
  expect(json).not.toContain('5678 9012'); expect(json).not.toContain('8600123456789012');
  expect(JSON.parse(json).sellerCard).toMatch(/^8600 •+/);
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(shots, 'sos.png'), fullPage: true });
  expect(ext).toEqual([]);
});
