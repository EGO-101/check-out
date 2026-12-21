// @ts-check
/**
 * CHECK-OUT Risk Engine core. Pure, shared by the browser and the server.
 * Every check returns the same shape; levels come only from the signals found.
 *
 *   high    — at least one serious signal
 *   caution — a medium signal, or two weak ones
 *   low     — checks ran and found nothing serious (never a guarantee)
 *   unknown — not enough data to say anything
 *
 * The score is a visual indicator of how many and how strong the signals are.
 * It is NOT a calibrated probability and the UI must say so.
 */

export const ENGINE_VERSION = 'checkout-risk 1.0.0';

/** @typedef {'info'|'low'|'medium'|'high'} Severity */
/** @typedef {'low'|'caution'|'high'|'unknown'} Level */
/** @typedef {'rules'|'format'|'demo'|'community'|'official_list'|'analysis'} Source */
/**
 * @typedef {{id:string, sev:Severity, source:Source, params?:Record<string, string|number>, quote?:string}} Signal
 * @typedef {{kind:string, level:Level, score:number, signals:Signal[], sources:Source[], recommendations:string[],
 *   subject:string, checkedAt:string, engine:string, demo:boolean, insufficient:boolean, extra?:any}} RiskResult
 */

const WEIGHT = { info: 0, low: 8, medium: 22, high: 45 };

/**
 * Rule catalogue: id → default severity and what it belongs to. The admin panel can switch a
 * rule off or change its severity; the defaults below are what ships.
 * @type {Record<string, {sev:Severity, group:string}>}
 */
export const RULES = Object.freeze({
  // link
  link_invalid: { sev: 'info', group: 'link' },
  link_bad_scheme: { sev: 'high', group: 'link' },
  link_no_https: { sev: 'medium', group: 'link' },
  link_ip_host: { sev: 'high', group: 'link' },
  link_credentials: { sev: 'high', group: 'link' },
  link_punycode: { sev: 'medium', group: 'link' },
  link_lookalike: { sev: 'high', group: 'link' },
  link_brand_misuse: { sev: 'high', group: 'link' },
  link_brand_subdomain: { sev: 'high', group: 'link' },
  link_many_subdomains: { sev: 'low', group: 'link' },
  link_suspicious_tld: { sev: 'medium', group: 'link' },
  link_shortener: { sev: 'medium', group: 'link' },
  link_odd_port: { sev: 'medium', group: 'link' },
  link_bait_words: { sev: 'medium', group: 'link' },
  link_long_query: { sev: 'low', group: 'link' },
  link_tg_invite: { sev: 'low', group: 'link' },
  link_official: { sev: 'info', group: 'link' },
  // card
  card_invalid: { sev: 'info', group: 'card' },
  card_luhn_bad: { sev: 'medium', group: 'card' },
  card_network: { sev: 'info', group: 'card' },
  card_no_source: { sev: 'info', group: 'card' },
  // phone
  phone_invalid: { sev: 'info', group: 'phone' },
  phone_foreign: { sev: 'info', group: 'phone' },
  phone_uz: { sev: 'info', group: 'phone' },
  phone_uz_unknown_code: { sev: 'low', group: 'phone' },
  // username
  user_invalid: { sev: 'info', group: 'username' },
  user_impersonation: { sev: 'high', group: 'username' },
  user_support_word: { sev: 'medium', group: 'username' },
  user_new_pattern: { sev: 'low', group: 'username' },
  // message
  msg_urgent_advance: { sev: 'high', group: 'message' },
  msg_pay_before_control: { sev: 'high', group: 'message' },
  msg_needs_clarity: { sev: 'low', group: 'message' },
  msg_secret_code: { sev: 'high', group: 'message' },
  msg_too_cheap: { sev: 'medium', group: 'message' },
  msg_card_in_text: { sev: 'info', group: 'message' },
  msg_many_cards: { sev: 'medium', group: 'message' },
  msg_brand_mismatch: { sev: 'high', group: 'message' },
  msg_bad_link: { sev: 'medium', group: 'message' },
  msg_foreign_phone: { sev: 'info', group: 'message' },
  msg_prepay_card: { sev: 'medium', group: 'message' },
  msg_fake_delivery: { sev: 'medium', group: 'message' },
  msg_tg_premium: { sev: 'medium', group: 'message' },
  msg_vote_scam: { sev: 'medium', group: 'message' },
  msg_upfront_fee: { sev: 'medium', group: 'message' },
  // reputation (shared)
  rep_demo: { sev: 'high', group: 'reputation' },
  rep_community: { sev: 'medium', group: 'reputation' },
  rep_unavailable: { sev: 'info', group: 'reputation' },
  // session intelligence
  intel_card_mismatch: { sev: 'medium', group: 'session' },
  intel_domain_mismatch: { sev: 'medium', group: 'session' },
  intel_phone_mismatch: { sev: 'medium', group: 'session' },
  intel_user_mismatch: { sev: 'medium', group: 'session' },
  intel_consistent: { sev: 'info', group: 'session' },
});

/**
 * @param {Signal[]} signals
 * @param {Record<string, {enabled?:boolean, sev?:Severity}>} [config]
 */
