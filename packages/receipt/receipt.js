// @ts-check
/**
 * Fake receipt checker (local only). Reads the OCR text of a Payme / Click / Uzum / bank receipt
 * screenshot, pulls out amount, date, transaction ID and card last four, and compares them with
 * what the user expected. Pure function, no I/O.
 *
 * P06 rule: a screenshot can never prove a payment. The best possible outcome is
 * "no signs of editing found — still confirm in your bank app". There is no SAFE / GENUINE result.
 * Missing EXIF is normal (Telegram strips it) and is never reported as a problem.
 */

/** @typedef {'contradiction'|'warning'|'info'} Sev */
/** @typedef {{id:string, sev:Sev, params?:Record<string, string|number>}} Finding */
/** @typedef {{amountMinor:number|null, amounts:number[], date:string|null, time:string|null, txnId:string|null, last4:string|null, provider:string|null, status:string|null}} Parsed */

/** @type {[string, RegExp][]} */
const PROVIDERS = [['payme', /payme/i], ['click', /\bclick\b/i], ['uzum', /uzum/i], ['paynet', /paynet/i], ['humo', /humo/i], ['uzcard', /uzcard/i], ['apelsin', /apelsin/i]];
const AMOUNT_WORD = /(?:summa|сумма|miqdor|to['‘’`ʻ]?lov\s+summasi|amount|итого|jami|o['‘’`ʻ]?tkazma)/i;
const CURRENCY = /(?:so['‘’`ʻ]?m|сум|sum|uzs)/i;
const SUCCESS = /(?:muvaffaqiyatli|o['‘’`ʻ]?tkazildi|bajarildi|успешно|выполнен|success(?:ful)?|completed|to['‘’`ʻ]?landi)/i;
const PENDING = /(?:jarayonda|kutilmoqda|в\s+обработке|ожида|pending|processing)/i;

/** "1 250 000,00 so‘m" / "1,250,000.00" / "1 250 000" → minor units (tiyin) @param {string} raw */
export function toMinor(raw) {
  let s = String(raw).replace(/[\s  ']/g, '');
  const m = s.match(/^(\d{1,3}(?:[.,]\d{3})*|\d+)(?:[.,](\d{1,2}))?$/);
  if (!m) return null;
  const whole = Number(m[1].replace(/[.,]/g, ''));
  const frac = m[2] ? Number(m[2].padEnd(2, '0')) : 0;
  return Number.isSafeInteger(whole) ? whole * 100 + frac : null;
}

/** @param {string} text @returns {Parsed} */
export function parseReceipt(text) {
  const s = String(text ?? '');
  const amounts = [];
  // numbers followed by a currency word, or on a line that names the amount
  for (const line of s.split(/\r?\n/)) {
    const withCur = [...line.matchAll(/(\d[\d\s .,']{0,16}\d|\d)\s*(?:so['‘’`ʻ]?m|сум|sum|uzs)\b/giu)];
    for (const m of withCur) { const v = toMinor(m[1]); if (v && v >= 100) amounts.push(v); }
    if (!withCur.length && AMOUNT_WORD.test(line)) {
      const m = line.match(/(\d[\d\s .,']{2,16}\d)/); const v = m ? toMinor(m[1]) : null;
      if (v && v >= 100) amounts.push(v);
    }
  }
  const uniq = [...new Set(amounts)];
  const d = s.match(/\b(\d{2})[./-](\d{2})[./-](\d{4})\b/) || s.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  let date = null;
  if (d) date = d[1].length === 4 ? `${d[1]}-${d[2]}-${d[3]}` : `${d[3]}-${d[2]}-${d[1]}`;
  const time = s.match(/\b([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?\b/)?.[0] ?? null;
  const txn = s.match(/(?:tranzaksiya|транзакци\p{L}*|chek|чек|id|№|номер|transaction|операци\p{L}*)\s*(?:id|№|raqami|номер)?\s*[:#№]?\s*([A-Za-z0-9-]{6,32})/iu);
  const last4 = s.match(/(?:\*{2,}|•{2,}|x{2,}|\.{3,})\s?(\d{4})\b/i)?.[1] ?? s.match(/\b\d{4}\s?(?:\*{4}|•{4}|x{4})\s?(?:\*{4}|•{4}|x{4})\s?(\d{4})\b/i)?.[1] ?? null;
  const provider = PROVIDERS.find(([, rx]) => rx.test(s))?.[0] ?? null;
  const status = SUCCESS.test(s) ? 'success' : PENDING.test(s) ? 'pending' : null;
  return { amountMinor: uniq.length === 1 ? uniq[0] : uniq.length ? Math.max(...uniq) : null, amounts: uniq, date, time, txnId: txn ? txn[1] : null, last4, provider, status };
}

/**
 * @param {Parsed} p
 * @param {{amountSom?:number, last4?:string, date?:string, today?:string}} expected
 * @param {{exif?:boolean|null, width?:number, height?:number}} [image]
 * @returns {{verdict:'contradiction'|'incomplete'|'no_edit_signs', findings:Finding[]}}
 */
export function compareReceipt(p, expected = {}, image = {}) {
  /** @type {Finding[]} */ const f = [];
  if (expected.amountSom && p.amountMinor !== null && p.amountMinor !== Math.round(expected.amountSom * 100)) {
    f.push({ id: 'amount_mismatch', sev: 'contradiction', params: { seen: Math.round(p.amountMinor / 100), expected: expected.amountSom } });
  }
  if (p.amounts.length > 1) f.push({ id: 'several_amounts', sev: 'warning', params: { n: p.amounts.length } });
  if (expected.last4 && p.last4 && expected.last4 !== p.last4) f.push({ id: 'card_mismatch', sev: 'contradiction', params: { seen: p.last4, expected: expected.last4 } });
  if (p.date && expected.today && p.date > expected.today) f.push({ id: 'future_date', sev: 'contradiction', params: { date: p.date } });
  if (p.date && expected.date && p.date !== expected.date) f.push({ id: 'date_differs', sev: 'warning', params: { seen: p.date, expected: expected.date } });
  if (p.status === 'pending') f.push({ id: 'status_pending', sev: 'warning' });
  for (const [k, id] of /** @type {const} */ ([['amountMinor', 'no_amount'], ['date', 'no_date'], ['txnId', 'no_txn'], ['status', 'no_status']])) if (p[k] === null) f.push({ id, sev: 'info' });
  if (image.exif === false) f.push({ id: 'exif_missing_normal', sev: 'info' }); // Telegram strips EXIF — not an error
  f.push({ id: 'confirm_in_bank', sev: 'info' }); // always: a screenshot is not proof
  const verdict = f.some((x) => x.sev === 'contradiction') ? 'contradiction' : f.some((x) => x.sev === 'info' && /^no_/.test(x.id)) || f.some((x) => x.sev === 'warning') ? 'incomplete' : 'no_edit_signs';
  return { verdict, findings: f };
}
