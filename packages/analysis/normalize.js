// @ts-check
/**
 * Normalisation with an index map back to the ORIGINAL JavaScript string (UTF-16).
 * Every normalised character i came from original range [starts[i], ends[i]).
 * Rules: lower case, Cyrillic → Latin (explicit table, unit-tested), apostrophe
 * variants dropped, typographic quotes unified, emoji/symbols → space.
 */

/** Explicit Uzbek Cyrillic → Latin table (lower case). Digraphs allowed. */
export const CYR_TO_LAT = Object.freeze({
  'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'д': 'd', 'е': 'e', 'ё': 'yo', 'ж': 'j',
  'з': 'z', 'и': 'i', 'й': 'y', 'к': 'k', 'л': 'l', 'м': 'm', 'н': 'n', 'о': 'o',
  'п': 'p', 'р': 'r', 'с': 's', 'т': 't', 'у': 'u', 'ф': 'f', 'х': 'x', 'ц': 's',
  'ч': 'ch', 'ш': 'sh', 'щ': 'sh', 'ъ': '', 'ы': 'i', 'ь': '', 'э': 'e', 'ю': 'yu',
  'я': 'ya', 'ў': 'o', 'қ': 'q', 'ғ': 'g', 'ҳ': 'h', 'і': 'i', 'ї': 'i', 'є': 'e',
});

/** Apostrophe-like characters used in Uzbek Latin (o‘, g‘, tutuq belgisi). */
const APOSTROPHES = new Set(["'", '‘', '’', 'ʻ', 'ʼ', '`', '´', 'ˈ', '′']);
/** Quotation marks normalised to a plain double quote (used for reported speech). */
const QUOTES = new Set(['"', '“', '”', '„', '«', '»', '‟', '″']);

/**
 * @param {string} original
 * @returns {{ text: string, starts: number[], ends: number[] }}
 */
export function normalizeWithMap(original) {
  let text = '';
  /** @type {number[]} */ const starts = [];
  /** @type {number[]} */ const ends = [];
  let i = 0;
  while (i < original.length) {
    const cp = /** @type {number} */ (original.codePointAt(i));
    const ch = String.fromCodePoint(cp);
    const len = ch.length; // 1 or 2 UTF-16 units
    let out;
    if (APOSTROPHES.has(ch)) out = '';
    else if (QUOTES.has(ch)) out = '"';
    else if (cp >= 0x300 && cp <= 0x36f) out = ''; // combining marks
    else if (ch === ' ' || ch === '\t' || ch === '\r') out = ' ';
    else if (ch === '\n') out = '\n';
    else {
      const lower = ch.toLowerCase();
      out = '';
      for (const c of lower) {
        const mapped = Object.prototype.hasOwnProperty.call(CYR_TO_LAT, c) ? CYR_TO_LAT[/** @type {keyof typeof CYR_TO_LAT} */ (c)] : c;
        if (/^[\p{L}\p{N}%"@.,!?;:/\-+#_=&~\n ]*$/u.test(mapped)) out += mapped;
        else out += ' ';
      }
    }
    for (let k = 0; k < out.length; k++) {
      text += out[k];
      starts.push(i);
      ends.push(i + len);
    }
    i += len;
  }
  return { text, starts, ends };
}

/**
 * Map a normalised span [ns, ne) back to original UTF-16 offsets.
 * @param {{starts:number[], ends:number[]}} map
 * @param {number} ns
 * @param {number} ne exclusive
 */
export function toOriginal(map, ns, ne) {
  const start = map.starts[ns];
  const end = map.ends[ne - 1];
  return { start, end };
}

/** Convenience for tests / evaluation (text only). */
export function normalize(s) {
  return normalizeWithMap(s).text;
}
