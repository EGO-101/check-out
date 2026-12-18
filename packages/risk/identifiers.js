// @ts-check
/**
 * Card, phone and Telegram username checks. Pure parsing; reputation is looked up by the caller.
 * A full card number never leaves prepareCard(): the rest of the system sees
 * only its SHA-256, the last four digits, the network and the Luhn flag.
 */
import { sig } from './core.js';
import { luhnValid, cardNetwork } from '../analysis/cards.js';
import { OFFICIAL, skeleton, SHORT_BRANDS, shortBrandIn } from './link.js';

export const CARD_HASH_PREFIX = 'checkout-card-v1:';
const NETWORKS = ['uzcard', 'humo', 'visa', 'mastercard', 'unionpay', 'mir', 'unknown'];

/** @param {string} s */
async function sha256hex(s) {
  const c = /** @type {Crypto} */ (globalThis.crypto);
  const d = await c.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * @typedef {{hash:string, last4:string, first4:string, network:string, luhn:boolean, length:number}} PreparedCard
 * @param {string} raw
 * @returns {Promise<{ok:true, card:PreparedCard} | {ok:false, reason:'empty'|'chars'|'length'}>}
 */
export async function prepareCard(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return { ok: false, reason: 'empty' };
  if (/[^\d\s./-]/.test(s)) return { ok: false, reason: 'chars' };
  const digits = s.replace(/\D/g, '');
  if (digits.length < 13 || digits.length > 19) return { ok: false, reason: 'length' };
  return {
    ok: true,
    card: { hash: await sha256hex(CARD_HASH_PREFIX + digits), last4: digits.slice(-4), first4: digits.slice(0, 4), network: cardNetwork(digits), luhn: luhnValid(digits), length: digits.length },
  };
}

/** @param {any} c @returns {c is PreparedCard} */
export function validPreparedCard(c) {
  return !!c && /^[0-9a-f]{64}$/.test(String(c.hash)) && /^\d{4}$/.test(String(c.last4)) && /^\d{4}$/.test(String(c.first4))
    && NETWORKS.includes(String(c.network)) && typeof c.luhn === 'boolean' && Number.isInteger(c.length) && c.length >= 13 && c.length <= 19;
}

/** @param {PreparedCard} c */
export function maskedCard(c) { return `${c.first4} •••• •••• ${c.last4}`; }

/** @param {PreparedCard} c */
export function cardSignals(c) {
  const out = [sig('card_network', 'format', { network: c.network })];
  if (!c.luhn) out.push(sig('card_luhn_bad', 'format'));
  return out;
}

// ---- phone
const UZ_MOBILE = ['20', '33', '50', '55', '77', '88', '90', '91', '93', '94', '95', '97', '98', '99'];
const UZ_LANDLINE = /^(6[1-9]|7[0-9])$/;
const COUNTRY = { '7': 'RU/KZ', '1': 'US/CA', '44': 'GB', '90': 'TR', '992': 'TJ', '996': 'KG', '993': 'TM', '380': 'UA', '86': 'CN', '971': 'AE', '48': 'PL', '49': 'DE', '82': 'KR', '375': 'BY', '994': 'AZ', '995': 'GE', '374': 'AM', '91': 'IN', '92': 'PK', '93': 'AF', '62': 'ID', '63': 'PH', '234': 'NG' };

/**
 * @param {string} raw
 * @returns {{ok:boolean, e164?:string, display?:string, country?:string, signals:import('./core.js').Signal[]}}
 */
export function analysePhone(raw) {
  let s = String(raw ?? '').trim().replace(/[\s()\-.]/g, '');
  if (s.startsWith('00')) s = '+' + s.slice(2);
  if (!/^\+?\d{7,15}$/.test(s)) return { ok: false, signals: [sig('phone_invalid', 'format')] };
  let d = s.replace('+', '');
  if (!s.startsWith('+')) {
    if (d.length === 9) d = '998' + d;
    else if (d.length === 12 && d.startsWith('998')) { /* already international */ }
    else return { ok: false, signals: [sig('phone_invalid', 'format')] };
  }
  const e164 = '+' + d;
  if (d.startsWith('998')) {
    if (d.length !== 12) return { ok: false, signals: [sig('phone_invalid', 'format')] };
    const code = d.slice(3, 5);
    const display = `+998 ${code} ${d.slice(5, 8)} ${d.slice(8, 10)} ${d.slice(10)}`;
    if (UZ_MOBILE.includes(code) || UZ_LANDLINE.test(code)) return { ok: true, e164, display, country: 'UZ', signals: [sig('phone_uz', 'format', { code })] };
    return { ok: true, e164, display, country: 'UZ', signals: [sig('phone_uz_unknown_code', 'format', { code })] };
  }
  const cc = ['3', '2', '1'].map((n) => d.slice(0, Number(n))).find((p) => p in COUNTRY);
  const country = cc ? COUNTRY[/** @type {'7'} */ (cc)] : '?';
  return { ok: true, e164, display: e164, country, signals: [sig('phone_foreign', 'rules', { country })] };
}

// ---- Telegram username
const SUPPORT = /(support|admin|official|offical|yordam|help|service|servis|xizmat|operator|moderator|manager|menejer|bank|pay|bonus|aksiya|verify|security|xavfsizlik)/;
const BRANDS = Object.keys(OFFICIAL).filter((b) => b.length >= 4 && !SHORT_BRANDS.includes(b));

/** @param {string} raw */
export function analyseUsername(raw) {
  let s = String(raw ?? '').trim();
  const m = s.match(/^(?:https?:\/\/)?(?:t|telegram)\.me\/([^/?#]+)/i);
  if (m) s = m[1];
  s = s.replace(/^@/, '');
  if (!/^[A-Za-z][A-Za-z0-9_]{4,31}$/.test(s)) return { ok: false, name: '', signals: [sig('user_invalid', 'format')] };
  const name = s.toLowerCase();
  const sk = skeleton(name);
  const out = [];
  // v1.1: short bank names (tbc, sqb, nbu, …) count only as a whole token: @tbc_support_uz
  const brand = BRANDS.find((b) => sk.includes(b)) || shortBrandIn(name);
  if (brand && SUPPORT.test(name)) out.push(sig('user_impersonation', 'rules', { brand: OFFICIAL[/** @type {'payme'} */ (brand)][0] }));
  else if (brand) out.push(sig('user_support_word', 'rules', { brand: OFFICIAL[/** @type {'payme'} */ (brand)][0] }));
  else if (SUPPORT.test(name)) out.push(sig('user_support_word', 'rules', { brand: '' }));
  if (/\d{4,}$/.test(name)) out.push(sig('user_new_pattern', 'rules'));
  return { ok: true, name, signals: out };
}
