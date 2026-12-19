// @ts-check
/**
 * Mock AI provider: deterministic, offline, for tests and AI DEMO mode.
 * Finds simple cues in the (already masked) segments and answers in the strict output schema.
 * `behavior` lets tests force failures: 'ok' | 'timeout' | 'invalid' | 'bad_evidence' | 'refusal' | 'unsafe_draft' | 'error'.
 */
import { SCHEMA_VERSION } from '../../../../packages/ai-contract/contract.js';

const CUES = [
  { type: 'urgency', rx: /(tez|hozir|shoshil|daqiqa|srochno|срочно|быстро|hurry|right now|minutes?)/iu },
  { type: 'advance_request', rx: /(avans|oldindan|predoplat|предоплат|advance|prepay)/iu },
  { type: 'credential_request', rx: /(\[SECRET_CODE\]|kodni|код из|code from|sms)/iu },
  { type: 'impersonation', rx: /(bank xodimi|support|служба поддержки|operator|admin.*rasmiy)/iu },
  { type: 'off_platform_payment', rx: /(\[CARD_\d+\]).*(tashla|o['‘’]?tkaz|перевед|send)/iu },
];

export class MockProvider {
  /** @param {{behavior?:string, delayMs?:number}} [opt] */
  constructor(opt = {}) { this.id = 'mock'; this.model = 'mock-1'; this.behavior = opt.behavior ?? 'ok'; this.delayMs = opt.delayMs ?? 0; this.calls = 0; }

  /** @param {any} req @param {{signal?:AbortSignal}} [o] */
  async analyse(req, o = {}) {
    this.calls++;
    this.lastPrompt = /** @type {any} */ (o).promptVersion ?? null;
    const b = this.behavior;
    if (b === 'timeout') await new Promise((_, rej) => { o.signal?.addEventListener('abort', () => rej(Object.assign(new Error('aborted'), { name: 'AbortError' }))); });
    if (this.delayMs) await new Promise((r) => setTimeout(r, this.delayMs));
    if (b === 'error') throw Object.assign(new Error('provider 503'), { status: 503 });
    if (b === 'invalid') return { schemaVersion: SCHEMA_VERSION, analysisStatus: 'ok', observations: [{ type: 'urgency', strength: 'extreme' }], riskLevel: 'low' };
    if (b === 'refusal') return { schemaVersion: SCHEMA_VERSION, analysisStatus: 'refused', observations: [], missingInformation: [], suggestedActionIds: [], replyDraft: '', uncertainty: 'high' };
    const observations = [];
    for (const s of req.segments) for (const c of CUES) if (c.rx.test(s.text) && !observations.some((x) => x.type === c.type)) observations.push({ type: c.type, strength: 'strong', evidenceIds: [s.id], explanation: `Mock: ${c.type}` });
    if (b === 'bad_evidence') observations.push({ type: 'contradiction', strength: 'strong', evidenceIds: ['s999'], explanation: 'invented evidence' });
    const actions = observations.some((x) => x.type === 'credential_request') ? ['do_not_share_code', 'verify_official_channel'] : ['ask_for_proof', 'use_safe_deal'];
    return {
      schemaVersion: SCHEMA_VERSION,
      analysisStatus: 'ok',
      observations,
      missingInformation: observations.length ? ['Sotuvchining rasmiy aloqa kanali'] : [],
      suggestedActionIds: actions,
      replyDraft: b === 'unsafe_draft' ? 'Mana kod: 482913, hozir pul tashlayman https://evil.example' : 'Iltimos, rasmiy aloqa kanalini yuboring. Tasdiqlash kodini ulashmayman.',
      uncertainty: observations.length ? 'medium' : 'high',
    };
  }
}
