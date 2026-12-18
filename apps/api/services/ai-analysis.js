// @ts-check
/**
 * AI Gateway (TECHNICAL-SPEC I §4, §5.3, §5.5). Orchestrates one AI call:
 *   consent for this request → server re-check of masking (any residual secret → no egress)
 *   → kill switch / circuit breaker / quotas → provider with deadline and one retry
 *   → strict schema + evidence-ID validation → safe draft or local template → metadata-only audit.
 * The gateway never sees raw images, never stores prompts or answers, and gives the model
 * no authority over money, operators or outgoing messages.
 */
import { createHash } from 'node:crypto';
import { AppError } from '../engine.js';
import { validateRequest, validateResponse, SCHEMA_VERSION, PROMPT_VERSION, LOCAL_REPLY } from '../../../packages/ai-contract/contract.js';

export const AI_DEFAULTS = Object.freeze({ enabled: true, timeoutMs: 10_000, userDailyLimit: 30, anonDailyLimit: 5, globalDailyLimit: 2000, breakerFailures: 5, breakerCooldownMs: 60_000 });
const DAY = 24 * 3600_000;

export class AiAnalysis {
  /**
   * @param {import('node:sqlite').DatabaseSync} db
   * @param {{provider?:any, now?:()=>number, log?:(e:object)=>void}} [opt]
   */
  constructor(db, opt = {}) {
    this.db = db;
    this.provider = opt.provider ?? null;
    this.now = opt.now ?? Date.now;
    this.log = opt.log ?? (() => {});
    this.failures = 0;
    this.openUntil = 0;
  }

  /** Current config: last saved version merged over defaults. */
  config() {
    const r = /** @type {any} */ (this.db.prepare('SELECT config FROM model_config_versions ORDER BY id DESC LIMIT 1').get());
    return { ...AI_DEFAULTS, ...(r ? JSON.parse(String(r.config)) : {}) };
  }

  /** @param {string} adminId @param {any} b */
  saveConfig(adminId, b) {
    const cur = this.config();
    const next = { ...cur };
    if (b?.enabled !== undefined) next.enabled = b.enabled === true;
    for (const k of ['timeoutMs', 'userDailyLimit', 'anonDailyLimit', 'globalDailyLimit']) {
      if (b?.[k] === undefined) continue;
      const n = Number(b[k]);
      const max = k === 'timeoutMs' ? 30_000 : 100_000;
      const min = k === 'timeoutMs' ? 1000 : 0;
      if (!Number.isInteger(n) || n < min || n > max) throw new AppError(422, 'ai_config_invalid', k);
      next[k] = n;
    }
    const keep = Object.fromEntries(Object.entries(next).filter(([k]) => k in AI_DEFAULTS));
    this.db.prepare('INSERT INTO model_config_versions (config, createdBy, createdAt) VALUES (?,?,?)').run(JSON.stringify(keep), adminId, this.now());
    return this.config();
  }

  /** Roll back to the previous saved version. @param {string} adminId */
  rollback(adminId) {
    const rows = /** @type {any[]} */ (this.db.prepare('SELECT id, config FROM model_config_versions ORDER BY id DESC LIMIT 2').all());
    if (rows.length < 2) throw new AppError(409, 'ai_no_previous', 'rollback');
    this.db.prepare('INSERT INTO model_config_versions (config, createdBy, createdAt) VALUES (?,?,?)').run(String(rows[1].config), adminId, this.now());
    return this.config();
  }

  /** Public status: no secrets. */
  status() {
    const c = this.config();
    const available = !!this.provider && c.enabled && this.now() >= this.openUntil;
    return {
      available,
      mode: !this.provider ? 'local' : this.provider.id === 'mock' ? 'demo' : 'assist',
      onPremise: !!this.provider?.local,
      consentMode: this.provider?.local ? 'standing' : 'per_request',
      provider: this.provider ? this.provider.id : null,
      model: this.provider ? this.provider.model : null,
      promptVersion: PROMPT_VERSION,
      reason: !this.provider ? 'not_configured' : !c.enabled ? 'disabled' : this.now() < this.openUntil ? 'temporarily_unavailable' : null,
    };
  }

  /** Aggregate metrics (admin). No bodies. */
  metrics(sinceMs = 7 * DAY) {
    const since = this.now() - sinceMs;
    const rows = /** @type {any[]} */ (this.db.prepare('SELECT status, COUNT(*) AS n, AVG(ms) AS ms, SUM(rejected) AS rej, SUM(tokensIn) AS ti, SUM(tokensOut) AS tout FROM ai_runs WHERE at >= ? GROUP BY status').all(since));
    return rows.map((r) => ({ status: String(r.status), count: Number(r.n), avgMs: Math.round(Number(r.ms || 0)), rejectedObservations: Number(r.rej || 0), tokensIn: Number(r.ti || 0), tokensOut: Number(r.tout || 0) }));
  }

  /** @param {string} actor */
  usedToday(actor) {
    const since = this.now() - DAY;
    const mine = Number(/** @type {any} */ (this.db.prepare("SELECT COUNT(*) AS n FROM ai_runs WHERE actor = ? AND at >= ? AND status <> 'blocked'").get(actor, since)).n);
    const all = Number(/** @type {any} */ (this.db.prepare("SELECT COUNT(*) AS n FROM ai_runs WHERE at >= ? AND status <> 'blocked'").get(since)).n);
    return { mine, all };
  }

