// @ts-check
/**
 * Runs one check and reports real progress stages. Identifier checks go to the server (/api/scan);
 * if it is unreachable the same engine runs here without reputation. Message, screenshot text and
 * seller notes are analysed only on this device; just minimised keys are sent for reputation.
 */
import * as api from './api.js';
import { checkLink, checkCard, checkPhone, checkUsername, checkSeller, maskPhoneDisplay } from '../../../packages/risk/checks.js';
import { prepareCard } from '../../../packages/risk/identifiers.js';
import { maskCards } from '../../../packages/analysis/cards.js';
import { quickScan } from '../../../packages/risk/quickscan.js';

/** @typedef {'parse'|'rules'|'reputation'|'local'|'done'|'offline'} Stage */

/**
 * Guess what a single input is. Order matters: a card number is also "digits".
 * @param {string} raw @returns {'link'|'card'|'phone'|'username'|'message'|null}
 */
export function detect(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return null;
  if (/\s/.test(s.replace(/^[\d\s+()-]+$/, '')) && s.split(/\s+/).length > 3) return 'message';
  if (/^[\d\s-]{13,23}$/.test(s) && s.replace(/\D/g, '').length >= 13) return 'card';
  if (/^\+?[\d\s()-]{9,18}$/.test(s)) return 'phone';
  if (/^@[A-Za-z][A-Za-z0-9_]{2,31}$/.test(s) || /^(?:https?:\/\/)?(?:t|telegram)\.me\/[A-Za-z][A-Za-z0-9_]{4,31}\/?$/i.test(s)) return 'username';
  if (/^(?:[a-z][a-z0-9+.-]*:\/\/)?[^\s/]+\.[a-z]{2,}(?:[/:?#]\S*)?$/i.test(s) || /^https?:\/\//i.test(s)) return 'link';
  if (s.length > 20) return 'message';
  return null;
}

/** Masked subject for history: no full numbers, no message text. @param {string} kind @param {any} r */
function summaryOf(kind, r) {
  if (kind === 'message' || kind === 'screenshot') {
    const e = r.extra?.elements;
    const parts = [...(e?.cards || []).map((/** @type {any} */ c) => c.masked), ...(e?.links || []).map((/** @type {any} */ l) => l.domain), ...(e?.phones || []).map((/** @type {any} */ p) => maskPhoneDisplay(p.display)), ...(e?.usernames || [])].filter(Boolean);
    return parts.slice(0, 4).join(', ');
  }
  if (kind === 'link') return r.extra?.domain || '';
  if (kind === 'phone') return maskPhoneDisplay(r.subject);
  return String(r.subject || '').slice(0, 80);
}

/** Reputation through the server, never throwing (failure becomes rep_unavailable inside the engine). */
// MVP-002: outside demo the card key never leaves the device (real card lookup is closed until approved tokenisation).
const rep = /** @type {import('../../../packages/risk/core.js').Reputation} */ (async (items) => {
  const send = api.demoMode() ? items : items.filter((i) => i.kind !== 'card');
  return send.length ? api.reputation(send) : [];
});

/**
 * @param {string} kind link|card|phone|username|message|screenshot|seller
 * @param {any} input string, or seller fields
 * @param {{onStage?:(s:Stage)=>void, sessionId?:string|null, demo?:boolean, save?:boolean}} [opt]
 */
export async function run(kind, input, opt = {}) {
  const stage = opt.onStage || (() => {});
  const ctx = { reputation: rep, config: api.state.rules };
  /** @type {any} */ let result;
  let offline = false;
  stage('parse');
  const remote = async (/** @type {string} */ k, /** @type {any} */ payload, /** @type {() => Promise<any>} */ local) => {
    stage('rules');
    try { stage('reputation'); return await api.scanRemote(k, payload); } catch (e) {
      if (/** @type {any} */ (e).status && /** @type {any} */ (e).status !== 0) throw e;
      offline = true; stage('offline');
      return local();
    }
  };
  let reputationError = /** @type {any} */ (null);
  const reputation = /** @type {import('../../../packages/risk/core.js').Reputation} */ (async (items) => {
    stage('reputation');
    try { return await rep(items); } catch (e) { reputationError = e; offline = true; stage('offline'); throw e; }
  });
  if (kind === 'link') {
    stage('rules');
    result = await checkLink(input, { config: ctx.config, reputation });
    if (reputationError?.status) throw reputationError;
  }
  else if (kind === 'phone') result = await remote('phone', input, () => checkPhone(input, { config: ctx.config }));
  else if (kind === 'username') result = await remote('username', input, () => checkUsername(input, { config: ctx.config }));
  else if (kind === 'card') {
    const p = await prepareCard(input);
    if (!p.ok) result = await checkCard(/** @type {any} */ (null), ctx);
    else if (!api.demoMode()) { stage('local'); result = await checkCard(p.card, { config: ctx.config }); }
    else result = await remote('card', p.card, () => checkCard(p.card, { config: ctx.config }));
  } else if (kind === 'message' || kind === 'screenshot') {
    stage('local');
    // MVP-040: the same QuickScan contract as the extension; the web app adds the reputation lookup.
    result = await quickScan({ text: String(input ?? ''), source: kind === 'screenshot' ? 'ocr' : 'paste' }, { surface: 'web', config: ctx.config, reputation });
  } else if (kind === 'seller') {
    stage('local');
    const i = input || {};
    const card = i.card ? await prepareCard(i.card) : null;
    result = await checkSeller({ ...i, card: card && card.ok ? card.card : null }, { ...ctx, reputation });
  } else throw new Error(`unknown kind ${kind}`);
  stage('done');
  const entry = { kind, level: result.level, score: result.score, summary: summaryOf(kind, result), demo: !!(opt.demo || result.demo), signals: result.signals.map((/** @type {any} */ s) => ({ id: s.id, sev: s.sev })), sessionId: opt.sessionId || null };
  let saved = null;
  if (opt.save !== false) { try { saved = await api.saveScan(entry); } catch { saved = null; } }
  return { result, offline, saved, entry };
}

/** For message results: the original text with card digits masked (length preserved). @param {string} text */
export const maskedText = (text) => maskCards(text);
