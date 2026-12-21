// @ts-check
/**
 * MVP-017 — OCR preprocess and quality check (TECHNICAL-SPEC M03: rotate, crop, colour/contrast).
 * Pure functions on ImageData-like objects ({data, width, height}, RGBA) so they run in the browser,
 * the extension and in Node tests alike. Nothing here leaves the device.
 */

/** @typedef {{data:Uint8ClampedArray, width:number, height:number}} Img */

export const QUALITY = Object.freeze({ dark: 70, bright: 215, lowContrast: 70, blurry: 60, smallSide: 500, upscaleBelow: 1000, maxUpscale: 3 });

/** Luminance (0..255) of every pixel. @param {Img} img */
export function luminance(img) {
  const n = img.width * img.height; const out = new Uint8ClampedArray(n); const d = img.data;
  for (let i = 0, j = 0; i < n; i++, j += 4) out[i] = (d[j] * 299 + d[j + 1] * 587 + d[j + 2] * 114) / 1000;
  return out;
}

/** p-th percentile of a 0..255 histogram. @param {Uint32Array} hist @param {number} total @param {number} p */
function pct(hist, total, p) {
  const want = total * p; let acc = 0;
  for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= want) return v; }
  return 255;
}

/**
 * Measure what would hurt OCR: darkness, glare, low contrast, blur, tiny image.
 * @param {Img} img
 * @returns {{mean:number, contrast:number, sharpness:number, lightText:boolean, hints:('dark'|'bright'|'low_contrast'|'blurry'|'small')[]}}
 */
export function assess(img) {
  const g = luminance(img); const { width: w, height: h } = img;
  const hist = new Uint32Array(256); let sum = 0;
  for (const v of g) { hist[v]++; sum += v; }
  const mean = sum / g.length;
  const lo = pct(hist, g.length, 0.02); const hi = pct(hist, g.length, 0.98);
  // sharpness: mean |Laplacian| over pixels that sit on an edge (text strokes), sampled for speed
  let lap = 0; let edges = 0; const step = Math.max(1, Math.floor(Math.sqrt((w * h) / 250_000)));
  for (let y = 1; y < h - 1; y += step) for (let x = 1; x < w - 1; x += step) {
    const i = y * w + x;
    const l = Math.abs(4 * g[i] - g[i - 1] - g[i + 1] - g[i - w] - g[i + w]);
    if (Math.abs(g[i + 1] - g[i - 1]) + Math.abs(g[i + w] - g[i - w]) > 24) { lap += l; edges++; }
  }
  const sharpness = edges ? lap / edges : 0;
  // most pixels are background: a dark background means light text (dark theme screenshot)
  const lightText = pct(hist, g.length, 0.5) < 110;
  /** @type {('dark'|'bright'|'low_contrast'|'blurry'|'small')[]} */
  const hints = [];
  if (mean < QUALITY.dark && hi - lo < 120) hints.push('dark');
  if (mean > QUALITY.bright && hi - lo < 120) hints.push('bright');
  if (hi - lo < QUALITY.lowContrast) hints.push('low_contrast');
  if (edges > 50 && sharpness < QUALITY.blurry) hints.push('blurry');
  if (Math.max(w, h) < QUALITY.smallSide) hints.push('small');
  return { mean: Math.round(mean), contrast: hi - lo, sharpness: Math.round(sharpness), lightText, hints };
}

/**
 * Grayscale + percentile contrast stretch; light-on-dark text is inverted so the engine sees dark text
 * on a light background. Returns a new image; the input is not changed.
 * @param {Img} img
 */
export function enhance(img) {
  const g = luminance(img);
  const hist = new Uint32Array(256); for (const v of g) hist[v]++;
  let lo = pct(hist, g.length, 0.01); let hi = pct(hist, g.length, 0.99);
  // Sparse lettering can occupy less than 1% of the image. Retain those pixels
  // instead of stretching a histogram whose two percentile bounds are identical.
  if (hi - lo < 24) {
    lo = hist.findIndex((n) => n > 0);
    hi = hist.findLastIndex((n) => n > 0);
  }
  const invert = pct(hist, g.length, 0.5) < 110;
  const out = new Uint8ClampedArray(img.data.length);
  for (let i = 0, j = 0; i < g.length; i++, j += 4) {
    let v = hi > lo ? ((g[i] - lo) * 255) / (hi - lo) : g[i];
    if (invert) v = 255 - v;
    out[j] = out[j + 1] = out[j + 2] = v; out[j + 3] = 255;
  }
  return { data: out, width: img.width, height: img.height };
}

