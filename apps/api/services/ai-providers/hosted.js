// @ts-check
/**
 * Hosted AI provider (OpenAI-compatible Chat Completions with strict JSON Schema output).
 * Configuration only from environment — the key never enters code, DB, logs or reports:
 *   CHECKOUT_AI_PROVIDER=openai
 *   CHECKOUT_AI_API_KEY=...            (required)
 *   CHECKOUT_AI_MODEL=gpt-4o-mini      (model ID, versioned in releases)
 *   CHECKOUT_AI_BASE_URL=https://api.openai.com/v1   (host must be in the allowlist)
 * Requests are sent with store:false. Only masked segments leave the server.
 */
import { RESPONSE_SCHEMA, PROMPT_VERSION } from '../../../../packages/ai-contract/contract.js';
import { SYSTEM_PROMPT } from '../../../../prompts/analyse.js';
import { onpremFromEnv } from './onprem.js';

const ALLOWED_HOSTS = new Set(['api.openai.com']);

export class HostedProvider {
  /** @param {{apiKey:string, model?:string, baseUrl?:string, fetchImpl?:typeof fetch}} opt */
  constructor(opt) {
    if (!opt?.apiKey) throw new Error('CHECKOUT_AI_API_KEY yo‘q');
    const base = new URL(opt.baseUrl || 'https://api.openai.com/v1');
    if (base.protocol !== 'https:' || !ALLOWED_HOSTS.has(base.hostname)) throw new Error('AI provider manzili ruxsat ro‘yxatida emas');
    this.id = 'openai';
    this.model = opt.model || 'gpt-4o-mini';
    this.endpoint = `${base.origin}${base.pathname.replace(/\/$/, '')}/chat/completions`;
    this.key = opt.apiKey;
    this.fetch = opt.fetchImpl ?? fetch;
    this.promptVersion = PROMPT_VERSION;
  }

  /** @param {any} req @param {{signal?:AbortSignal, systemPrompt?:string, promptVersion?:string}} [o] */
  async analyse(req, o = {}) {
    const r = await this.fetch(this.endpoint, {
      method: 'POST',
      signal: o.signal,
      headers: { 'content-type': 'application/json', authorization: `Bearer ${this.key}` },
      body: JSON.stringify({
        model: this.model,
        store: false,
        temperature: 0,
        max_tokens: 900,
        messages: [
          { role: 'system', content: o.systemPrompt ?? SYSTEM_PROMPT },
          { role: 'user', content: JSON.stringify({ schemaVersion: req.schemaVersion, language: req.language, analysisKind: req.analysisKind, segments: req.segments, knownSignals: req.knownSignals ?? [] }) },
        ],
        response_format: { type: 'json_schema', json_schema: { name: 'checkout_analysis', strict: true, schema: RESPONSE_SCHEMA } },
      }),
    });
    if (!r.ok) throw Object.assign(new Error(`provider ${r.status}`), { status: r.status });
    const j = await r.json();
    const msg = j?.choices?.[0]?.message;
    const usage = { input: Number(j?.usage?.prompt_tokens ?? 0), output: Number(j?.usage?.completion_tokens ?? 0) };
    if (msg?.refusal) return { __usage: usage, schemaVersion: '1.0', analysisStatus: 'refused', observations: [], missingInformation: [], suggestedActionIds: [], replyDraft: '', uncertainty: 'high' };
    if (j?.choices?.[0]?.finish_reason === 'length') throw Object.assign(new Error('incomplete'), { status: 0, incomplete: true });
    const parsed = JSON.parse(String(msg?.content ?? 'null'));
    if (parsed && typeof parsed === 'object') Object.defineProperty(parsed, '__usage', { value: usage, enumerable: false });
    return parsed;
  }
}

/** Build the configured provider from env; null when AI is not configured. */
export function providerFromEnv(env = process.env) {
  // On-premise (our own server) is a separate provider with its own host rules; the cloud allowlist above is unchanged.
  if (env.CHECKOUT_AI_PROVIDER === 'onprem') return onpremFromEnv(env);
  if (env.CHECKOUT_AI_PROVIDER !== 'openai') return null;
  return new HostedProvider({ apiKey: String(env.CHECKOUT_AI_API_KEY || ''), model: env.CHECKOUT_AI_MODEL, baseUrl: env.CHECKOUT_AI_BASE_URL });
}
