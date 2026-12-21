// @ts-check
/**
 * Link Check. Parses the address and looks at its parts. The link is never opened,
 * fetched, resolved or followed — not here and not on the server.
 */
import { sig } from './core.js';

/** Official domains for brands people in Uzbekistan pay through or buy on. Exact registrable domain match. */
export const OFFICIAL = Object.freeze({
  payme: ['payme.uz', 'paycom.uz'], click: ['click.uz'], uzum: ['uzum.uz', 'uzumbank.uz', 'uzum.market'], olx: ['olx.uz'],
  uzcard: ['uzcard.uz'], humo: ['humocard.uz'], paynet: ['paynet.uz'], kapitalbank: ['kapitalbank.uz'],
  hamkorbank: ['hamkorbank.uz'], agrobank: ['agrobank.uz'], nbu: ['nbu.uz'], ipakyuli: ['ipakyulibank.uz'],
  tbc: ['tbcbank.uz'], anorbank: ['anorbank.uz'], aloqabank: ['aloqabank.uz'], sqb: ['sqb.uz'],
  telegram: ['telegram.org', 't.me'], cbu: ['cbu.uz'], gov: ['gov.uz'], mygov: ['my.gov.uz'],
  google: ['google.com'], apple: ['apple.com'], wildberries: ['wildberries.uz', 'wildberries.ru'], texnomart: ['texnomart.uz'],
  // v1.1: delivery services and marketplaces people are paid through or receive parcels from
  yandex: ['yandex.uz', 'yandex.ru', 'yandex.com', 'go.yandex'], bts: ['bts.uz'], pochta: ['pochta.uz'], uzpost: ['pochta.uz', 'uzpost.uz'],
  asaxiy: ['asaxiy.uz'], alif: ['alif.uz', 'alifshop.uz', 'alifbank.uz'], zoodpay: ['zoodpay.com', 'zoodpay.uz'],
});
/**
 * Short brands (≤ 4 letters, or common syllables) match only as a whole token of the name
 * ("sqb-bonus", "tbc_support"), never inside another word ("alifbo", "atbcx"), to keep false positives at zero.
 */
export const SHORT_BRANDS = Object.freeze(['gov', 'nbu', 'sqb', 'tbc', 'bts', 'alif', 'cbu']);
const BRANDS = Object.keys(OFFICIAL).filter((b) => b.length >= 3 && !SHORT_BRANDS.includes(b));
const OFFICIAL_DOMAINS = new Set(Object.values(OFFICIAL).flat());

/** Tokens of a domain label or username: split on - _ . and digit runs. @param {string} s */
export function nameTokens(s) {
  return String(s).toLowerCase().split(/[-_.]+|\d+/).filter(Boolean);
}
/** Short brand used as a whole token, or as the label's own prefix/suffix next to a lure word. @param {string} s */
export function shortBrandIn(s) {
  const toks = nameTokens(s);
  return SHORT_BRANDS.find((b) => toks.includes(b)) || null;
}

const SECOND_LEVEL = ['com.uz', 'org.uz', 'net.uz', 'co.uz', 'gov.uz', 'edu.uz', 'co.uk', 'com.ru', 'org.ru', 'com.tr', 'com.kz'];
const SUSPICIOUS_TLD = ['xyz', 'top', 'click', 'live', 'icu', 'buzz', 'cyou', 'rest', 'monster', 'quest', 'sbs', 'cfd', 'mom', 'lol', 'zip', 'mov', 'tk', 'ml', 'ga', 'cf', 'gq', 'work', 'support', 'online', 'site', 'shop', 'store'];
const SHORTENERS = ['bit.ly', 'tinyurl.com', 'cutt.ly', 't.ly', 'is.gd', 'clck.ru', 'goo.su', 'rb.gy', 'shorturl.at', 'ow.ly', 'u.to', 'qps.ru', 'tiny.cc', 'v.gd'];
const BAIT = /(?:login|signin|verify|verif|confirm|secure|account|update|bonus|prize|gift|free|yutuq|sovga|sovg[ao]|aksiya|promo|karta|card|cvv|otp|pay-?ment|tolov|to-?lov|refund|kompensatsiya|vozvrat|выплат|бонус|подарок)/i;

const HOMO = { '0': 'o', '1': 'l', '3': 'e', '4': 'a', '5': 's', '7': 't', '$': 's', 'а': 'a', 'е': 'e', 'о': 'o', 'р': 'p', 'с': 'c', 'у': 'y', 'х': 'x', 'к': 'k', 'м': 'm', 'т': 't', 'і': 'i', 'ӏ': 'l' };
/** @param {string} s */
export function skeleton(s) {
  return [...s.toLowerCase()].map((c) => HOMO[/** @type {'0'} */ (c)] ?? c).join('').replace(/rn/g, 'm').replace(/vv/g, 'w').replace(/[-_.]/g, '');
}
/** @param {string} a @param {string} b */
export function distance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  }
  return d[a.length][b.length];
}

/** @param {string} host @returns {{domain:string, label:string, tld:string, subs:string[]}} */
export function splitHost(host) {
  const parts = host.split('.').filter(Boolean);
  const two = parts.slice(-2).join('.');
  const n = SECOND_LEVEL.includes(two) && parts.length >= 3 ? 3 : 2;
  const domain = parts.slice(-n).join('.');
  return { domain, label: parts[parts.length - n] || '', tld: parts[parts.length - 1] || '', subs: parts.slice(0, -n) };
}

