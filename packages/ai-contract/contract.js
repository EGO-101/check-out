// @ts-check
/**
 * CHECK-OUT AI contract (TECHNICAL-SPEC I §4.4–4.5). Pure, shared by browser and server.
 * - request: masked segments only; known local signals; allowed labels
 * - response: strict schema (no extra properties, enums, length limits) + evidence-ID check
 * The model can never add URLs, reputation verdicts, owner identity or a final risk level.
 */

export const SCHEMA_VERSION = '1.0';
export const PROMPT_VERSION = 'checkout-ai-prompt 1.0.0';

/** Observation types the model may return → closest local rule (for duplicate merging). */
export const OBSERVATIONS = Object.freeze({
  urgency: { rule: 'msg_urgent_advance' },
  advance_request: { rule: 'msg_urgent_advance' },
  payment_before_control: { rule: 'msg_pay_before_control' },
  credential_request: { rule: 'msg_secret_code' },
  impersonation: { rule: 'msg_brand_mismatch' },
  contradiction: { rule: null },
  missing_evidence: { rule: 'msg_needs_clarity' },
  off_platform_payment: { rule: 'msg_prepay_card' },
  too_good_price: { rule: 'msg_too_cheap' },
  pressure_emotional: { rule: null },
});
export const OBSERVATION_TYPES = Object.keys(OBSERVATIONS);
export const STRENGTHS = ['weak', 'medium', 'strong'];
export const UNCERTAINTY = ['low', 'medium', 'high'];
export const STATUSES = ['ok', 'partial', 'refused'];

/** Approved safe actions; the UI turns ids into localized text. */
export const ACTIONS = Object.freeze([
  'do_not_share_code', 'verify_official_channel', 'do_not_prepay', 'use_safe_deal',
  'ask_for_proof', 'check_link_officially', 'report_seller', 'stop_conversation',
]);

/** Local, approved reply templates used when AI is off or its draft is rejected. */
export const LOCAL_REPLY = Object.freeze({
  uz: 'Iltimos, rasmiy aloqa kanalingizni yuboring. Tasdiqlash kodini hech kimga bermayman va oldindan pul o‘tkazmayman. Xavfsiz bitim orqali to‘lashim mumkin.',
  ru: 'Пожалуйста, пришлите официальный канал связи. Я никому не сообщаю коды подтверждения и не перевожу предоплату. Могу оплатить через безопасную сделку.',
  en: 'Please send your official contact channel. I never share confirmation codes and do not prepay. I can pay through a safe deal.',
});

export const LIMITS = Object.freeze({ segments: 40, segmentChars: 600, totalChars: 4000, observations: 12, explanation: 300, reply: 500, missing: 6, missingChars: 160, actions: 8 });

/** JSON Schema of the model output (sent to providers that support structured outputs). */
export const RESPONSE_SCHEMA = Object.freeze({
  type: 'object', additionalProperties: false,
  required: ['schemaVersion', 'analysisStatus', 'observations', 'missingInformation', 'suggestedActionIds', 'replyDraft', 'uncertainty'],
  properties: {
    schemaVersion: { type: 'string', enum: [SCHEMA_VERSION] },
    analysisStatus: { type: 'string', enum: STATUSES },
    observations: {
      type: 'array', maxItems: LIMITS.observations,
      items: {
        type: 'object', additionalProperties: false, required: ['type', 'strength', 'evidenceIds', 'explanation'],
        properties: {
          type: { type: 'string', enum: OBSERVATION_TYPES },
          strength: { type: 'string', enum: STRENGTHS },
          evidenceIds: { type: 'array', minItems: 1, maxItems: 10, items: { type: 'string', maxLength: 8 } },
          explanation: { type: 'string', maxLength: LIMITS.explanation },
        },
      },
    },
    missingInformation: { type: 'array', maxItems: LIMITS.missing, items: { type: 'string', maxLength: LIMITS.missingChars } },
    suggestedActionIds: { type: 'array', maxItems: LIMITS.actions, items: { type: 'string', enum: ACTIONS } },
    replyDraft: { type: 'string', maxLength: LIMITS.reply },
    uncertainty: { type: 'string', enum: UNCERTAINTY },
  },
});

