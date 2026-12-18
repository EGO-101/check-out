// @ts-check
/**
 * TOTP MFA (RFC 6238: HMAC-SHA1, 30 s step, 6 digits, ±1 step window) for staff and any user who enables it.
 * - The shared secret is stored encrypted (AES-256-GCM). Key: CHECKOUT_MFA_KEY (64 hex chars) or a
 *   0600 key file in the data directory, created once. The key never enters the database.
 * - A code can be used once: the last accepted time step is stored (replay protection).
 */
import { createHmac, randomBytes, createCipheriv, createDecipheriv, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/** @param {Buffer} buf */
export function base32(buf) {
  let bits = 0; let value = 0; let out = '';
  for (const b of buf) { value = (value << 8) | b; bits += 8; while (bits >= 5) { out += B32[(value >>> (bits - 5)) & 31]; bits -= 5; } }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}
/** @param {string} s */
export function unbase32(s) {
  const clean = s.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0; let value = 0; const out = [];
  for (const c of clean) { value = (value << 5) | B32.indexOf(c); bits += 5; if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; } }
  return Buffer.from(out);
}

/** @param {string} secretB32 @param {number} step */
export function totpAt(secretB32, step) {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(step));
  const h = createHmac('sha1', unbase32(secretB32)).update(msg).digest();
  const off = h[h.length - 1] & 15;
  const n = ((h[off] & 0x7f) << 24) | (h[off + 1] << 16) | (h[off + 2] << 8) | h[off + 3];
  return String(n % 1_000_000).padStart(6, '0');
}

/**
 * @param {string} secretB32 @param {string} code @param {number} nowMs @param {number} lastStep
 * @returns {number} accepted step, or 0
 */
export function verifyTotp(secretB32, code, nowMs, lastStep = 0) {
  const c = String(code ?? '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(c)) return 0;
  const cur = Math.floor(nowMs / 30_000);
  for (const step of [cur - 1, cur, cur + 1]) {
    if (step <= lastStep) continue;
    const want = Buffer.from(totpAt(secretB32, step));
    if (timingSafeEqual(want, Buffer.from(c))) return step;
  }
  return 0;
}

export class SecretBox {
  /** @param {string} dataDir */
  constructor(dataDir) {
    const env = process.env.CHECKOUT_MFA_KEY;
    if (env && /^[0-9a-f]{64}$/i.test(env)) { this.key = Buffer.from(env, 'hex'); return; }
    const file = path.join(dataDir, 'mfa.key');
    if (!fs.existsSync(file)) fs.writeFileSync(file, randomBytes(32).toString('hex'), { mode: 0o600 });
    this.key = Buffer.from(fs.readFileSync(file, 'utf8').trim(), 'hex');
  }
  /** @param {string} plain */
  seal(plain) {
    const iv = randomBytes(12);
    const c = createCipheriv('aes-256-gcm', this.key, iv);
    const enc = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
    return `v1.${iv.toString('base64url')}.${c.getAuthTag().toString('base64url')}.${enc.toString('base64url')}`;
  }
  /** @param {string} sealed */
  open(sealed) {
    const [v, iv, tag, enc] = String(sealed).split('.');
    if (v !== 'v1') throw new Error('mfa secret format');
    const d = createDecipheriv('aes-256-gcm', this.key, Buffer.from(iv, 'base64url'));
    d.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([d.update(Buffer.from(enc, 'base64url')), d.final()]).toString('utf8');
  }
}

export const newSecret = () => base32(randomBytes(20));
/** @param {string} login @param {string} secret */
export const otpauthUri = (login, secret) => `otpauth://totp/CHECK-OUT:${encodeURIComponent(login)}?secret=${secret}&issuer=CHECK-OUT&algorithm=SHA1&digits=6&period=30`;
