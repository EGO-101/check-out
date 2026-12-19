// @ts-check
/**
 * MVP-016: QR decoding on this device only. The browser's BarcodeDetector is used when it exists;
 * otherwise (e.g. Chrome on Windows) the vendored jsQR decoder (Apache-2.0, /vendor/jsqr/) runs
 * on a canvas copy. The image is never uploaded and the decoded address is never opened.
 */

const MAX_SIDE = 1600;
/** @type {Promise<any>|null} */ let loading = null;

/** Load the fallback decoder once, from this site (CSP: script-src 'self'). */
function loadJsQr() {
  const g = /** @type {any} */ (globalThis);
  if (g.jsQR) return Promise.resolve(g.jsQR);
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = '/vendor/jsqr/jsQR.js';
    s.onload = () => (g.jsQR ? resolve(g.jsQR) : reject(new Error('jsqr_missing')));
    s.onerror = () => { loading = null; reject(new Error('jsqr_load')); };
    document.head.append(s);
  });
  return loading;
}

/**
 * @param {Blob} file
 * @param {{native?:boolean}} [opt] native:false skips BarcodeDetector (tests, comparison)
 * @returns {Promise<{value:string, engine:'native'|'jsqr'}|null>} null = no QR code found
 */
export async function decodeQr(file, opt = {}) {
  const bmp = await createImageBitmap(file);
  try {
    const BD = /** @type {any} */ (globalThis).BarcodeDetector;
    if (BD && opt.native !== false) {
      try {
        const codes = await new BD({ formats: ['qr_code'] }).detect(bmp);
        if (codes.length) return { value: String(codes[0].rawValue || ''), engine: 'native' };
      } catch { /* fall through to jsQR */ }
    }
    const jsQR = await loadJsQr();
    const k = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * k)), hgt = Math.max(1, Math.round(bmp.height * k));
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = hgt;
    const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d', { willReadFrequently: true }));
    ctx.drawImage(bmp, 0, 0, w, hgt);
    const img = ctx.getImageData(0, 0, w, hgt);
    const code = jsQR(img.data, w, hgt, { inversionAttempts: 'attemptBoth' });
    canvas.width = 0; canvas.height = 0; // drop the pixel copy
    return code?.data ? { value: String(code.data), engine: 'jsqr' } : null;
  } finally { bmp.close(); }
}