  /**
   * @param {any} body {consent:true, request:{schemaVersion, language, analysisKind, segments, knownSignals}}
   * @param {{userId?:string|null, ip?:string, standing?:boolean}} who
   */
  async analyse(body, who) {
    // Consent: an external cloud provider needs explicit consent for THIS request (MVP-008, unchanged).
    // Our own on-premise server may run on the standing Privacy Center switch ("standing"), with no popup.
    const standing = body?.consent === 'standing' && !!this.provider?.local && who.standing !== false;
    if (body?.consent !== true && !standing) throw new AppError(422, 'ai_consent_required', 'consent');
    const req = body?.request;
    const errors = validateRequest(req);
    const secret = errors.filter((e) => e.includes('.secret:'));
    if (secret.length) {
      this.record(who, 'blocked', 0, 0);
      throw new AppError(422, 'ai_residual_secret', 'Matnda maxfiy qiymat qoldi. Uni tahrirlang — AI’ga hech narsa yuborilmadi.');
    }
    if (errors.length) throw new AppError(422, 'ai_request_invalid', errors[0]);
    const lang = /** @type {'uz'|'ru'|'en'} */ (req.language);
    const st = this.status();
    if (!st.available) return this.unavailable(st.reason || 'unavailable', lang);

    const c = this.config();
    const actor = this.actorKey(who);
    const used = this.usedToday(actor);
    const lim = who.userId ? c.userDailyLimit : c.anonDailyLimit;
    if (used.mine >= lim || used.all >= c.globalDailyLimit) {
      const e = new AppError(429, 'ai_quota', 'AI kunlik limiti tugadi. Lokal natija amal qiladi.');
      /** @type {any} */ (e).retryAfter = 3600;
      throw e;
    }

    const clean = { schemaVersion: SCHEMA_VERSION, language: lang, analysisKind: String(req.analysisKind || 'message').slice(0, 20), segments: req.segments.map((/** @type {any} */ s) => ({ id: s.id, speaker: ['buyer', 'seller', 'unknown'].includes(s.speaker) ? s.speaker : 'unknown', text: s.text })), knownSignals: (req.knownSignals || []).slice(0, 30).map((/** @type {any} */ k) => ({ id: String(k?.id || '').slice(0, 40), evidenceIds: Array.isArray(k?.evidenceIds) ? k.evidenceIds.slice(0, 10).map(String) : [], source: 'rules' })) };
    const t0 = this.now();
    let raw; let lastErr = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      try { raw = await this.callWithDeadline(clean, c.timeoutMs); lastErr = null; break; } catch (e) {
        lastErr = e;
        const retryable = /** @type {any} */ (e).name === 'AbortError' || Number(/** @type {any} */ (e).status) >= 500 || /** @type {any} */ (e).incomplete;
        if (!retryable) break;
      }
    }
    const ms = this.now() - t0;
    if (lastErr) {
      this.fail();
      this.record(who, /** @type {any} */ (lastErr).name === 'AbortError' ? 'timeout' : 'error', ms, 0);
      return this.unavailable(/** @type {any} */ (lastErr).name === 'AbortError' ? 'timeout' : 'provider_error', lang);
    }
    const usage = raw?.__usage || { input: 0, output: 0 };
    if (raw?.analysisStatus === 'refused') { this.ok(); this.record(who, 'refused', ms, 0, usage); return this.unavailable('refused', lang); }
    const v = validateResponse(raw, clean, lang);
    if (!v.ok) {
      this.fail();
      this.record(who, 'invalid', ms, 0, usage);
      this.log({ level: 'warn', event: 'ai_schema_rejected', errors: v.errors.slice(0, 5) });
      return this.unavailable('invalid_response', lang, 'partial');
    }
    this.ok();
    this.record(who, v.value?.analysisStatus === 'partial' ? 'partial' : 'ok', ms, v.rejected, usage);
    return { status: v.value?.analysisStatus === 'partial' ? 'partial' : 'ok', provider: this.provider.id, model: this.provider.model, promptVersion: PROMPT_VERSION, rejectedObservations: v.rejected, draftReplaced: !!v.draftRejected, ms, result: v.value };
  }

  /** @param {any} req @param {number} ms */
  async callWithDeadline(req, ms) {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), ms);
    try { return await this.provider.analyse(req, { signal: ac.signal }); } finally { clearTimeout(timer); }
  }

  /** @param {string} reason @param {'uz'|'ru'|'en'} lang @param {'unavailable'|'partial'} [status] */
  unavailable(reason, lang, status = 'unavailable') {
    return { status, reason, provider: this.provider?.id ?? null, model: this.provider?.model ?? null, promptVersion: PROMPT_VERSION, result: { observations: [], missingInformation: [], suggestedActionIds: ['verify_official_channel', 'use_safe_deal'], replyDraft: LOCAL_REPLY[lang], uncertainty: 'high' } };
  }

  fail() { this.failures++; if (this.failures >= this.config().breakerFailures) { this.openUntil = this.now() + this.config().breakerCooldownMs; this.failures = 0; } }
  ok() { this.failures = 0; }

  /** @param {{userId?:string|null, ip?:string}} who */
  actorKey(who) { return who.userId ? `u:${who.userId}` : `ip:${createHash('sha256').update('checkout-ai:' + String(who.ip || '')).digest('hex').slice(0, 24)}`; }

  /** @param {{userId?:string|null, ip?:string}} who @param {string} status @param {number} ms @param {number} rejected @param {{input:number, output:number}} [usage] */
  record(who, status, ms, rejected, usage = { input: 0, output: 0 }) {
    this.db.prepare('INSERT INTO ai_runs (actor, provider, model, promptVersion, status, ms, rejected, tokensIn, tokensOut, at) VALUES (?,?,?,?,?,?,?,?,?,?)')
      .run(this.actorKey(who), this.provider?.id ?? 'none', this.provider?.model ?? 'none', PROMPT_VERSION, status, Math.round(ms), rejected, usage.input || 0, usage.output || 0, this.now());
  }
}
