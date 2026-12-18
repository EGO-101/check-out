// @ts-check
/**
 * Payment card numbers in free text. Pure, local, no I/O.
 * Finds 16-digit groups (8600 1234 5678 9012, 8600-1234-…) and solid 13–19 digit runs,
 * checks the Luhn digit and names the network from the prefix.
 * A full number never leaves this module except as the caller's own text:
 * results carry only the masked form and the last four digits.
 * Offsets are UTF-16 indices into the original string, end exclusive.
 */

/** @typedef {'uzcard'|'humo'|'visa'|'mastercard'|'unionpay'|'mir'|'unknown'} CardNetwork */
/** @typedef {{start:number, end:number, network:CardNetwork, luhn:boolean, masked:string, last4:string}} CardMatch */

export const NETWORK_LABEL = Object.freeze({
  uzcard: 'Uzcard', humo: 'Humo', visa: 'Visa', mastercard: 'Mastercard', unionpay: 'UnionPay', mir: 'Mir', unknown: 'Noma’lum tizim',
});

const SEP = '[ \\u00A0./-]'; // v1.1: 8600.1234.5678.9012 and 8600/1234/… are cards too
// Grouped 4-4-4-4 with one consistent separator. A fifth 4-digit group (20-digit bank account) is not a card.
const GROUPED = new RegExp(`(?<!\\d${SEP}?)\\d{4}(${SEP})\\d{4}\\1\\d{4}\\1\\d{4}(?!\\d)(?!${SEP}\\d{4}(?!\\d))`, 'gu');
// Solid run: exactly 13–19 digits, not part of a longer number.
const SOLID = /(?<!\d)\d{13,19}(?!\d)/gu;

/** @param {string} digits */
export function luhnValid(digits) {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = digits.charCodeAt(digits.length - 1 - i) - 48;
    if (i % 2 === 1) { d *= 2; if (d > 9) d -= 9; }
    sum += d;
  }
  return digits.length > 0 && sum % 10 === 0;
}

/** @param {string} digits @returns {CardNetwork} */
export function cardNetwork(digits) {
  if (digits.length === 16 && (digits.startsWith('8600') || digits.startsWith('5614'))) return 'uzcard';
  if (digits.length === 16 && digits.startsWith('9860')) return 'humo';
  if (/^220[0-4]/.test(digits)) return 'mir';
  if (/^4/.test(digits)) return 'visa';
  if (/^(?:5[1-5]|2(?:22[1-9]|2[3-9]\d|[3-6]\d\d|7[01]\d|720))/.test(digits)) return 'mastercard';
  if (/^62/.test(digits)) return 'unionpay';
  return 'unknown';
}

/** @param {string} digits */
function maskDigits(digits) {
  return `${digits.slice(0, 4)} •••• •••• ${digits.slice(-4)}`;
}

/**
 * @param {string} text
 * @returns {CardMatch[]}
 */
export function findCards(text) {
  if (typeof text !== 'string' || !text) return [];
  /** @type {CardMatch[]} */
  const out = [];
  for (const re of [GROUPED, SOLID]) {
    re.lastIndex = 0;
    for (const m of text.matchAll(re)) {
      const start = /** @type {number} */ (m.index);
      const end = start + m[0].length;
      if (out.some((c) => start < c.end && end > c.start)) continue;
      const digits = m[0].replace(/\D/g, '');
      const network = cardNetwork(digits);
      const luhn = luhnValid(digits);
      // Uzcard/Humo prefixes count even with a typo; any other long number needs a valid Luhn digit.
      if (!luhn && network !== 'uzcard' && network !== 'humo') continue;
      out.push({ start, end, network, luhn, masked: maskDigits(digits), last4: digits.slice(-4) });
    }
  }
  return out.sort((a, b) => a.start - b.start);
}

/**
 * Length-preserving mask: digits inside each card span, except the first four and
 * the last four, become "•". Offsets of anything else in the text stay valid.
 * @param {string} text
 * @param {CardMatch[]} [cards]
 */
export function maskCards(text, cards = findCards(text)) {
  if (!cards.length) return text;
  const chars = text.split('');
  for (const c of cards) {
    const idx = [];
    for (let i = c.start; i < c.end; i++) if (/\d/.test(chars[i])) idx.push(i);
    for (let k = 4; k < idx.length - 4; k++) chars[idx[k]] = '•';
  }
  return chars.join('');
}
