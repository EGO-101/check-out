// Synthetic QR fixture builder (MVP-016 tests). Minimal QR encoder: version 2 (25×25),
// error correction L, byte mode, mask 0 — enough for short synthetic URLs (≤ 32 bytes).
// Usage: node tests/fixtures/make-qr.mjs "http://paymee.uz/login" tests/fixtures/qr-paymee.png
import fs from 'node:fs';
import zlib from 'node:zlib';

/** @param {string} text @returns {boolean[][]} matrix[y][x], true = dark */
export function encodeQr(text) {
  const SIZE = 25, DATA_CW = 34, EC_CW = 10;
  const bytes = [...Buffer.from(text, 'utf8')];
  if (bytes.length > 32) throw new Error('text too long for version 2-L');
  // --- data codewords
  /** @type {number[]} */ const bits = [];
  const put = (/** @type {number} */ v, /** @type {number} */ n) => { for (let i = n - 1; i >= 0; i--) bits.push((v >>> i) & 1); };
  put(0b0100, 4); put(bytes.length, 8); for (const b of bytes) put(b, 8);
  put(0, Math.min(4, DATA_CW * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));
  for (let pad = 0xec; data.length < DATA_CW; pad ^= 0xec ^ 0x11) data.push(pad);
  // --- Reed–Solomon over GF(256), primitive 0x11d
  const mul = (/** @type {number} */ x, /** @type {number} */ y) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((y >>> i) & 1) * x; } return z & 0xff; };
  const div = new Array(EC_CW).fill(0); div[EC_CW - 1] = 1;
  for (let i = 0, root = 1; i < EC_CW; i++) {
    for (let j = 0; j < EC_CW; j++) { div[j] = mul(div[j], root); if (j + 1 < EC_CW) div[j] ^= div[j + 1]; }
    root = mul(root, 2);
  }
  const ec = new Array(EC_CW).fill(0);
  for (const b of data) { const f = b ^ ec.shift(); ec.push(0); div.forEach((c, i) => { ec[i] ^= mul(c, f); }); }
  const all = [...data, ...ec];
  // --- function patterns
  const m = Array.from({ length: SIZE }, () => new Array(SIZE).fill(false));
  const fn = Array.from({ length: SIZE }, () => new Array(SIZE).fill(false));
  const set = (/** @type {number} */ x, /** @type {number} */ y, /** @type {boolean} */ d) => { m[y][x] = d; fn[y][x] = true; };
  for (let i = 0; i < SIZE; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [SIZE - 4, 3], [3, SIZE - 4]]) {
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const x = cx + dx, y = cy + dy, d = Math.max(Math.abs(dx), Math.abs(dy));
      if (x >= 0 && x < SIZE && y >= 0 && y < SIZE) set(x, y, d !== 2 && d !== 4);
    }
  }
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(18 + dx, 18 + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  // format info: EC level L (01), mask 0
  const fmt = (() => { const d = (1 << 3) | 0; let r = d; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537); return ((d << 10) | r) ^ 0x5412; })();
  const bit = (/** @type {number} */ i) => ((fmt >>> i) & 1) === 1;
  for (let i = 0; i <= 5; i++) set(8, i, bit(i));
  set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
  for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
  for (let i = 0; i < 8; i++) set(SIZE - 1 - i, 8, bit(i));
  for (let i = 8; i < 15; i++) set(8, SIZE - 15 + i, bit(i));
  set(8, SIZE - 8, true);
  // --- data placement (zig-zag) with mask 0: (x + y) % 2 === 0
  let i = 0;
  for (let right = SIZE - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < SIZE; vert++) for (let j = 0; j < 2; j++) {
      const x = right - j, up = ((right + 1) & 2) === 0, y = up ? SIZE - 1 - vert : vert;
      if (fn[y][x]) continue;
      let dark = false;
      if (i < all.length * 8) { dark = ((all[i >>> 3] >>> (7 - (i & 7))) & 1) === 1; i++; }
      m[y][x] = dark !== ((x + y) % 2 === 0);
    }
  }
  return m;
}

/** Grayscale PNG with a 4-module quiet zone. @param {boolean[][]} m @param {number} scale */
export function toPng(m, scale = 8) {
  const q = 4, n = (m.length + 2 * q) * scale;
  const raw = Buffer.alloc((n + 1) * n, 255);
  for (let y = 0; y < n; y++) {
    raw[y * (n + 1)] = 0;
    for (let x = 0; x < n; x++) {
      const my = Math.floor(y / scale) - q, mx = Math.floor(x / scale) - q;
      if (my >= 0 && mx >= 0 && my < m.length && mx < m.length && m[my][mx]) raw[y * (n + 1) + 1 + x] = 0;
    }
  }
  const crcT = Array.from({ length: 256 }, (_, k) => { let c = k; for (let j = 0; j < 8; j++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (/** @type {Buffer} */ b) => { let c = 0xffffffff; for (const v of b) c = crcT[(c ^ v) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (/** @type {string} */ type, /** @type {Buffer} */ body) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(body.length);
    const tb = Buffer.concat([Buffer.from(type, 'ascii'), body]);
    const c = Buffer.alloc(4); c.writeUInt32BE(crc(tb));
    return Buffer.concat([len, tb, c]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(n, 0); ihdr.writeUInt32BE(n, 4); ihdr[8] = 8; ihdr[9] = 0;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop() || '')) {
  const [, , text, out] = process.argv;
  if (text && out) { fs.writeFileSync(out, toPng(encodeQr(text))); console.log(`${out}: ${text}`); }
}
