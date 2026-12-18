// @ts-check
import uz from './uz.js';
import ru from './ru.js';
import en from './en.js';

export const LANGS = /** @type {const} */ (['uz', 'ru', 'en']);
const DICT = { uz, ru, en };
const LOCALE = { uz: 'uz-Latn-UZ', ru: 'ru-RU', en: 'en-GB' };
let lang = /** @type {'uz'|'ru'|'en'} */ ('uz');

/** @param {string} l */
export function setLang(l) {
  lang = /** @type {any} */ (LANGS.includes(/** @type {any} */ (l)) ? l : 'uz');
  document.documentElement.lang = lang === 'uz' ? 'uz-Latn' : lang;
}
export const getLang = () => lang;

/**
 * Translate a key; {name} placeholders are filled from params. Missing keys fall back to Uzbek,
 * then to the key itself (so a missing string is visible in QA, never blank).
 * @param {string} key @param {Record<string, string|number>} [params]
 */
export function t(key, params) {
  const s = /** @type {any} */ (DICT[lang])[key] ?? /** @type {any} */ (uz)[key] ?? key;
  return params ? String(s).replace(/\{(\w+)\}/g, (_, k) => (k in params ? String(params[k]) : `{${k}}`)) : String(s);
}
/** @param {string} key */
export const has = (key) => key in DICT[lang] || key in uz;

/** Translate a signal's params that are themselves keys (labels, networks). @param {Record<string, any>} [p] */
export function sigParams(p = {}) {
  const out = { ...p };
  if (typeof out.label === 'string' && has(out.label)) out.label = t(out.label);
  if (typeof out.network === 'string') out.network = t(`network.${out.network}`);
  return out;
}

/** Time in Asia/Tashkent: "Today, 14:05" / "Yesterday, …" / "12 Dec, 14:05". @param {string|number} at */
export function when(at) {
  const d = new Date(at);
  const time = new Intl.DateTimeFormat(LOCALE[lang], { timeZone: 'Asia/Tashkent', hour: '2-digit', minute: '2-digit' }).format(d);
  const key = (/** @type {number} */ x) => new Date(x + 5 * 3600_000).toISOString().slice(0, 10);
  const now = Date.now();
  if (key(d.getTime()) === key(now)) return t('time.today', { t: time });
  if (key(d.getTime()) === key(now - 86400_000)) return t('time.yesterday', { t: time });
  return new Intl.DateTimeFormat(LOCALE[lang], { timeZone: 'Asia/Tashkent', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(d);
}
/** @param {number} n */
export const num = (n) => new Intl.NumberFormat(LOCALE[lang]).format(n);
