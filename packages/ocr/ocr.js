// @ts-check
/**
 * Local OCR (browser). Tesseract.js worker + WASM + uzb / uzb_cyrl language data
 * are shipped inside the build (vendor/), never fetched from a CDN.
 * Image bytes never leave the device. OCR text is a DRAFT: numbers, %, @names,
 * URLs and IDs must be confirmed by the user before analysis.
 */

export const LIMITS = Object.freeze({ maxBytes: 8 * 1024 * 1024, maxPixels: 16_000_000, timeoutMs: 45_000 });

/** @param {Uint8Array} b */
export function sniffType(b) {
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return 'image/png';
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length >= 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'image/webp';
  return null;
}

/**
 * Validate before any decoding or worker creation (M03.01, M03.02).
 * @param {{size:number, slice:(a:number,b:number)=>Blob}} file
 * @returns {Promise<{ok:true, type:string}|{ok:false, reason:string, message:string}>}
 */
export async function validateFile(file) {
  if (!file || typeof file.size !== 'number') return { ok: false, reason: 'no_file', message: 'Rasm tanlanmadi.' };
  if (file.size === 0) return { ok: false, reason: 'empty', message: 'Fayl bo‘sh.' };
  if (file.size > LIMITS.maxBytes) return { ok: false, reason: 'too_big', message: `Rasm 8 MiB dan katta (${(file.size / 1048576).toFixed(1)} MiB). Kichikroq rasm yoki skrinshot tanlang.` };
  const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const type = sniffType(head);
  if (!type) return { ok: false, reason: 'not_image', message: 'Bu PNG, JPEG yoki WebP rasm emas (fayl nomi emas, ichki belgilari tekshirildi).' };
  return { ok: true, type };
}

/**
 * Decode with EXIF orientation applied before any crop (M03.03).
 * @param {Blob} file
 */
export async function decodeImage(file) {
  let bmp;
  try {
    bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    return { ok: false, reason: 'decode_failed', message: 'Rasmni ochib bo‘lmadi (buzilgan bo‘lishi mumkin). Boshqa rasm tanlang yoki matnni yozing.' };
  }
  if (bmp.width * bmp.height > LIMITS.maxPixels) {
    bmp.close();
    return { ok: false, reason: 'too_many_pixels', message: 'Rasm 16 megapikseldan katta. Kerakli qismini skrinshot qiling.' };
  }
  return { ok: true, bitmap: bmp };
}

/**
 * Tokens that must be confirmed by a human (M03.05): numbers, %, @names, URLs, IDs.
 * @param {string} text
 * @param {{text:string, confidence:number}[]} [words] low-confidence words are flagged too
 */
export function flagTokens(text, words = []) {
  const out = new Map();
  for (const m of text.matchAll(/(?:https?:\/\/|t\.me\/)\S+|@[\p{L}\p{N}_]{2,}|[\p{L}\p{N}_.:/%,+-]*\d[\p{L}\p{N}_.:/%,+-]*/gu)) {
    const t = m[0].replace(/[.,;:]+$/u, '');
    if (t) out.set(t, { token: t, why: /%/.test(t) ? 'foiz' : /^@/.test(t) ? 'nom' : /t\.me|https?:/.test(t) ? 'havola' : 'son' });
  }
  for (const w of words) if (w.confidence < 60 && w.text.trim().length > 1 && !out.has(w.text)) out.set(w.text, { token: w.text, why: 'noaniq' });
  return [...out.values()];
}

/**
 * One OCR job manager. Only the latest request may update the UI (M02.08 / T11):
 * a late answer from an older worker is dropped.
 */
export class OcrRunner {
  /** @param {{assetBase:string, Tesseract?:any}} o */
  constructor(o) {
    this.base = o.assetBase.replace(/\/$/, '');
    this.T = o.Tesseract || /** @type {any} */ (globalThis).Tesseract;
    this.seq = 0;
    /** @type {any} */ this.worker = null;
    this.active = 0;
  }

  get available() { return !!this.T; }

  /**
   * @param {HTMLCanvasElement} canvas selected region only
   * @param {{onProgress?:(p:number, s:string)=>void, langs?:string}} [opt]
   * @returns {Promise<{id:number, stale:boolean, text?:string, words?:{text:string,confidence:number}[], confidence?:number, error?:string}>}
   */
  async recognize(canvas, opt = {}) {
    const id = ++this.seq;
    await this.cancel(); // only one job at a time
    if (!this.T) return { id, stale: false, error: 'ocr_unavailable' };
    this.active++;
    let timer;
    let finished = false;
    try {
      const job = (async () => {
        const worker = await this.T.createWorker(opt.langs || 'uzb+uzb_cyrl', 1, {
          workerPath: `${this.base}/tesseract/worker.min.js`,
          corePath: `${this.base}/tesseract-core`,
          langPath: `${this.base}/lang`,
          workerBlobURL: false,
          gzip: true,
          cacheMethod: 'none',
          errorHandler: () => {}, // The worker's job promise carries the error to the panel.
          logger: (/** @type {any} */ m) => { if (!finished && id === this.seq && typeof m.progress === 'number') opt.onProgress?.(m.progress, String(m.status || '')); },
        });
        if (finished || id !== this.seq) { await worker.terminate(); return null; }
        this.worker = worker;
        return worker.recognize(canvas, {}, { text: true, blocks: true });
      })();
      const timeout = new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('ocr_timeout')), LIMITS.timeoutMs); });
      const res = /** @type {any} */ (await Promise.race([job, timeout]));
      if (id !== this.seq) return { id, stale: true };
      const words = [];
      for (const b of res?.data?.blocks || []) for (const p of b.paragraphs || []) for (const l of p.lines || []) for (const w of l.words || []) words.push({ text: w.text, confidence: w.confidence });
      return { id, stale: false, text: String(res?.data?.text || ''), words, confidence: Number(res?.data?.confidence || 0) };
    } catch (e) {
      if (id !== this.seq) return { id, stale: true };
      return { id, stale: false, error: /** @type {any} */ (e)?.message === 'ocr_timeout' ? 'ocr_timeout' : 'ocr_failed' };
    } finally {
      finished = true;
      clearTimeout(timer);
      this.active--;
      if (id === this.seq) await this.cancel();
    }
  }

  /** Terminate the worker and invalidate in-flight work (M03.08). */
  async cancel() {
    const w = this.worker;
    this.worker = null;
    if (w) { try { await w.terminate(); } catch { /* already gone */ } }
  }

  /** Invalidate everything (panel closed / cleared). */
  async dispose() { this.seq++; await this.cancel(); }
}