export function applyRules(signals, config = {}) {
  /** @type {Signal[]} */
  const out = [];
  for (const s of signals) {
    const c = config[s.id];
    if (c && c.enabled === false) continue;
    const sev = c?.sev && c.sev in WEIGHT ? c.sev : s.sev;
    if (!out.some((o) => o.id === s.id && JSON.stringify(o.params) === JSON.stringify(s.params))) out.push({ ...s, sev });
  }
  return out;
}

/** @param {string} id @param {Source} source @param {Record<string, string|number>} [params] @param {string} [quote] @returns {Signal} */
export function sig(id, source, params, quote) {
  const r = RULES[id];
  if (!r) throw new Error(`unknown rule ${id}`);
  /** @type {Signal} */ const s = { id, sev: r.sev, source };
  if (params) s.params = params;
  if (quote) s.quote = quote;
  return s;
}

/**
 * @param {Signal[]} signals already passed through applyRules
 * @param {boolean} insufficient true when nothing could be checked against any source
 * @returns {{level:Level, score:number}}
 */
export function levelOf(signals, insufficient) {
  const high = signals.filter((s) => s.sev === 'high').length;
  const medium = signals.filter((s) => s.sev === 'medium').length;
  const low = signals.filter((s) => s.sev === 'low').length;
  const score = Math.min(100, signals.reduce((a, s) => a + WEIGHT[s.sev], 0));
  if (high) return { level: 'high', score: Math.max(score, 70) };
  // v1.1: several independent medium signals together are a high risk (3 × 22 = 66 ≥ 65).
  if (medium >= 3 || score >= 65) return { level: 'high', score: Math.max(score, 70) };
  if (medium || low >= 2) return { level: 'caution', score: Math.max(score, 35) };
  if (insufficient) return { level: 'unknown', score: 0 };
  return { level: 'low', score: Math.min(score, 15) };
}

const RECS = {
  high: ['rec_dont_pay', 'rec_verify_official', 'rec_report'],
  caution: ['rec_ask_details', 'rec_safe_payment', 'rec_verify_official'],
  low: ['rec_still_careful', 'rec_safe_payment'],
  unknown: ['rec_need_more', 'rec_safe_payment'],
};

/**
 * @param {string} kind
 * @param {Signal[]} raw
 * @param {{insufficient?:boolean, subject?:string, config?:Record<string, any>, demo?:boolean, extra?:any, now?:number, recs?:string[]}} [opt]
 * @returns {RiskResult}
 */
export function finalize(kind, raw, opt = {}) {
  const signals = applyRules(raw, opt.config);
  const order = { high: 0, medium: 1, low: 2, info: 3 };
  signals.sort((a, b) => order[a.sev] - order[b.sev]);
  const { level, score } = levelOf(signals, !!opt.insufficient);
  const sources = [...new Set(signals.map((s) => s.source))];
  return {
    kind, level, score, signals, sources,
    recommendations: [...new Set([...(opt.recs || []), ...RECS[level]])],
    subject: opt.subject || '',
    checkedAt: new Date(opt.now ?? Date.now()).toISOString(),
    engine: ENGINE_VERSION,
    demo: !!opt.demo || signals.some((s) => s.source === 'demo'),
    insufficient: !!opt.insufficient,
    ...(opt.extra ? { extra: opt.extra } : {}),
  };
}

/** Highest level among results (session / intelligence). @param {Level[]} levels @returns {Level} */
export function maxLevel(levels) {
  if (levels.includes('high')) return 'high';
  if (levels.includes('caution')) return 'caution';
  if (levels.includes('low')) return 'low';
  return 'unknown';
}

/**
 * Reputation lookups are injected. They receive only minimised keys:
 * card → SHA-256 hex of the digits, domain → registrable domain, phone → E.164, username → lowercase.
 * @typedef {{kind:'card'|'domain'|'phone'|'username', key:string}} RepItem
 * @typedef {{kind:string, key:string, matches:{source:'demo'|'community', label:string, count:number}[]}} RepResult
 * @typedef {(items:RepItem[]) => Promise<RepResult[]>} Reputation
 */

/**
 * Run lookups and turn matches into signals. Failure never throws: it becomes rep_unavailable.
 * @param {Reputation|undefined} reputation
 * @param {RepItem[]} items
 * @returns {Promise<{signals:Signal[], available:boolean, hits:number}>}
 */
export async function reputationSignals(reputation, items) {
  if (!items.length) return { signals: [], available: true, hits: 0 };
  if (!reputation) return { signals: [sig('rep_unavailable', 'rules')], available: false, hits: 0 };
  try {
    const res = await reputation(items);
    /** @type {Signal[]} */ const out = [];
    let hits = 0;
    for (const r of res) {
      for (const m of r.matches) {
        hits++;
        out.push(sig(m.source === 'demo' ? 'rep_demo' : 'rep_community', m.source, { kind: r.kind, label: m.label, count: m.count }));
      }
    }
    return { signals: out, available: true, hits };
  } catch {
    return { signals: [sig('rep_unavailable', 'rules')], available: false, hits: 0 };
  }
}
