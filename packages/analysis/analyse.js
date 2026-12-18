// @ts-check
/**
 * CHECK-OUT local analyser. Pure function, no I/O, no network.
 * analyse(text) -> { version, status, urgentAdvance, paymentBeforeControl,
 *                    evidence[], candidates[], cards[], missing[], nextAction, reply }
 * Evidence offsets are UTF-16 indices into the ORIGINAL string, end exclusive,
 * and original.slice(start, end) === quote always holds.
 * Rules are hand-written and explainable (not a trained AI model).
 */
import { normalizeWithMap, toOriginal } from './normalize.js';
import { findCandidates } from '../sources/parse.js';
import { findCards } from './cards.js';

export const ANALYSIS_VERSION = 'checkout-analysis 2.2.0';
export const MAX_LENGTH = 10000;

const L = '\\p{L}\\p{N}_';
const B = `(?<![${L}])`; // word start
const E = `(?![${L}])`; // word end
const rx = (/** @type {string} */ s) => new RegExp(s, 'gu');

const NUMW = '(?:bir|ikki|uch|tort|besh|olti|yetti|sakkiz|toqqiz|on|yigirma|ottiz|qirq|ellik|oltmish|yetmish|sakson|toqson|yuz|yarim)';
const PAY_OBJ = rx(`${B}(?:pul\\p{L}*|t[ou]la\\p{L}*|avans\\p{L}*|t[ou]lov\\p{L}*|depozit\\p{L}*|zakalat\\p{L}*|zalog\\p{L}*|predoplat\\p{L}*|zadat\\p{L}*|dengi|deneg|dengam\\p{L}*|oplat\\p{L}*|perevod\\p{L}*|summa\\p{L}*|foiz\\p{L}*|\\d[\\d ]*\\s*(?:%|foiz\\p{L}*|ming\\p{L}*|mln|million\\p{L}*|som\\p{L}*|sum${E})|${NUMW}\\s+(?:foiz\\p{L}*|ming\\p{L}*|pul\\p{L}*)|\\d+\\s*%)`);
const ADV_MARK = rx(`${B}(?:avans\\p{L}*|oldin\\p{L}*|avval\\p{L}*|depozit\\p{L}*|zakalat\\p{L}*|zalog\\p{L}*|predoplat\\p{L}*|zadat\\p{L}*|snachala|sperva|zaranee|band\\s+qil\\p{L}*|bron\\p{L}*)`);
const STEMS = '(?:yubor|tashla|tasha|otkaz|t[ou]la|jonat|sol|ber|[qk]il)';
const DEMAND = rx(`${B}${STEMS}(?:ing(?:lar)?|ng|voring|vor|ib\\s+(?:bering|qoying|yuboring|tashlang)|b\\s+(?:bering|qoying|yuboring))${E}`);
// v2.2: live Uzbek forms (tashen, tashavorin, otkazvorin, kutyapman) and Russian imperatives.
const DEMAND_X = rx(`${B}(?:tashen(?:lar)?|tashavorin(?:g|glar)?|tashlavorin(?:g)?|otkazvorin(?:g)?|yuborvorin(?:g)?|jonatvorin(?:g)?|tashlab\\s+yuborin(?:g)?|otkazib\\s+yuborin(?:g)?|kut(?:yapman|yapmiz|aman|amiz)|perevedi(?:te)?|perevodi(?:te)?|skin(?:te|uli)?|skidivay(?:te)?|kiday(?:te)?|kinte|otprav(?:te)?|oplati(?:te)?|vnesi(?:te)?|jdu)${E}`);
/** Russian 'money first' phrasing is itself the advance demand. */
const RU_ADVANCE = rx(`${B}snachala\\s+(?:dengi|deneg|oplat\\p{L}*|predoplat\\p{L}*|perevod\\p{L}*)${E}`);
const MASANGIZ = rx(`${B}(?:yubor|tashla|otkaz|t[ou]la|ber|[qk]il)masangiz(?:lar)?${E}`);
const MODAL = rx(`${B}(?:kerak|kk|shart|lozim|majburiy|nujno|nado|neobxodimo|nujna|trebuetsya)${E}(?!\\s*(?:emas|mas|li)${E})`);
const NEG = rx(`${B}(?:emas|mas|yoq|kerakmas|bepul|\\p{L}*(?:mang|manglar|maymiz|mayman|maysiz|maydi|magan|mayapman|mayapmiz)|(?:avans|t[ou]lov|zakalat|depozit|pul)siz|ne\\s+(?:nado|nujno|nujna|nujen|trebuetsya|perevod\\p{L}*|plati\\p{L}*|oplachiva\\p{L}*|skidiva\\p{L}*|otpravlya\\p{L}*|kida\\p{L}*|toropi\\p{L}*)|bez\\s+(?:predoplat\\p{L}*|avans\\p{L}*|oplat\\p{L}*|zadat\\p{L}*)|besplatn\\p{L}*)${E}`);
const REFUND = rx(`${B}(?:qaytar\\p{L}*|vozvrat\\p{L}*|vernu\\p{L}*|vernem)`);
/** Russian pay-on-delivery anywhere in a part: never an advance. */
const RU_POSTPAY = rx(`${B}(?:pri\\s+(?:poluchen\\p{L}*|vstrech\\p{L}*)|posle\\s+(?:poluchen\\p{L}*|osmotr\\p{L}*|vstrech\\p{L}*|proverk\\p{L}*)|nalojenn\\p{L}*)${E}`);
const POSTPAY = rx(`${B}(?:\\p{L}+gach|\\p{L}+gandan|korib|kelganda|olganda|qabul\\s+qilib|keyin|song)${E}`);
const URGENCY = rx([
  `${B}(?:hozir\\p{L}*|hozi|xozir\\p{L}*|xozi|darhol|darrov|zudlik\\p{L}*|tez(?!kor)\\p{L}*|shoshil(?!ma)\\p{L}*|srochno|bugunoq|shu\\s+zahoti|bistree|bistro|skoree|pryamo\\s+seychas|seychas\\s+je|otdam\\s+drugomu|drugomu\\s+otdam|prodam\\s+drugomu|inache)${E}`,
  `${B}vremya\\s+(?:uxodit|zakanchivaetsya|ogranicheno)${E}`,
  `${B}boshqa\\s+xaridor\\p{L}*\\s+(?:bor|kutyapti|kutib\\s+turibdi)${E}`,
  `${B}(?:\\d+|${NUMW})\\s*(?:daqiqa|minut|min|soat|sekund)\\p{L}*(?:\\s+ichida)?${E}`,
  `${B}bugun\\p{L}*(?:\\s+soat)?(?:\\s+[\\p{L}\\p{N}]+?)?\\s*gacha${E}`,
  `${B}vaqt\\s+(?:juda\\s+)?(?:kam|oz|tugayapti|qolmadi)${E}`,
  `${B}(?:aks\\s+holda|boshqa\\p{L}*\\s+(?:sotaman|sotamiz|beraman|beramiz|ketadi))${E}`,
].join('|'));
const CONTROL = rx(`${B}(?:admin\\p{L}*|administrator\\p{L}*|egalik\\p{L}*|egasi\\p{L}*|ega${E}|creator\\p{L}*|owner\\p{L}*|huquq\\p{L}*|kanal\\p{L}*(?:\\s+[\\p{L}]+){0,2}?\\s+(?:otkaz|ber|topshir|qoldir)\\p{L}*)`);
const ORDER_FIRST = rx(`${B}(?:oldin|avval|oldindan|birinchi|dastlab|avvalo|oldinroq|avvalambor|snachala|sperva|zaranee)${E}`);
const ORDER_THEN = rx(`${B}(?:keyin|song|songra|keyinroq|ortidan|potom|zatem)${E}`);
const PAY_THEN_INLINE = rx(`${B}(?:pul|avans|t[ou]lov|summa|foiz)\\p{L}*?(?:dan|ni\\s+olgach|ni\\s+olgandan|\\p{L}*gach)\\s+(?:keyin|song)?`);
const QUESTION_WORD = rx(`${B}(?:\\p{L}*(?:shart|kerak|majbur|mumkin)mi|\\p{L}+(?:amanmi|asizmi|adimi|amizmi|ishimmi|aymi|ammi)|nega|qachon|qanday|nimaga|mojno|nujno\\s+li|nado\\s+li|zachem|pochemu|kogda|razve)${E}`);
const WARNING = rx(`${B}(?:rozi\\s+bolmang|ishonmang|yubormang|aldanmang|ehtiyot\\s+boling|tolamang|ogoh\\s+boling)${E}`);
const CHANNEL_SALE = rx(`${B}kanal\\p{L}*`);
const SALE_WORD = rx(`${B}(?:sot\\p{L}*|narx\\p{L}*|savdo\\p{L}*|pullik|sotuv\\p{L}*)`);
const LONE_ADVANCE = rx(`${B}(?:avans|depozit|zakalat|predoplat)\\p{L}*`);

