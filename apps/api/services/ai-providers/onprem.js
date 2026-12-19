// @ts-check
/**
 * On-premise AI provider (O‘RQ-547: personal data stays on infrastructure we operate).
 * Any OpenAI-compatible Chat Completions server running inside our network: vLLM, Ollama
 * (/v1), SGLang, llama.cpp server. Configuration from environment only:
 *   CHECKOUT_AI_PROVIDER=onprem
 *   CHECKOUT_AI_BASE_URL=http://10.0.0.5:8000/v1     (required; internal host)
 *   CHECKOUT_AI_MODEL=qwen2.5-7b-instruct            (model ID served by that server)
 *   CHECKOUT_AI_API_KEY=...                           (optional; many internal servers need none)
 *   CHECKOUT_AI_ONPREM_HOSTS=ai.internal,gpu1.corp    (optional extra allowlisted hostnames)
 *   CHECKOUT_AI_ONPREM_FORMAT=json|strict|none        (default json: response_format json_object)
 *
 * The cloud allowlist in hosted.js is untouched: this provider refuses public hosts unless they
 * are named in CHECKOUT_AI_ONPREM_HOSTS, and plain http only to loopback/private addresses.
 * Small models that cannot do strict json_schema answer through a tolerant JSON extractor;
 * whatever comes back is still validated by the same strict schema in the gateway.
 */
import { RESPONSE_SCHEMA, PROMPT_VERSION } from '../../../../packages/ai-contract/contract.js';
import { SYSTEM_PROMPT } from '../../../../prompts/analyse.js';

/** Loopback, RFC 1918 / RFC 4193 private ranges and internal-only DNS suffixes. @param {string} host */
export function isPrivateHost(host) {
  const h = host.replace(/^\[|\]$/g, '').toLowerCase();
  if (h === 'localhost' || h === '::1' || /\.(?:internal|local|lan|corp|intranet|home\.arpa)$/.test(h)) return true;
  const m = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (m) {
    const [a, b] = [Number(m[1]), Number(m[2])];
    return a === 127 || a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
  }
  return /^f[cd][0-9a-f]{2}:/.test(h); // unique local IPv6
}

/**
 * Pull the first complete JSON object out of a model answer: ```json fences, prose around it,
 * trailing commentary. Returns null when there is no parseable object.
 * @param {unknown} content
 */
export function extractJson(content) {
  const s = String(content ?? '').trim();
  if (!s) return null;
  try { const v = JSON.parse(s); return v && typeof v === 'object' ? v : null; } catch { /* fall through */ }
  const fenced = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = fenced ? fenced[1] : s;
  const start = body.indexOf('{');
  if (start < 0) return null;
  let depth = 0; let inStr = false; let esc = false;
  for (let i = start; i < body.length; i++) {
    const c = body[i];
    if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) {
      try { const v = JSON.parse(body.slice(start, i + 1)); return v && typeof v === 'object' ? v : null; } catch { return null; }
    }
  }
  return null;
}

export class OnPremProvider {
  /** @param {{baseUrl:string, model?:string, apiKey?:string, hosts?:string[], format?:string, fetchImpl?:typeof fetch}} opt */
  constructor(opt) {
    if (!opt?.baseUrl) throw new Error('CHECKOUT_AI_BASE_URL yo‘q (on-premise AI server manzili)');
    const base = new URL(opt.baseUrl);
    const allowed = new Set((opt.hosts || []).map((x) => x.trim().toLowerCase()).filter(Boolean));
    const priv = isPrivateHost(base.hostname);
    if (!priv && !allowed.has(base.hostname.toLowerCase())) throw new Error('On-premise AI manzili ichki tarmoqda emas va CHECKOUT_AI_ONPREM_HOSTS ro‘yxatida yo‘q');
    if (base.protocol !== 'https:' && !(base.protocol === 'http:' && priv)) throw new Error('On-premise AI: http faqat ichki (private/loopback) manzilga ruxsat');
    this.id = 'onprem';
    this.local = true; // data stays on infrastructure we operate
    this.model = opt.model || 'local-model';
    this.endpoint = `${base.origin}${base.pathname.replace(/\/$/, '')}/chat/completions`;
    this.key = opt.apiKey || '';
    this.format = ['strict', 'json', 'none'].includes(String(opt.format)) ? String(opt.format) : 'json';
    this.fetch = opt.fetchImpl ?? fetch;
    this.promptVersion = PROMPT_VERSION;
  }

  /** @param {any} req @param {{signal?:AbortSignal, systemPrompt?:string, promptVersion?:string}} [o] */
  async analyse(req, o = {}) {
    /** @type {Record<string, any>} */
    const body = {
      model: this.model,
      temperature: 0,
      max_tokens: 900,
      messages: [
        { role: 'system', content: `${o.systemPrompt ?? SYSTEM_PROMPT}\nReply with ONE JSON object only, matching the schema. No prose, no code fences.` },
        { role: 'user', content: JSON.stringify({ schemaVersion: req.schemaVersion, language: req.language, analysisKind: req.analysisKind, segments: req.segments, knownSignals: req.knownSignals ?? [] }) },
      ],
    };
    if (this.format === 'strict') body.response_format = { type: 'json_schema', json_schema: { name: 'checkout_analysis', strict: true, schema: RESPONSE_SCHEMA } };
    else if (this.format === 'json') body.response_format = { type: 'json_object' };
    const headers = { 'content-type': 'application/json', ...(this.key ? { authorization: `Bearer ${this.key}` } : {}) };
    const r = await this.fetch(this.endpoint, { method: 'POST', signal: o.signal, headers, body: JSON.stringify(body) });
    if (!r.ok) throw Object.assign(new Error(`onprem ${r.status}`), { status: r.status });
    const j = await r.json();
    const msg = j?.choices?.[0]?.message;
    const usage = { input: Number(j?.usage?.prompt_tokens ?? 0), output: Number(j?.usage?.completion_tokens ?? 0) };
    if (msg?.refusal) return { __usage: usage, schemaVersion: '1.0', analysisStatus: 'refused', observations: [], missingInformation: [], suggestedActionIds: [], replyDraft: '', uncertainty: 'high' };
    if (j?.choices?.[0]?.finish_reason === 'length') throw Object.assign(new Error('incomplete'), { status: 0, incomplete: true });
    // null → the gateway's strict validator rejects it → local result stays (graceful fallback)
    const parsed = extractJson(msg?.content);
    if (parsed) Object.defineProperty(parsed, '__usage', { value: usage, enumerable: false });
    return parsed;
  }
}

/** @param {Record<string, string|undefined>} env */
export function onpremFromEnv(env) {
  return new OnPremProvider({
    baseUrl: String(env.CHECKOUT_AI_BASE_URL || ''),
    model: env.CHECKOUT_AI_MODEL,
    apiKey: env.CHECKOUT_AI_API_KEY,
    hosts: String(env.CHECKOUT_AI_ONPREM_HOSTS || '').split(','),
    format: env.CHECKOUT_AI_ONPREM_FORMAT,
  });
}