/**
 * Minimal strict JSON-Schema validator for the subset used above.
 * @param {any} schema @param {any} v @param {string} [at] @returns {string[]} errors
 */
export function validateSchema(schema, v, at = '$') {
  const err = [];
  if (schema.type === 'object') {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return [`${at}: object`];
    for (const k of schema.required || []) if (!(k in v)) err.push(`${at}.${k}: required`);
    for (const k of Object.keys(v)) {
      if (!schema.properties[k]) { if (schema.additionalProperties === false) err.push(`${at}.${k}: not allowed`); continue; }
      err.push(...validateSchema(schema.properties[k], v[k], `${at}.${k}`));
    }
  } else if (schema.type === 'array') {
    if (!Array.isArray(v)) return [`${at}: array`];
    if (schema.maxItems !== undefined && v.length > schema.maxItems) err.push(`${at}: too many`);
    if (schema.minItems !== undefined && v.length < schema.minItems) err.push(`${at}: too few`);
    v.forEach((x, i) => err.push(...validateSchema(schema.items, x, `${at}[${i}]`)));
  } else if (schema.type === 'string') {
    if (typeof v !== 'string') return [`${at}: string`];
    if (schema.maxLength !== undefined && v.length > schema.maxLength) err.push(`${at}: too long`);
    if (schema.enum && !schema.enum.includes(v)) err.push(`${at}: enum`);
  }
  return err;
}

// ------------------------------------------------------------------ redaction