export const RULE_TEXT = Object.freeze({
  URGENCY: 'Vaqt bosimi: to‘lovni shoshirish',
  ADVANCE_DEMAND: 'Oldindan to‘lov talab qilinmoqda',
  PAY_BEFORE_CONTROL: 'Pul boshqaruv yoki egalikdan oldin so‘ralmoqda',
});

/**
 * @typedef {{ruleId:string,start:number,end:number,quote:string,reason:string}} Evidence
 * @typedef {{version:string,status:'risk'|'need_info'|'no_signals'|'error'|'invalid_input',urgentAdvance:boolean|null,paymentBeforeControl:boolean|null,evidence:Evidence[],candidates:import('../sources/parse.js').Candidate[],cards:import('./cards.js').CardMatch[],missing:string[],nextAction:string,reply:string,error?:{code:string,message:string},notes:string[]}} Analysis
 */

/**
 * @param {unknown} text
 * @param {{ failForTest?: boolean }} [opt] failForTest exists only to prove T07 (error path).
 * @returns {Analysis}
 */
export function analyse(text, opt = {}) {
  if (typeof text !== 'string') return invalid('not_string', 'Faqat matn qabul qilinadi.');
  if (text.trim().length === 0) return invalid('empty', 'Matn bo‘sh. Xabarni joylang yoki yozing.');
  if (text.length > MAX_LENGTH) return invalid('too_long', `Matn juda uzun (${text.length} belgi). Ishchi chegara ${MAX_LENGTH} belgi; keraklisini qisqartirib joylang.`);
  try {
    if (opt.failForTest) throw new Error('simulated analyser failure');
    return run(text);
  } catch {
    return {
      version: ANALYSIS_VERSION, status: 'error', urgentAdvance: null, paymentBeforeControl: null,
      evidence: [], candidates: [], cards: [], missing: [], nextAction: 'retry',
      reply: '', notes: [], error: { code: 'analysis_failed', message: 'Tekshiruv yakunlanmadi.' },
    };
  }
}