/**
 * @param {string} raw user input
 * @returns {{ok:boolean, signals:import('./core.js').Signal[], subject:string, domain?:string, host?:string, brand?:string, official?:boolean}}
 */
export function analyseLink(raw) {
  const input = String(raw ?? '').trim();
  /** @type {import('./core.js').Signal[]} */
  const signals = [];
  if (!input || input.length > 2048) return { ok: false, signals: [sig('link_invalid', 'format')], subject: '' };
  const scheme = input.match(/^([a-z][a-z0-9+.-]*):/i)?.[1]?.toLowerCase();
  if (scheme && !['http', 'https'].includes(scheme) && !/^[a-z0-9.-]+:\d+/i.test(input)) {
    return { ok: true, signals: [sig('link_bad_scheme', 'rules', { scheme })], subject: `${scheme}:…` };
  }
  let url;
  try { url = new URL(scheme ? input : `https://${input}`); } catch { return { ok: false, signals: [sig('link_invalid', 'format')], subject: input.slice(0, 60) }; }
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  if (!host.includes('.') && !/^\[/.test(host)) return { ok: false, signals: [sig('link_invalid', 'format')], subject: input.slice(0, 60) };
  const privateInvite = ['t.me', 'telegram.me', 'www.t.me'].includes(host) && /^\/(\+|joinchat\/)/i.test(url.pathname);
  const subject = privateInvite ? `${host}/+••••` : `${host}${url.pathname !== '/' ? url.pathname.slice(0, 40) : ''}`;
  if (scheme === 'http') signals.push(sig('link_no_https', 'rules'));
  if (url.username || url.password || /@/.test(input.split(/[/?#]/).slice(0, 3).join('/'))) signals.push(sig('link_credentials', 'rules'));
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.startsWith('[')) {
    signals.push(sig('link_ip_host', 'rules', { host }));
    return { ok: true, signals, subject, host, domain: host };
  }
  if (url.port && !['80', '443'].includes(url.port)) signals.push(sig('link_odd_port', 'rules', { port: url.port }));

  const { domain, label, tld, subs } = splitHost(host);
  const official = OFFICIAL_DOMAINS.has(domain) || OFFICIAL_DOMAINS.has(host);
  if (host.split('.').some((l) => l.startsWith('xn--'))) signals.push(sig('link_punycode', 'rules', { host }));
  if (SHORTENERS.includes(domain)) signals.push(sig('link_shortener', 'rules', { domain }));
  if (SUSPICIOUS_TLD.includes(tld) && !official) signals.push(sig('link_suspicious_tld', 'rules', { tld }));
  if (subs.length >= 3) signals.push(sig('link_many_subdomains', 'rules', { count: subs.length }));
  if (domain === 't.me' && /^\/(\+|joinchat)/i.test(url.pathname)) signals.push(sig('link_tg_invite', 'rules'));
  if (url.search.length > 120) signals.push(sig('link_long_query', 'rules'));
  if (!official && BAIT.test(`${host}${url.pathname}`)) signals.push(sig('link_bait_words', 'rules', { word: (`${host}${url.pathname}`.match(BAIT) || [''])[0] }));

  let brand;
  if (official) {
    brand = Object.keys(OFFICIAL).find((b) => OFFICIAL[/** @type {'payme'} */ (b)].includes(domain) || OFFICIAL[/** @type {'payme'} */ (b)].includes(host));
    signals.push(sig('link_official', 'official_list', { domain }));
  } else {
    const sk = skeleton(label);
    for (const b of BRANDS) {
      const d = distance(sk, b);
      if (sk === b || (b.length >= 5 && d === 1) || (b.length >= 8 && d === 2)) {
        brand = b; signals.push(sig('link_lookalike', 'rules', { brand: OFFICIAL[/** @type {'payme'} */ (b)][0], domain })); break;
      }
      if (sk.length > b.length && sk.includes(b)) { brand = b; signals.push(sig('link_brand_misuse', 'rules', { brand: OFFICIAL[/** @type {'payme'} */ (b)][0], domain })); break;
      }
    }
    if (!brand) {
      // v1.1: tbc / sqb / nbu / gov / bts / alif only as a whole token: "sqb-bonus.xyz", "tbc.top"
      const sb = shortBrandIn(label);
      if (sb) {
        brand = sb;
        signals.push(sig(nameTokens(label).length === 1 ? 'link_lookalike' : 'link_brand_misuse', 'rules', { brand: OFFICIAL[/** @type {'payme'} */ (sb)][0], domain }));
      }
    }
    if (!brand) {
      const subBrand = BRANDS.find((b) => subs.some((s) => skeleton(s) === b || skeleton(s).includes(b)))
        || SHORT_BRANDS.find((b) => subs.some((s) => nameTokens(s).includes(b)));
      if (subBrand) { brand = subBrand; signals.push(sig('link_brand_subdomain', 'rules', { brand: OFFICIAL[/** @type {'payme'} */ (subBrand)][0], domain })); }
    }
  }
  return { ok: true, signals, subject, domain, host, brand, official };
}
