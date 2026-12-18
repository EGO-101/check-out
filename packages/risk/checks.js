// @ts-check
/**
 * The six CHECK-OUT checks and the purchase-session intelligence, on top of core.js.
 * ctx.reputation is injected (server DB or the browser's API client); ctx.config is the admin rule config.
 */
import { finalize, sig, reputationSignals, maxLevel } from './core.js';
import { analyseLink } from './link.js';
import { prepareCard, validPreparedCard, maskedCard, cardSignals, analysePhone, analyseUsername } from './identifiers.js';
import { analyse } from '../analysis/analyse.js';
import { findCards } from '../analysis/cards.js';
import { findCandidates } from '../sources/parse.js';
import { OFFICIAL } from './link.js';

/** @typedef {{reputation?: import('./core.js').Reputation, config?: Record<string, any>, now?: number}} Ctx */

/** @param {string} input @param {Ctx} [ctx] */
export async function checkLink(input, ctx = {}) {
  const a = analyseLink(input);
  if (!a.ok) return finalize('link', a.signals, { insufficient: true, subject: a.subject, config: ctx.config, now: ctx.now, recs: ['rec_fix_input'] });
  const rep = await reputationSignals(ctx.reputation, a.domain ? [{ kind: 'domain', key: a.domain }] : []);
  const signals = [...a.signals, ...rep.signals];
  return finalize('link', signals, { insufficient: !rep.available && !signals.some((s) => s.sev !== 'info'), subject: a.subject, config: ctx.config, now: ctx.now, extra: { domain: a.domain, official: !!a.official }, recs: a.official ? [] : ['rec_type_address'] });
}

/**
 * Card check takes a PreparedCard (hash, last4, …) — never the number.
 * Without a matching record the answer is UNKNOWN: the format alone says nothing about the owner.
 * @param {import('./identifiers.js').PreparedCard} card @param {Ctx} [ctx]
 */
export async function checkCard(card, ctx = {}) {
  if (!validPreparedCard(card)) return finalize('card', [sig('card_invalid', 'format')], { insufficient: true, config: ctx.config, now: ctx.now, recs: ['rec_fix_input'] });
  const rep = await reputationSignals(ctx.reputation, [{ kind: 'card', key: card.hash }]);
  const signals = [...cardSignals(card), ...rep.signals];
  if (!rep.hits) signals.push(sig('card_no_source', 'rules'));
  const negatives = signals.some((s) => s.sev === 'high' || s.sev === 'medium');
  return finalize('card', signals, { insufficient: !rep.hits && !negatives, subject: maskedCard(card), config: ctx.config, now: ctx.now, extra: { last4: card.last4, network: card.network }, recs: ['rec_check_owner_name'] });
}

/** @param {string} input @param {Ctx} [ctx] */
export async function checkPhone(input, ctx = {}) {
  const p = analysePhone(input);
  if (!p.ok) return finalize('phone', p.signals, { insufficient: true, config: ctx.config, now: ctx.now, recs: ['rec_fix_input'] });
  const rep = await reputationSignals(ctx.reputation, [{ kind: 'phone', key: /** @type {string} */ (p.e164) }]);
  const signals = [...p.signals, ...rep.signals];
  const negatives = signals.some((s) => s.sev !== 'info');
  return finalize('phone', signals, { insufficient: !rep.hits && !negatives, subject: p.display, config: ctx.config, now: ctx.now, extra: { country: p.country, e164: p.e164 } });
}

/** @param {string} input @param {Ctx} [ctx] */
export async function checkUsername(input, ctx = {}) {
  const u = analyseUsername(input);
  if (!u.ok) return finalize('username', u.signals, { insufficient: true, config: ctx.config, now: ctx.now, recs: ['rec_fix_input'] });
  const rep = await reputationSignals(ctx.reputation, [{ kind: 'username', key: u.name }]);
  const signals = [...u.signals, ...rep.signals];
  const negatives = signals.some((s) => s.sev !== 'info');
  return finalize('username', signals, { insufficient: !rep.hits && !negatives, subject: '@' + u.name, config: ctx.config, now: ctx.now, extra: { username: u.name } });
}

