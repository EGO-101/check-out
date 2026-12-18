// @ts-check
/**
 * Single server-side masking policy for payment card numbers (PAN).
 * Every text that the server accepts from a client and stores, returns, exports or logs
 * goes through maskPan(). A card is shown at most as "first4 •••• •••• last4".
 * Phone numbers (+998 …, 9–12 digits) and 20-digit bank accounts are not touched by the
 * 13–19 digit rule; a run longer than 19 digits is masked as a whole (never kept raw).
 */

/** 13+ digits, optionally separated by single spaces, dashes, dots or slashes (8600.1234.5678.9012). */
const DIGIT_RUN = /(?<![\d])\d(?:[ \-./]?\d){12,}(?![\d])/g;

/** @param {string} digits */
const maskDigits = (digits) => `${digits.slice(0, 4)} •••• •••• ${digits.slice(-4)}`;

/**
 * Mask every 13–19 digit run; longer runs (20+, e.g. account numbers) are kept only as last4.
 * @param {unknown} s
 */
export function maskPan(s) {
  return String(s ?? '').replace(DIGIT_RUN, (m) => {
    const d = m.replace(/\D/g, '');
    if (d.length <= 19) return maskDigits(d);
    return `•••• ${d.slice(-4)}`;
  });
}

/** True if the text still contains a 13–19 digit run (spaces/dashes ignored). @param {unknown} s */
export function containsFullPan(s) {
  const str = String(s ?? '');
  for (const m of str.matchAll(DIGIT_RUN)) {
    const n = m[0].replace(/\D/g, '').length;
    if (n >= 13 && n <= 19) return true;
  }
  return false;
}

/**
 * Card display shown next to a report. Only the canonical masked shape is accepted;
 * a full number is re-masked on the server; anything else becomes ''.
 * @param {unknown} v
 */
export function safeCardDisplay(v) {
  const s = String(v ?? '').trim();
  if (/^\d{4} •••• •••• \d{4}$/.test(s)) return s;
  const digits = s.replace(/[\s./-]/g, '');
  if (/^\d{13,19}$/.test(digits)) return maskDigits(digits);
  return '';
}