/** @returns {Analysis} */
function invalid(code, message) {
  return {
    version: ANALYSIS_VERSION, status: 'invalid_input', urgentAdvance: null, paymentBeforeControl: null,
    evidence: [], candidates: [], cards: [], missing: [], nextAction: 'fix_input', reply: '', notes: [], error: { code, message },
  };
}

/** @param {string} original */
function run(original) {
  const candidates = findCandidates(original);
  const cards = findCards(original);
  const map = normalizeWithMap(original);
  // Mask URLs/@handles: words inside them are never read as instructions.
  // Card numbers are blanked too, so their digits are never read as an amount.
  const chars = map.text.split('');
  for (let i = 0; i < chars.length; i++) {
    const o = map.starts[i];
    if (candidates.some((c) => o >= c.start && o < c.end) || cards.some((c) => o >= c.start && o < c.end)) chars[i] = ' ';
  }
  const norm = chars.join('');

  // Quoted ranges (reported speech) in normalised text.
  /** @type {[number,number][]} */
  const quoted = [];
  for (let i = norm.indexOf('"'); i !== -1;) {
    const j = norm.indexOf('"', i + 1);
    if (j === -1) break;
    quoted.push([i, j + 1]);
    i = norm.indexOf('"', j + 1);
  }

  const sentences = splitSentences(norm);
  /** @type {Evidence[]} */ const evidence = [];
  const notes = new Set();
  let urgentAdvance = false;
  let pbc = false;
  let reversed = false;
  let buyerQuestion = false;
  let reported = false;
  let loneAdvance = false;
  /** @type {{urg:{start:number,end:number}[], demands:{start:number,end:number}[], isQuestion:boolean}[]} */
  const perSentence = [];

  const ev = (ruleId, ns, ne) => {
    [ns, ne] = trimSpan(norm, ns, ne);
    if (ne <= ns) return;
    const { start, end } = toOriginal(map, ns, ne);
    evidence.push({ ruleId, start, end, quote: original.slice(start, end), reason: RULE_TEXT[/** @type {keyof typeof RULE_TEXT} */ (ruleId)] });
  };

  sentences.forEach((s, si) => {
    const inQuote = quoted.filter(([a, b]) => a < s.end && b > s.start);
    const sentenceText = norm.slice(s.start, s.end);
    const isWarning = has(WARNING, sentenceText) || inQuote.some(([, b]) => /^\s*(?:degan|deb|deydi|desa)/u.test(norm.slice(b, b + 12)));
    const isReported = (/** @type {number} */ pos) => isWarning && inQuote.some(([a, b]) => pos >= a && pos < b);
    const isQuestion = s.question || has(QUESTION_WORD, sentenceText);

    /** @type {{start:number,end:number,text:string,neg:boolean,refund:boolean}[]} */
    const parts = s.parts.map((p) => {
      const t = norm.slice(p.start, p.end);
      return { ...p, text: t, neg: has(NEG, t), refund: has(REFUND, t) };
    });

    // --- signal A: urgent advance ------------------------------------------------
    const urg = [];
    for (const p of parts) {
      for (const m of matches(URGENCY, p.text)) {
        const pos = p.start + m.index;
        if (isReported(pos)) continue;
        urg.push({ start: pos, end: pos + m[0].length });
      }
    }
    const demands = [];
    for (const p of parts) {
      const pay = matches(PAY_OBJ, p.text);
      const dem = [...matches(DEMAND, p.text), ...matches(DEMAND_X, p.text), ...matches(MASANGIZ, p.text), ...matches(RU_ADVANCE, p.text), ...(pay.length ? matches(MODAL, p.text) : [])].sort((x, y) => x.index - y.index);
      if (!pay.length || !dem.length) continue;
      if (p.neg || p.refund || has(RU_POSTPAY, p.text)) continue;
      if (isReported(p.start + pay[0].index)) { reported = true; continue; }
      if (isQuestion) { buyerQuestion = true; continue; }
      const firstPay = pay[0].index;
      const post = matches(POSTPAY, p.text).find((m) => m.index < firstPay);
      if (post) continue; // "ko‘rib / kelgach / keyin ... to‘laysiz" is not an advance
      const adv = matches(ADV_MARK, p.text);
      const a = Math.min(firstPay, ...(adv.length ? [adv[0].index] : []), dem[0].index);
      const lastDem = dem.reduce((x, m) => Math.max(x, m.index + m[0].length), 0);
      const lastPay = pay.reduce((x, m) => Math.max(x, m.index + m[0].length), 0);
      demands.push({ start: p.start + a, end: p.start + Math.max(lastDem, lastPay) });
    }
    if (demands.length && urg.length) {
      urgentAdvance = true;
      for (const u of urg) ev('URGENCY', u.start, u.end);
      for (const d of demands) ev('ADVANCE_DEMAND', d.start, d.end);
    }
    perSentence[si] = { urg, demands, isQuestion };

    // --- signal B: payment before control -------------------------------------
    const next = sentences[si + 1];
    const laterParts = [...parts.map((p, i) => ({ p, i, same: true }))];
    if (next) {
      const t = norm.slice(next.parts[0].start, next.parts[0].end);
      laterParts.push({ p: { ...next.parts[0], text: t, neg: has(NEG, t), refund: false }, i: parts.length, same: false });
    }
    parts.forEach((p, pi) => {
      if (p.neg) return;
      const pay = matches(PAY_OBJ, p.text);
      const ctlHere = matches(CONTROL, p.text);
      const first = matches(ORDER_FIRST, p.text);
      const dem = [...matches(DEMAND, p.text), ...matches(MASANGIZ, p.text)];
      // inline: "to‘lovdan keyin admin qilaman"
      const inline = matches(PAY_THEN_INLINE, p.text);
      if (inline.length && ctlHere.some((c) => c.index > inline[0].index)) {
        const c = ctlHere.find((x) => x.index > inline[0].index);
        const pos = p.start + inline[0].index;
        if (isReported(pos)) { reported = true; return; }
        if (isQuestion) { buyerQuestion = true; return; }
        pbc = true;
        ev('PAY_BEFORE_CONTROL', pos, p.start + /** @type {any} */ (c).index + /** @type {any} */ (c)[0].length);
        return;
      }
      // payment first, control later
      if (pay.length && (first.length || dem.length) && !(ctlHere.length && ctlHere[0].index < pay[0].index)) {
        for (const lp of laterParts) {
          if (lp.same && lp.i <= pi) continue;
          if (lp.p.neg) continue;
          const then = matches(ORDER_THEN, lp.p.text);
          const ctl = matches(CONTROL, lp.p.text);
          if (!ctl.length) continue;
          if (!then.length && !(lp.same === false && first.length)) continue;
          const startPos = p.start + Math.min(pay[0].index, first.length ? first[0].index : Infinity, dem.length ? dem[0].index : Infinity);
          if (isReported(startPos)) { reported = true; return; }
          const qHere = isQuestion || (!lp.same && (next?.question || has(QUESTION_WORD, lp.p.text)));
          if (qHere) { buyerQuestion = true; return; }
          pbc = true;
          const lastCtl = ctl[ctl.length - 1];
          ev('PAY_BEFORE_CONTROL', startPos, lp.p.start + lastCtl.index + lastCtl[0].length);
          return;
        }
      }
      // reversed order: control first, then payment → not pbc, but admin ≠ owner
      if (ctlHere.length && first.length && first[0].index < ctlHere[0].index) {
        for (const lp of laterParts) {
          if (lp.same && lp.i <= pi) continue;
          if (matches(ORDER_THEN, lp.p.text).length && matches(PAY_OBJ, lp.p.text).length) { reversed = true; break; }
        }
      }
    });

    // lone advance word ("Avans") → ask, never a verdict
    for (const p of parts) {
      if (p.neg || p.refund || isQuestion) continue;
      if (has(LONE_ADVANCE, p.text) && !has(DEMAND, p.text) && !has(MASANGIZ, p.text)) loneAdvance = true;
    }
    if (isQuestion && has(PAY_OBJ, sentenceText)) buyerQuestion = true;
    if (isWarning && inQuote.length) reported = true;
  });

  // v2.2 two-sentence window: pressure and the advance demand in neighbouring sentences
  // split only by "." or "!" ("Vaqt tugayapti. Oldindan pul yuboring.") count as one urgent advance.
  for (let si = 0; si + 1 < sentences.length; si++) {
    const a = perSentence[si], b = perSentence[si + 1];
    if (!a || !b || a.isQuestion || b.isQuestion) continue;
    if (!['.', '!'].includes(sentences[si].term)) continue;
    for (const [u, d] of [[a.urg, b.demands], [b.urg, a.demands]]) {
      if (!u.length || !d.length) continue;
      urgentAdvance = true;
      for (const x of u) ev('URGENCY', x.start, x.end);
      for (const x of d) ev('ADVANCE_DEMAND', x.start, x.end);
    }
  }

  const merged = mergeEvidence(evidence).map((e) => ({ ...e, quote: original.slice(e.start, e.end) }));
  const channelSale = has(CHANNEL_SALE, norm) && (has(SALE_WORD, norm) || candidates.some((c) => c.kind.startsWith('telegram')));
  const hasChannelRef = candidates.some((c) => c.kind === 'telegram_public' || c.kind === 'telegram_invite' || c.kind === 'web');

  /** @type {Analysis['status']} */
  let status;
  const missing = [];
  let nextAction = 'none';
  let reply = '';
  if (urgentAdvance || pbc) {
    status = 'risk';
    if (pbc || channelSale) {
      if (!hasChannelRef) { missing.push('channel_link'); nextAction = 'enter_link'; } else nextAction = 'check_link';
      reply = 'Avval kanal egaligini qanday o‘tkazishingizni kelishib olaylik. Faqat admin huquqi yetarli emas.';
    } else {
      nextAction = 'ask_seller';
      reply = 'Tovarni ko‘rib, keyin to‘lasam bo‘ladimi?';
    }
  } else if (reversed || reported || buyerQuestion || loneAdvance || channelSale) {
    status = 'need_info';
    nextAction = 'clarify';
    if (reversed) { missing.push('ownership_transfer'); notes.add('admin_not_owner'); reply = 'Kanal egaligi (creator) qachon menga o‘tadi? Faqat admin huquqi yetarli emas.'; }
    else if (reported) { missing.push('speaker'); notes.add('reported_speech'); reply = 'Bu shartni sotuvchining o‘zi talab qildimi? Aniq to‘lov tartibini yozib bering.'; }
    else if (buyerQuestion) { missing.push('seller_terms'); notes.add('question_not_demand'); reply = 'To‘lov qachon va qanday shart bilan bo‘ladi? Tovarni ko‘rib to‘lash mumkinmi?'; }
    else if (loneAdvance) { missing.push('advance_purpose'); notes.add('lone_advance_word'); reply = 'Avans nima uchun va qachon kerak? Tovarni ko‘rib to‘lash mumkinmi?'; }
    else { missing.push('payment_terms'); if (!hasChannelRef) missing.push('channel_link'); notes.add('channel_sale_no_terms'); reply = 'To‘lov va kanal egaligini o‘tkazish tartibini yozib bering.'; }
  } else {
    status = 'no_signals';
    reply = '';
  }

  return {
    version: ANALYSIS_VERSION,
    status,
    urgentAdvance,
    paymentBeforeControl: pbc,
    evidence: merged,
    candidates,
    cards,
    missing,
    nextAction,
    reply,
    notes: [...notes],
  };
}