const SECRET = /(?:sms|смс|cмс)[\s-]*(?:kod|код|code)|kod(?:ni)?\s+(?:ayting|yuboring|yozing|tashlang|bering|ayt)|cvv|cvc|pin[\s-]*(?:kod|код|code)|parol(?:ingiz|ni|izni)?\s|код\s+из\s+смс|скажите\s+код|verification\s+code|one[\s-]time\s+(?:code|password)|\botp\b|(?:karta|card)\s*(?:muddati|amal\s+qilish)|срок\s+действия/iu;
const CHEAP = /(?:juda|eng|o['‘’`ʻ]ta)\s+arzon|yarim\s+narx|tekin(?:ga)?\b|bepul\s+beramiz|за\s+полцены|очень\s+дешев|half\s+price|super\s+cheap/iu;
const DISCOUNT = /(\d{2})\s*%\s*(?:chegirma|skidka|скидк|off)/iu;
const PAY_ASK = /(?:tashla|yubor|o['‘’`ʻ]?tkaz|jo['‘’`ʻ]?nat|переведи|скинь|отправь|send|transfer)\p{L}*/iu;
const PHONE_IN_TEXT = /(?<![\d+])(\+\d[\d\s()-]{8,17}\d)/gu;
const BRAND_WORD = new RegExp(`\\b(${Object.keys(OFFICIAL).filter((b) => b.length >= 4 && b !== 'google' && b !== 'apple').join('|')})\\b`, 'iu');

/**
 * Message Check: the frozen rule analyser (analysis/analyse.js) plus extra signals.
 * The text is treated as data only; nothing in it is executed or followed.
 * @param {string} text @param {Ctx} [ctx]
 */
export async function checkMessage(text, ctx = {}) {
  const a = analyse(text);
  if (a.status === 'invalid_input' || a.status === 'error') {
    return finalize('message', [], { insufficient: true, config: ctx.config, now: ctx.now, recs: ['rec_fix_input'], extra: { error: a.error?.code } });
  }
  /** @type {import('./core.js').Signal[]} */
  const signals = [];
  const quote = (/** @type {string} */ id) => a.evidence.filter((e) => e.ruleId === id).map((e) => e.quote).join(' … ');
  if (a.urgentAdvance) signals.push(sig('msg_urgent_advance', 'analysis', undefined, [quote('URGENCY'), quote('ADVANCE_DEMAND')].filter(Boolean).join(' … ')));
  if (a.paymentBeforeControl) signals.push(sig('msg_pay_before_control', 'analysis', undefined, quote('PAY_BEFORE_CONTROL')));
  if (a.status === 'need_info') signals.push(sig('msg_needs_clarity', 'analysis', { note: a.notes[0] || 'payment_terms' }));

  const cards = findCards(text);
  const secret = text.match(SECRET);
  if (secret) signals.push(sig('msg_secret_code', 'rules', undefined, secret[0].trim()));
  const cheap = text.match(CHEAP);
  const disc = text.match(DISCOUNT);
  if (cheap) signals.push(sig('msg_too_cheap', 'rules', undefined, cheap[0]));
  else if (disc && Number(disc[1]) >= 50) signals.push(sig('msg_too_cheap', 'rules', undefined, disc[0]));
  if (cards.length) signals.push(sig('msg_card_in_text', 'rules', { count: cards.length }));
  if (new Set(cards.map((c) => c.last4)).size > 1) signals.push(sig('msg_many_cards', 'rules', { count: cards.length }));
  if (cards.length && PAY_ASK.test(text) && !a.urgentAdvance) signals.push(sig('msg_prepay_card', 'rules'));

  // links in the text: each one analysed on its own, never opened
  const cands = findCandidates(text).filter((c) => c.kind === 'web');
  const links = cands.map((c) => ({ display: c.display, ...analyseLink(c.raw) }));
  for (const l of links) {
    if (l.signals.some((s) => s.sev === 'high' || s.sev === 'medium')) signals.push(sig('msg_bad_link', 'rules', { domain: l.domain || l.subject }));
  }
  const brand = text.match(BRAND_WORD)?.[1]?.toLowerCase();
  if (brand) {
    const own = OFFICIAL[/** @type {'payme'} */ (brand)] || [];
    const off = links.find((l) => l.domain && !l.official && !own.includes(l.domain));
    if (off) signals.push(sig('msg_brand_mismatch', 'rules', { brand: own[0] || brand, domain: off.domain || '' }));
  }
  const phones = [...text.matchAll(PHONE_IN_TEXT)].map((m) => analysePhone(m[1])).filter((p) => p.ok);
  for (const p of phones) if (p.country !== 'UZ') signals.push(sig('msg_foreign_phone', 'rules', { country: p.country || '?' }));
  const handles = findCandidates(text).filter((c) => c.kind === 'handle').map((c) => analyseUsername(c.raw)).filter((u) => u.ok);

  // reputation on minimised keys only — the text itself is not sent anywhere
  const cardHashes = await Promise.all(cards.map(async (c) => {
    const p = await prepareCard(text.slice(c.start, c.end));
    return p.ok ? p.card : null;
  }));
  /** @type {import('./core.js').RepItem[]} */
  const items = [
    ...cardHashes.filter(Boolean).map((c) => ({ kind: /** @type {'card'} */ ('card'), key: /** @type {any} */ (c).hash })),
    ...links.filter((l) => l.domain).map((l) => ({ kind: /** @type {'domain'} */ ('domain'), key: /** @type {string} */ (l.domain) })),
    ...phones.map((p) => ({ kind: /** @type {'phone'} */ ('phone'), key: /** @type {string} */ (p.e164) })),
    ...handles.map((u) => ({ kind: /** @type {'username'} */ ('username'), key: u.name })),
  ];
  const rep = await reputationSignals(ctx.reputation, items);
  signals.push(...rep.signals);
  return finalize('message', signals, {
    insufficient: false, subject: text.slice(0, 60), config: ctx.config, now: ctx.now,
    extra: {
      analysis: { status: a.status, evidence: a.evidence, cards: a.cards, notes: a.notes, reply: a.reply },
      elements: {
        cards: cards.map((c, i) => ({ masked: c.masked, network: c.network, luhn: c.luhn, last4: c.last4, hash: cardHashes[i]?.hash })),
        links: links.map((l) => ({ display: l.display, domain: l.domain, official: !!l.official })),
        phones: phones.map((p) => ({ display: p.display, country: p.country })),
        usernames: handles.map((u) => '@' + u.name),
      },
    },
  });
}

/**
 * Seller Check: what the user knows about a seller. Every provided field runs its own check;
 * the seller is never labelled a criminal — only signals and their sources are shown.
 * @param {{name?:string, username?:string, phone?:string, link?:string, card?:import('./identifiers.js').PreparedCard|null, note?:string}} input
 * @param {Ctx} [ctx]
 */
export async function checkSeller(input, ctx = {}) {
  /** @type {{kind:string, result:import('./core.js').RiskResult}[]} */
  const parts = [];
  if (input.username?.trim()) parts.push({ kind: 'username', result: await checkUsername(input.username, ctx) });
  if (input.phone?.trim()) parts.push({ kind: 'phone', result: await checkPhone(input.phone, ctx) });
  if (input.link?.trim()) parts.push({ kind: 'link', result: await checkLink(input.link, ctx) });
  if (input.card) parts.push({ kind: 'card', result: await checkCard(input.card, ctx) });
  if (input.note?.trim()) parts.push({ kind: 'message', result: await checkMessage(input.note, ctx) });
  if (!parts.length) return finalize('seller', [], { insufficient: true, config: ctx.config, now: ctx.now, recs: ['rec_fix_input'] });
  const signals = parts.flatMap((p) => p.result.signals.map((s) => ({ ...s, params: { ...(s.params || {}), part: p.kind } })));
  const anyKnown = parts.some((p) => !p.result.insufficient);
  const negatives = signals.some((s) => s.sev !== 'info');
  return finalize('seller', signals, {
    insufficient: !negatives && !parts.some((p) => p.result.signals.some((s) => s.source === 'demo' || s.source === 'community')),
    subject: (input.name || input.username || input.phone || input.link || '').trim().slice(0, 40),
    config: ctx.config, now: ctx.now,
    extra: { parts: parts.map((p) => ({ kind: p.kind, level: p.result.level, subject: p.result.subject })), anyKnown },
  });
}

/**
 * Purchase-session intelligence: compares results from one purchase and explains matches and mismatches.
 * @param {{kind:string, result:import('./core.js').RiskResult}[]} items
 */
export function intelligence(items) {
  const levels = items.map((i) => i.result.level);
  /** @type {{id:string, ok:boolean, params?:Record<string,string|number>}[]} */
  const checks = [];
  const last4 = new Set();
  const domains = new Set();
  for (const { kind, result } of items) {
    if (kind === 'card' && result.extra?.last4) last4.add(result.extra.last4);
    if (result.extra?.elements?.cards) for (const c of result.extra.elements.cards) last4.add(c.last4);
    if (kind === 'link' && result.extra?.domain) domains.add(result.extra.domain);
    if (result.extra?.elements?.links) for (const l of result.extra.elements.links) if (l.domain) domains.add(l.domain);
  }
  if (last4.size > 1) checks.push({ id: 'intel_card_mismatch', ok: false, params: { list: [...last4].map((l) => '•••• ' + l).join(', ') } });
  else if (last4.size === 1) checks.push({ id: 'intel_card_same', ok: true, params: { list: '•••• ' + [...last4][0] } });
  if (domains.size > 1) checks.push({ id: 'intel_domain_mismatch', ok: false, params: { list: [...domains].join(', ') } });
  else if (domains.size === 1) checks.push({ id: 'intel_domain_same', ok: true, params: { list: [...domains][0] } });
  const extraSignals = checks.filter((c) => !c.ok).map((c) => sig(c.id, 'rules', c.params));
  const allSignals = [...items.flatMap((i) => i.result.signals), ...extraSignals];
  const result = finalize('session', allSignals, { insufficient: levels.every((l) => l === 'unknown') && !extraSignals.length });
  return { ...result, level: maxLevel([result.level, ...levels]), checks, counts: { total: items.length, high: levels.filter((l) => l === 'high').length, caution: levels.filter((l) => l === 'caution').length, unknown: levels.filter((l) => l === 'unknown').length } };
}

export { prepareCard, analyseLink, analysePhone, analyseUsername };
