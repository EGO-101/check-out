// MVP-017 / M03: synthetic OCR suite on the real local engine (tesseract.js, uzb+uzb_cyrl, offline).
// Each variant is read twice — raw and through packages/ocr/preprocess.js — and the result is written as evidence.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const out = path.resolve('CHECK-OUT-Progress/evidence/MVP-017');
fs.mkdirSync(out, { recursive: true });

const LINES = ['Kanal narxi 450 000 som', 'Oldindan 50% tolang @shop_uz'];
const KEYS = ['450', '50%', '@shop_uz'];

test('[MVP-017][M03] synthetic suite: clear / blurred / dark theme / low contrast / small / rotated / corrupted', async ({ page }) => {
  test.setTimeout(300_000);
  const outside = [];
  const origin = new URL(page.context()._options?.baseURL || 'http://127.0.0.1').origin;
  await page.route('**/*', (r) => { const u = r.request().url(); if (u.startsWith('http') && !u.startsWith(origin)) { outside.push(u); return r.abort(); } return r.continue(); });
  await page.goto('/');
  await page.waitForFunction(() => !!(/** @type {any} */ (globalThis).Tesseract), null, { timeout: 30_000 });
  const rows = await page.evaluate(async ({ LINES, KEYS }) => {
    const { OcrRunner } = await import('/packages/ocr/ocr.js');
    const { assess, prepareCanvas, charAccuracy } = await import('/packages/ocr/preprocess.js');
    /** @param {{bg:string, ink:string, px:number, blur?:number, rot?:number}} v */
    const make = (v) => {
      const W = Math.round(v.px * 17), H = Math.round(v.px * 3.4);
      const c = document.createElement('canvas'); const rot = v.rot || 0;
      c.width = rot ? H : W; c.height = rot ? W : H;
      const g = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
      g.fillStyle = v.bg; g.fillRect(0, 0, c.width, c.height);
      if (rot) { g.translate(c.width / 2, c.height / 2); g.rotate((rot * Math.PI) / 180); g.translate(-W / 2, -H / 2); }
      if (v.blur) g.filter = `blur(${v.blur}px)`;
      g.fillStyle = v.ink; g.font = `${v.px}px Arial`;
      g.fillText(LINES[0], v.px * 0.5, v.px * 1.4); g.fillText(LINES[1], v.px * 0.5, v.px * 2.8);
      return c;
    };
    const variants = [
      { id: 'clear', bg: '#ffffff', ink: '#111111', px: 44 },
      { id: 'blurred', bg: '#ffffff', ink: '#111111', px: 44, blur: 1.8 },
      { id: 'dark_theme', bg: '#121417', ink: '#d8dde3', px: 44 },
      { id: 'low_contrast', bg: '#9c9c9c', ink: '#707070', px: 44 },
      { id: 'small', bg: '#ffffff', ink: '#222222', px: 15 },
      { id: 'rotated_90', bg: '#ffffff', ink: '#111111', px: 44, rot: 90, fix: 270 },
    ];
    const ocr = new OcrRunner({ assetBase: '/vendor' });
    const ref = LINES.join('\n');
    const res = [];
    for (const v of variants) {
      const c = make(v);
      const q = assess(/** @type {any} */ (/** @type {CanvasRenderingContext2D} */ (c.getContext('2d')).getImageData(0, 0, c.width, c.height)));
      const raw = await ocr.recognize(c);
      const pre = await ocr.recognize(prepareCanvas(c, { rotation: /** @type {any} */ (v.fix || 0), enhance: true }));
      const keys = (/** @type {string} */ t) => KEYS.filter((k) => t.replace(/\s+/g, ' ').includes(k));
      res.push({ id: v.id, size: `${c.width}x${c.height}`, hints: q.hints, lightText: q.lightText,
        raw: { acc: +charAccuracy(ref, raw.text || '').toFixed(3), keys: keys(raw.text || ''), text: raw.text || raw.error },
        pre: { acc: +charAccuracy(ref, pre.text || '').toFixed(3), keys: keys(pre.text || ''), text: pre.text || pre.error } });
    }
    await ocr.dispose();
    return res;
  }, { LINES, KEYS });

  fs.writeFileSync(path.join(out, 'ocr-suite.json'), JSON.stringify({ engine: 'tesseract.js 7 (lokal, uzb+uzb_cyrl)', reference: LINES.join(' / '), keys: KEYS, at: new Date().toISOString(), rows }, null, 2));
  const by = Object.fromEntries(rows.map((r) => [r.id, r]));
  for (const r of rows) {
    // preprocess must never make a variant clearly worse, and must recover the money amount everywhere
    expect(r.pre.acc, `${r.id} preprocess not worse`).toBeGreaterThanOrEqual(r.raw.acc - 0.05);
    expect(r.pre.keys, `${r.id} amount recovered`).toContain('450');
  }
  expect(by.clear.pre.acc).toBeGreaterThanOrEqual(0.85);
  expect(by.rotated_90.pre.acc, 'user rotation fixes a sideways screenshot').toBeGreaterThan(by.rotated_90.raw.acc + 0.3);
  expect(by.dark_theme.lightText).toBe(true);
  expect(by.low_contrast.hints).toContain('low_contrast');
  expect(by.small.hints).toContain('small');
  expect(by.blurred.hints).toContain('blurry');
  expect(outside, 'OCR runs offline').toEqual([]);
});

test('[MVP-017][M03] app flow: rotate → read → every number/link confirmed before analysis; corrupted file is refused', async ({ page }) => {
  test.setTimeout(150_000);
  await page.goto('/#/scan/screenshot');
  const png = await page.evaluate(() => {
    const W = 900, H = 160; const c = document.createElement('canvas'); c.width = H; c.height = W;
    const g = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
    g.fillStyle = '#fff'; g.fillRect(0, 0, H, W); g.translate(H / 2, W / 2); g.rotate(Math.PI / 2); g.translate(-W / 2, -H / 2);
    g.fillStyle = '#111'; g.font = '44px Arial'; g.fillText('Kanal narxi 450 000 som', 20, 60); g.fillText('Oldin pul, keyin admin', 20, 125);
    return c.toDataURL('image/png').split(',')[1];
  });
  await page.locator('#shot-file').setInputFiles({ name: 'yonbosh.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await page.getByRole('button', { name: 'Chapga burish' }).click();
  await page.getByRole('button', { name: 'Matnni o‘qish' }).click();
  const ta = page.locator('#shot-text');
  await expect(ta).toBeVisible({ timeout: 90_000 });
  await expect(ta).toHaveValue(/450/);
  const use = page.getByRole('button', { name: 'Tasdiqlash va tekshirish' });
  await expect(use).toBeDisabled();
  const boxes = page.locator('#shot-flags input[type=checkbox]');
  expect(await boxes.count()).toBeGreaterThan(0);
  for (const b of await boxes.all()) await b.check();
  await expect(use).toBeEnabled();
  await page.screenshot({ path: path.join(out, 'ocr-confirm.png'), fullPage: true });
  await use.click();
  await expect(page.locator('.verdict h2')).toBeVisible({ timeout: 30_000 });
  // corrupted: PNG signature, broken body
  await page.goto('/#/history'); await page.goto('/#/scan/screenshot');
  await page.locator('#shot-file').setInputFiles({ name: 'buzilgan.png', mimeType: 'image/png', buffer: Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 7)]) });
  await expect(page.getByRole('alert')).toContainText('Rasmni ochib bo‘lmadi');
});
