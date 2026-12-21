// MVP-017: OCR preprocess & quality check on synthetic images (Node, no canvas). Engine-level suite: tests/e2e/ocr-suite.spec.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assess, enhance, rotate, upscaleFactor, charAccuracy, luminance } from '../../packages/ocr/preprocess.js';

/** "Text" = dark vertical/horizontal strokes on a light page. */
function page(w = 600, h = 200, { bg = 245, ink = 20 } = {}) {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const stroke = (y > 40 && y < 160) && ((x % 24) < 4 || ((y % 40) < 4 && (x % 24) < 16));
    const v = stroke ? ink : bg; const i = (y * w + x) * 4;
    d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255;
  }
  return { data: d, width: w, height: h };
}
/** Box blur radius r. */
function blur(img, r) {
  const { width: w, height: h } = img; const g = luminance(img); const out = new Uint8ClampedArray(img.data.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0, n = 0;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < w && Y < h) { s += g[Y * w + X]; n++; } }
    const i = (y * w + x) * 4; out[i] = out[i + 1] = out[i + 2] = s / n; out[i + 3] = 255;
  }
  return { data: out, width: w, height: h };
}

test('[MVP-017] quality: clear page has no hints; dark, washed-out, blurry and tiny images are flagged', () => {
  const clear = assess(page());
  assert.deepEqual(clear.hints, [], JSON.stringify(clear));
  assert.ok(assess(page(600, 200, { bg: 40, ink: 15 })).hints.includes('dark'));
  assert.ok(assess(page(600, 200, { bg: 250, ink: 215 })).hints.includes('bright'));
  assert.ok(assess(page(600, 200, { bg: 150, ink: 110 })).hints.includes('low_contrast'));
  const b = assess(blur(page(), 3));
  assert.ok(b.hints.includes('blurry'), JSON.stringify(b));
  assert.ok(assess(page(300, 120)).hints.includes('small'));
});

test('[MVP-017] enhance: low contrast is stretched to full range; light-on-dark (dark theme) is inverted to dark-on-light', () => {
  const e = assess(enhance(page(600, 200, { bg: 150, ink: 110 })));
  assert.ok(e.contrast > 200, `contrast ${e.contrast}`);
  const dark = page(600, 200, { bg: 25, ink: 230 });
  assert.ok(assess(dark).lightText);
  const inv = enhance(dark);
  assert.ok(assess(inv).mean > 180 && !assess(inv).lightText, 'background became light');
});

test('Enhancement preserves sparse strokes on a bright screenshot', () => {
  const data = new Uint8ClampedArray(100 * 100 * 4).fill(255);
  for (let i = 0; i < 10; i++) data.fill(20, i * 4, i * 4 + 3);
  const result = enhance({ data, width: 100, height: 100 });
  assert.equal(result.data[0], 0);
  assert.equal(result.data[400], 255);
});

test('[MVP-017] rotate: quarter turns keep pixels; four turns return the original', () => {
  const p = page(60, 20);
  const r90 = rotate(p, 90);
  assert.deepEqual([r90.width, r90.height], [20, 60]);
  const back = rotate(rotate(rotate(r90, 90), 90), 90);
  assert.deepEqual(Buffer.from(back.data), Buffer.from(p.data));
  assert.deepEqual(Buffer.from(rotate(rotate(p, 180), 180).data), Buffer.from(p.data));
  assert.equal(upscaleFactor(1600, 900), 1); assert.equal(upscaleFactor(500, 200), 2); assert.equal(upscaleFactor(200, 100), 3);
  assert.equal(charAccuracy('Kanal narxi 450 000', 'kanal  narxi 450 000'), 1);
  assert.ok(charAccuracy('Kanal narxi 450 000', 'Kana1 narxi 45O 000') < 1);
});