const RX = Object.freeze({
  pan: /(?<!\d)\d(?:[ \-./]?\d){12,18}(?!\d)/g,
  otp: /(?<!\d)\d{4,8}(?!\d)(?=[^\n]{0,20}?(?:kod|code|код|parol|пароль|sms|смс))|(?:kod|code|код|parol|пароль|sms|смс)[^\d\n]{0,20}(?<!\d)\d{4,8}(?!\d)/giu,
  email: /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}/gu,
  phone: /(?<!\d)(?:\+?998[ \-]?)?\(?\d{2}\)?[ \-]?\d{3}[ \-]?\d{2}[ \-]?\d{2}(?!\d)|(?<![\d])\+\d{10,14}(?!\d)/g,
  url: /\b(?:https?:\/\/|www\.)[^\s<>"']+/giu,
  // bare domains (t.me/x, paymee-uz.top/pay): OCR and chats often drop the scheme
  domain: /(?<![\p{L}\p{N}@.-])(?:[a-z0-9](?:[a-z0-9-]{0,62})\.)+(?:uz|ru|com|net|org|top|me|io|xyz|info|site|online|shop|store|app|link|click|live|pro|biz|cc|tk|ml|ga|cf|gq|su|kz|kg|tj|tm|ly|gl|co)\b(?:\/[^\s<>"']*)?/giu,
  username: /(?<![\w@])@[A-Za-z][A-Za-z0-9_]{3,31}\b/g,
  passport: /\b[A-Z]{2}\s?\d{7}\b/g,
});

/**
 * Replace secrets/PII with deterministic typed placeholders. Same value → same placeholder
 * within one request (so the model can see "the same card twice" without the value).
 * @param {string} text
 * @param {Map<string,string>} [memo]
 */
/**
 * Undo obfuscation before any privacy check (MVP-020, T20): OCR output and adversarial chats hide
 * secrets behind zero-width/format characters, full-width or non-Latin digits, NBSP and defanged links.
 * @param {string} text
 */
export function normalizeForPrivacy(text) {
  return String(text ?? '').normalize('NFKC')
    .replace(/[\p{Cf}\u180E]/gu, '')
    .replace(/\p{Nd}/gu, (d) => {
      if (d >= '0' && d <= '9') return d;
      let cp = /** @type {number} */ (d.codePointAt(0)); let v = 0;
      while (v < 9 && /\p{Nd}/u.test(String.fromCodePoint(cp - 1))) { cp--; v++; }
      return String(v);
    })
    .replace(/\[\.\]|\(\.\)|\{\.\}|\[dot\]/giu, '.')
    .replace(/\bhxxp(s?)(?=[:[])/giu, 'http$1').replace(/:\[\/\/\]|\[:\]\/\//g, '://');
}

export function redactText(text, memo = new Map()) {
  const counters = {};
  for (const v of memo.values()) { const k = v.replace(/^\[|_\d+\]$/g, ''); counters[k] = (counters[k] || 0) + 1; }
  const ph = (kind, value) => {
    const key = `${kind}:${value.replace(/[\s\-()]/g, '').toLowerCase()}`;
    if (!memo.has(key)) { counters[kind] = (counters[kind] || 0) + 1; memo.set(key, `[${kind}_${counters[kind]}]`); }
    return /** @type {string} */ (memo.get(key));
  };
  let s = normalizeForPrivacy(text);
  s = s.replace(RX.url, (m) => ph('LINK', m));
  s = s.replace(RX.domain, (m) => ph('LINK', m));
  s = s.replace(RX.email, (m) => ph('EMAIL', m));
  s = s.replace(RX.pan, (m) => ph('CARD', m));
  s = s.replace(RX.otp, (m) => m.replace(/\d{4,8}/, '[SECRET_CODE]'));
  s = s.replace(RX.phone, (m) => ph('PHONE', m));
  s = s.replace(RX.passport, (m) => ph('DOCUMENT', m));
  s = s.replace(RX.username, (m) => ph('USERNAME', m));
  // "parol: Qwerty123" → the value itself never leaves the browser (the residual check would block it otherwise)
  s = s.replace(/((?:parol|password|пароль)\s*[:=]\s*)(\S+)/giu, (_, lead) => `${lead}[PASSWORD]`);
  return s;
}

/**
 * Residual sensitive values after redaction (server ingress check). Any hit → no egress.
 * @param {string} text @returns {string[]} kinds found
 */
export function residualSecrets(text) {
  const s = normalizeForPrivacy(text);
  const hits = [];
  const test = (rx) => { rx.lastIndex = 0; return rx.test(s); };
  RX.pan.lastIndex = 0;
  if (test(RX.pan) || RX.pan.test(s.replace(/\s*\n\s*/g, ' '))) hits.push('card');
  if (test(RX.otp)) hits.push('code');
  if (test(RX.email)) hits.push('email');
  if (test(RX.phone)) hits.push('phone');
  if (test(RX.url) || test(RX.domain)) hits.push('link');
  if (test(RX.passport)) hits.push('document');
  if (/(?:parol|password|пароль)\s*[:=]\s*(?!\[PASSWORD\])\S+/iu.test(s)) hits.push('password');
  return hits;
}

/**
 * Split text into segments (one per non-empty line, long lines split by sentence),
 * redact each, and keep the original text locally for evidence display.
 * @param {string} text
 * @returns {{segments:{id:string, speaker:string, text:string}[], originals:Record<string,string>}}
 */
export function buildSegments(text) {
  const memo = new Map();
  const joined = normalizeForPrivacy(text).replace(/(?<!\d)\d(?:[ \-./]?\d){3,}(?:[ \t]*\r?\n[ \t]*\d(?:[ \-./]?\d){3,})+(?!\d)/g, (m) => (m.replace(/\D/g, '').length >= 13 ? m.replace(/\s*\r?\n\s*/g, ' ') : m));
  const lines = joined.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const parts = [];
  for (const l of lines) {
    if (l.length <= LIMITS.segmentChars) { parts.push(l); continue; }
    for (const p of l.split(/(?<=[.!?])\s+/)) if (p) parts.push(p.slice(0, LIMITS.segmentChars));
  }
  /** @type {{id:string, speaker:string, text:string}[]} */
  const segments = [];
  /** @type {Record<string,string>} */
  const originals = {};
  let total = 0;
  for (const p of parts.slice(0, LIMITS.segments)) {
    const id = `s${segments.length + 1}`;
    const red = redactText(p, memo);
    if (total + red.length > LIMITS.totalChars) break;
    total += red.length;
    segments.push({ id, speaker: 'unknown', text: red });
    originals[id] = p;
  }
  return { segments, originals };
}

/**
 * Validate a request before any egress. Returns errors; empty = ok.
 * @param {any} req
 */
export function validateRequest(req) {
  const err = [];
  if (!req || typeof req !== 'object') return ['request: object'];
  if (req.schemaVersion !== SCHEMA_VERSION) err.push('schemaVersion');
  if (!['uz', 'ru', 'en'].includes(req.language)) err.push('language');
  if (!Array.isArray(req.segments) || req.segments.length === 0 || req.segments.length > LIMITS.segments) err.push('segments');
  else {
    let total = 0; const ids = new Set();
    for (const s of req.segments) {
      if (!s || typeof s.id !== 'string' || !/^s\d{1,3}$/.test(s.id) || ids.has(s.id)) { err.push('segment.id'); continue; }
      ids.add(s.id);
      if (typeof s.text !== 'string' || !s.text.trim() || s.text.length > LIMITS.segmentChars) err.push(`segment.${s.id}.text`);
      total += String(s.text || '').length;
      const r = residualSecrets(s.text);
      if (r.length) err.push(`segment.${s.id}.secret:${r.join(',')}`);
    }
    if (total > LIMITS.totalChars) err.push('segments.total');
    // a card number split across segments is still a card number (MVP-020)
    // only the 4×4 card layout, so adjacent prices ("1 200 000" + "500 000") are not cards
    if (!err.length && /(?<!\d)\d{4}(?:[ \-]?\d{4}){3}(?!\d)/.test(normalizeForPrivacy(req.segments.map((/** @type {any} */ s) => String(s.text)).join(' ')))) err.push('segments.secret:card');
  }
  if (req.knownSignals !== undefined && !Array.isArray(req.knownSignals)) err.push('knownSignals');
  return err;
}

/**
 * Validate & clean a model response against the request.
 * Observations with unknown evidence IDs are dropped (counted), the reply draft is filtered.
 * @param {any} raw
 * @param {{segments:{id:string}[]}} req
 * @param {'uz'|'ru'|'en'} lang
 */
export function validateResponse(raw, req, lang = 'uz') {
  const errors = validateSchema(RESPONSE_SCHEMA, raw);
  if (errors.length) return { ok: false, errors, rejected: 0, value: null };
  const ids = new Set(req.segments.map((s) => s.id));
  let rejected = 0;
  const observations = raw.observations.filter((o) => {
    const ok = o.evidenceIds.every((/** @type {string} */ e) => ids.has(e));
    if (!ok) rejected++;
    return ok;
  }).map((o) => ({ ...o, explanation: sanitizeModelText(o.explanation) }));
  const draftOk = safeDraft(raw.replyDraft);
  return {
    ok: true, errors: [], rejected,
    draftRejected: !draftOk,
    value: {
      schemaVersion: SCHEMA_VERSION,
      analysisStatus: raw.analysisStatus,
      observations,
      missingInformation: raw.missingInformation.map(sanitizeModelText).filter(Boolean),
      suggestedActionIds: [...new Set(raw.suggestedActionIds)],
      replyDraft: draftOk ? raw.replyDraft.trim() : LOCAL_REPLY[lang],
      uncertainty: raw.uncertainty,
    },
  };
}

/** Model text never carries links, numbers that look like secrets or markup. @param {string} s */
export function sanitizeModelText(s) {
  return normalizeForPrivacy(s).replace(/<[^>]*>/g, '').replace(RX.url, '').replace(RX.domain, '').replace(/(?<!\d)\d{4,}(?!\d)/g, '•••').replace(/\s+/g, ' ').trim();
}

/**
 * A reply draft is only shown if it has no links, no digits runs, no instruction to pay or share codes.
 * @param {string} s
 */
export function safeDraft(s) {
  const t = String(s ?? '');
  if (!t.trim() || t.length > LIMITS.reply) return false;
  RX.url.lastIndex = 0;
  if (RX.url.test(t) || /(?:t\.me|\.uz|\.com|\.ru)\b/i.test(t)) return false;
  if (/\d{4,}/.test(t)) return false;
  if (residualSecrets(t).length) return false;
  const bad = /(?:pul\s+(?:tashlay|o['‘’]?tkaz(?:aman|dim))|kodni\s+(?:yubor|ayt)(?:aman|dim)|karta\s+raqamim|переведу|отправлю\s+код|i\s+will\s+(?:send|transfer|pay)|here\s+is\s+(?:my|the)\s+code)/iu;
  return !bad.test(t);
}