/** Quarter-turn rotation (user correction for sideways photos). @param {Img} img @param {0|90|180|270} deg */
export function rotate(img, deg) {
  const { width: w, height: h, data: d } = img;
  if (!deg) return { data: new Uint8ClampedArray(d), width: w, height: h };
  const W = deg === 180 ? w : h; const H = deg === 180 ? h : w; const out = new Uint8ClampedArray(d.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [X, Y] = deg === 90 ? [h - 1 - y, x] : deg === 180 ? [w - 1 - x, h - 1 - y] : [y, w - 1 - x];
    const s = (y * w + x) * 4; const t = (Y * W + X) * 4;
    out[t] = d[s]; out[t + 1] = d[s + 1]; out[t + 2] = d[s + 2]; out[t + 3] = d[s + 3];
  }
  return { data: out, width: W, height: H };
}

/** How much to enlarge a small screenshot before OCR (text below ~20 px is read poorly). @param {number} w @param {number} h */
export function upscaleFactor(w, h) {
  const side = Math.max(w, h);
  return side >= QUALITY.upscaleBelow ? 1 : Math.min(QUALITY.maxUpscale, Math.ceil(QUALITY.upscaleBelow / side));
}

/**
 * Browser helper: rotate, enlarge genuinely small images and enhance dark or low-contrast images.
 * Preserve original pixels for clear, adequately sized screenshots.
 * @param {HTMLCanvasElement} src @param {{rotation?:0|90|180|270, enhance?:boolean}} [o]
 */
export function prepareCanvas(src, o = {}) {
  const ctx = /** @type {CanvasRenderingContext2D} */ (src.getContext('2d', { willReadFrequently: true }));
  let img = /** @type {Img} */ (ctx.getImageData(0, 0, src.width, src.height));
  img = rotate(img, o.rotation || 0);
  const quality = assess(img);
  const k = Math.max(img.width, img.height) < QUALITY.smallSide ? upscaleFactor(img.width, img.height) : 1;
  const tmp = document.createElement('canvas'); tmp.width = img.width; tmp.height = img.height;
  const tctx = /** @type {CanvasRenderingContext2D} */ (tmp.getContext('2d'));
  tctx.putImageData(new ImageData(new Uint8ClampedArray(img.data), img.width, img.height), 0, 0);
  const out = k === 1 ? tmp : document.createElement('canvas');
  if (k !== 1) { out.width = img.width * k; out.height = img.height * k; }
  const octx = /** @type {CanvasRenderingContext2D} */ (out.getContext('2d', { willReadFrequently: true }));
  if (k !== 1) {
    octx.imageSmoothingEnabled = true; octx.imageSmoothingQuality = 'high';
    octx.drawImage(tmp, 0, 0, out.width, out.height);
  }
  if (o.enhance !== false && (quality.lightText || quality.contrast < 120)) {
    const e = enhance(/** @type {Img} */ (octx.getImageData(0, 0, out.width, out.height)));
    octx.putImageData(new ImageData(new Uint8ClampedArray(e.data), e.width, e.height), 0, 0);
  }
  return out;
}

/**
 * Character accuracy of OCR text against a reference (1 − Levenshtein / length), case and space-insensitive.
 * Used by the synthetic suite to report quality, never by the product to decide risk.
 * @param {string} ref @param {string} got
 */
export function charAccuracy(ref, got) {
  const norm = (/** @type {string} */ s) => s.toLowerCase().replace(/\s+/g, ' ').trim();
  const a = norm(ref); const b = norm(got);
  if (!a.length) return b.length ? 0 : 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return Math.max(0, 1 - prev[b.length] / a.length);
}
