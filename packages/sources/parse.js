// @ts-check
/**
 * Candidate extraction (URLs, t.me links, @handles) from the ORIGINAL text.
 * Pure: never opens a URL, never follows redirects, never sends anything.
 * Query string and fragment are always dropped from what is kept/compared.
 */

const TLDS = 'uz|com|net|org|ru|io|me|example|app|dev|shop|store|info|biz|co|online|site|xyz|tj|kz|kg|tm|su|pro|top|live|link|click|test|invalid|localhost';
const TRAIL = /[.,;:!?)\]}'’”»…]+$/u;

/** @typedef {{kind:'web'|'telegram_public'|'telegram_invite'|'telegram_unknown'|'handle'|'rejected', start:number, end:number, raw:string, host?:string, name?:string, display:string, reason?:string, hadQuery?:boolean, idn?:boolean}} Candidate */

/**
 * @param {string} original
 * @returns {Candidate[]}
 */
export function findCandidates(original) {
  if (typeof original !== 'string' || original.length === 0) return [];
  /** @type {{start:number,end:number,raw:string,type:'url'|'handle'}[]} */
  const spans = [];
  const patterns = [
    /\b[a-z][a-z0-9+.-]{1,15}:\/\/[^\s<>"“”«»]+/giu,
    /(?<![\p{L}\p{N}_.@/])(?:www\.)?(?:t|telegram)\.me\/[^\s<>"“”«»]+/giu,
    /(?<![\p{L}\p{N}_.@/:])www\.[^\s<>"“”«»]+/giu,
    new RegExp(`(?<![\\p{L}\\p{N}_.@/:-])(?:[a-z0-9-]+\\.)+(?:${TLDS}|xn--[a-z0-9-]+)(?::\\d{1,5})?(?:/[^\\s<>"“”«»]*)?(?![\\p{L}\\p{N}_-])`, 'giu'),
  ];
  for (const re of patterns) {
    for (const m of original.matchAll(re)) {
      let raw = m[0];
      const t = raw.match(TRAIL);
      if (t) raw = raw.slice(0, raw.length - t[0].length);
      const start = /** @type {number} */ (m.index);
      const end = start + raw.length;
      if (raw.length < 4) continue;
      if (spans.some((s) => start < s.end && end > s.start)) continue; // first (more specific) wins
      spans.push({ start, end, raw, type: 'url' });
    }
  }
  for (const m of original.matchAll(/(?<![\p{L}\p{N}_@.])@([A-Za-z][A-Za-z0-9_]{3,31})(?![A-Za-z0-9_])/gu)) {
    const start = /** @type {number} */ (m.index);
    const end = start + m[0].length;
    if (spans.some((s) => start < s.end && end > s.start)) continue;
    spans.push({ start, end, raw: m[0], type: 'handle' });
  }
  spans.sort((a, b) => a.start - b.start);
  return spans.map((s) => (s.type === 'handle'
    ? { kind: 'handle', start: s.start, end: s.end, raw: s.raw, name: s.raw.slice(1).toLowerCase(), display: s.raw }
    : redactInvite({ ...classifyUrl(s.raw), start: s.start, end: s.end, raw: s.raw })));
}

/**
 * Classify one URL-like string with the standard WHATWG parser.
 * @param {string} raw
 * @returns {Omit<Candidate,'start'|'end'|'raw'>}
 */
/** Private invite tokens never leave the parser (T13): keep only the masked display. */
function redactInvite(c) { return c.kind === 'telegram_invite' ? { ...c, raw: c.display } : c; }

export function classifyUrl(raw) {
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`;
  let url;
  try {
    url = new URL(withScheme);
  } catch {
    return { kind: 'rejected', display: 'Noto‘g‘ri manzil', reason: 'parse_error' };
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return { kind: 'rejected', display: `${url.protocol} manzili`, reason: 'scheme' };
  }
  if (url.username || url.password) {
    return { kind: 'rejected', display: 'Login yoki parol bor manzil', reason: 'credentials' };
  }
  let host = url.hostname.toLowerCase();
  if (host.endsWith('.')) host = host.slice(0, -1);
  const idn = host.split('.').some((l) => l.startsWith('xn--'));
  const hadQuery = url.search.length > 1 || url.hash.length > 1;
  if (host === 't.me' || host === 'telegram.me' || host === 'www.t.me') {
    const seg = url.pathname.split('/').filter(Boolean);
    const first = seg[0] || '';
    if (first.startsWith('+') || first.toLowerCase() === 'joinchat') {
      return { kind: 'telegram_invite', host: 't.me', display: 't.me/+•••• (shaxsiy taklif)', reason: 'private_invite', hadQuery };
    }
    if (/^[A-Za-z][A-Za-z0-9_]{3,31}$/.test(first)) {
      const name = first.toLowerCase();
      return { kind: 'telegram_public', host: 't.me', name, display: `t.me/${name}`, hadQuery };
    }
    return { kind: 'telegram_unknown', host: 't.me', display: 't.me (noma’lum yo‘l)', reason: 'unknown_path', hadQuery };
  }
  const path = url.pathname && url.pathname !== '/' ? url.pathname : '';
  return { kind: 'web', host, display: `${host}${path}`, hadQuery, idn };
}