/** @param {RegExp} re @param {string} s */
function matches(re, s) {
  re.lastIndex = 0;
  return [...s.matchAll(re)].map((m) => Object.assign(m, { index: /** @type {number} */ (m.index) }));
}
/** @param {RegExp} re @param {string} s */
function has(re, s) { re.lastIndex = 0; const r = re.test(s); re.lastIndex = 0; return r; }

/**
 * Sentences split on . ! ? ; newline … (but not "5.5"), parts on , : — –.
 * @param {string} s
 */
function splitSentences(s) {
  /** @type {{start:number,end:number,question:boolean,term:string,parts:{start:number,end:number}[]}[]} */
  const out = [];
  let start = 0;
  const push = (end, question, term = '') => {
    if (s.slice(start, end).trim()) out.push({ start, end, question, term, parts: splitParts(s, start, end) });
  };
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    const isDot = c === '.' && !(/\d/.test(s[i - 1] || '') && /\d/.test(s[i + 1] || ''));
    if (isDot || c === '!' || c === '?' || c === ';' || c === '\n' || c === '…') {
      push(i, c === '?', c);
      start = i + 1;
    }
  }
  push(s.length, false);
  return out;
}
function splitParts(s, a, b) {
  const parts = [];
  let st = a;
  for (let i = a; i < b; i++) {
    const c = s[i];
    const dash = (c === '-' || c === '—' || c === '–') && s[i - 1] === ' ' && s[i + 1] === ' ';
    if (c === ',' || c === ':' || dash) {
      if (s.slice(st, i).trim()) parts.push({ start: st, end: i });
      st = i + 1;
    }
  }
  if (s.slice(st, b).trim()) parts.push({ start: st, end: b });
  return parts;
}
function trimSpan(s, a, b) {
  while (a < b && /[\s"'.,;:!?\-—]/u.test(s[a])) a++;
  while (b > a && /[\s"'.,;:!?\-—]/u.test(s[b - 1])) b--;
  return [a, b];
}
/** Merge overlapping evidence of the same rule; sort by position. */
function mergeEvidence(list) {
  const byRule = new Map();
  for (const e of list) {
    const arr = byRule.get(e.ruleId) || [];
    arr.push(e);
    byRule.set(e.ruleId, arr);
  }
  const out = [];
  for (const arr of byRule.values()) {
    arr.sort((x, y) => x.start - y.start);
    for (const e of arr) {
      const last = out.length && out[out.length - 1].ruleId === e.ruleId ? out[out.length - 1] : null;
      if (last && e.start <= last.end) {
        last.end = Math.max(last.end, e.end);
      } else out.push({ ...e });
    }
  }
  return out.sort((x, y) => x.start - y.start || x.ruleId.localeCompare(y.ruleId));
}


/**
 * Screen mapping used by the frozen channel cases (lab/channel-cases.json):
 * S03 = pay-before-control risk, S19 = urgent advance, ASK = need more info, S17 = no signal.
 * @param {{paymentBeforeControl:boolean|null, urgentAdvance:boolean|null, status:string}} r
 */
export function viewFor(r) {
  if (r.paymentBeforeControl) return 'S03';
  if (r.urgentAdvance) return 'S19';
  if (r.status === 'need_info') return 'ASK';
  return 'S17';
}
