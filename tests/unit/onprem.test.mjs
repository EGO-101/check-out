// Stage 1B: on-premise AI provider (O‘RQ-547). A fake OpenAI-compatible server in-process stands in
// for vLLM / Ollama; nothing leaves the machine. The three fixed rules are re-checked here:
// no-downgrade + AI-only cap, masking before egress, graceful fallback.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { tempDir } from './helpers.mjs';
import { startServer } from '../../apps/api/server.js';
import { OnPremProvider, extractJson, isPrivateHost, onpremFromEnv } from '../../apps/api/services/ai-providers/onprem.js';
import { providerFromEnv } from '../../apps/api/services/ai-providers/hosted.js';
import { buildSegments } from '../../packages/ai-contract/contract.js';

const GOOD = { schemaVersion: '1.0', analysisStatus: 'ok', observations: [{ type: 'urgency', strength: 'strong', evidenceIds: ['s1'], explanation: 'shoshiltirish' }], missingInformation: [], suggestedActionIds: ['verify_official_channel'], replyDraft: 'Tovarni ko‘rib, keyin to‘lasam bo‘ladimi?', uncertainty: 'low' };

/** fake on-prem server: records requests, answers in the chosen style */
function fakeServer() {
  const calls = [];
  let style = 'fenced';
  const f = async (url, init) => {
    const body = JSON.parse(init.body);
    calls.push({ url, body, headers: init.headers });
    if (style === 'down') throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } });
    if (style === 'busy') return { ok: false, status: 503, json: async () => ({}) };
    const content = style === 'fenced' ? `Mana javob:\n\`\`\`json\n${JSON.stringify(GOOD)}\n\`\`\`\nTayyor.` : style === 'garbage' ? 'Kechirasiz, tushunmadim.' : JSON.stringify(GOOD);
    return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content }, finish_reason: 'stop' }], usage: { prompt_tokens: 120, completion_tokens: 60 } }) };
  };
  return { f, calls, set: (s) => { style = s; } };
}

test('[ONPREM-1] host rules: private/loopback or explicitly allowlisted only; http only inside the network', () => {
  for (const h of ['localhost', '127.0.0.1', '10.2.3.4', '172.20.1.1', '192.168.1.10', 'gpu.internal', 'ai.corp', '[::1]', 'fd12:3456::1']) assert.ok(isPrivateHost(h), h);
  for (const h of ['8.8.8.8', '172.32.0.1', 'api.openai.com', 'example.com']) assert.ok(!isPrivateHost(h), h);
  assert.ok(new OnPremProvider({ baseUrl: 'http://10.0.0.5:8000/v1' }));
  assert.ok(new OnPremProvider({ baseUrl: 'https://llm.paradox.example/v1', hosts: ['llm.paradox.example'] }));
  assert.throws(() => new OnPremProvider({ baseUrl: 'https://llm.paradox.example/v1' }), /ichki tarmoqda emas/);
  assert.throws(() => new OnPremProvider({ baseUrl: 'http://llm.paradox.example/v1', hosts: ['llm.paradox.example'] }), /http faqat ichki/);
  assert.throws(() => new OnPremProvider({ baseUrl: '' }), /CHECKOUT_AI_BASE_URL/);
  // env wiring; the cloud provider still refuses non-allowlisted hosts
  const p = providerFromEnv({ CHECKOUT_AI_PROVIDER: 'onprem', CHECKOUT_AI_BASE_URL: 'http://127.0.0.1:11434/v1', CHECKOUT_AI_MODEL: 'qwen2.5:7b' });
  assert.equal(p.id, 'onprem'); assert.equal(p.local, true); assert.equal(p.model, 'qwen2.5:7b');
  assert.throws(() => providerFromEnv({ CHECKOUT_AI_PROVIDER: 'openai', CHECKOUT_AI_API_KEY: 'x', CHECKOUT_AI_BASE_URL: 'https://10.0.0.5/v1' }), /ruxsat ro‘yxatida emas/);
  assert.equal(onpremFromEnv({ CHECKOUT_AI_BASE_URL: 'http://10.0.0.5/v1', CHECKOUT_AI_ONPREM_FORMAT: 'strict' }).format, 'strict');
});

test('[ONPREM-2] JSON fallback parser for small models (fences, prose, nested strings)', () => {
  assert.deepEqual(extractJson(JSON.stringify(GOOD)), GOOD);
  assert.deepEqual(extractJson('Javob:\n```json\n' + JSON.stringify(GOOD) + '\n```'), GOOD);
  assert.deepEqual(extractJson('Natija: {"a": "qavs } ichida", "b": {"c": 1}} oxiri'), { a: 'qavs } ichida', b: { c: 1 } });
  assert.equal(extractJson('json yo‘q'), null);
  assert.equal(extractJson('{buzilgan'), null);
});

test('[ONPREM-3] request shape: no key needed, json_object by default, strict schema on request', async () => {
  const s = fakeServer(); s.set('plain');
  const p = new OnPremProvider({ baseUrl: 'http://10.0.0.5:8000/v1', model: 'm', fetchImpl: s.f });
  const out = await p.analyse({ schemaVersion: '1.0', language: 'uz', analysisKind: 'message', segments: [{ id: 's1', text: 'Hozir avans tashlang' }] });
  assert.equal(out.analysisStatus, 'ok');
  assert.equal(s.calls[0].url, 'http://10.0.0.5:8000/v1/chat/completions');
  assert.deepEqual(s.calls[0].body.response_format, { type: 'json_object' });
  assert.ok(!('authorization' in s.calls[0].headers));
  const p2 = new OnPremProvider({ baseUrl: 'http://10.0.0.5:8000/v1', apiKey: 'k', format: 'strict', fetchImpl: s.f });
  await p2.analyse({ schemaVersion: '1.0', language: 'uz', analysisKind: 'message', segments: [{ id: 's1', text: 'x' }] });
  assert.equal(s.calls[1].body.response_format.type, 'json_schema');
  assert.equal(s.calls[1].headers.authorization, 'Bearer k');
});

let srv; let dir; let fake;
before(async () => {
  dir = tempDir(); fake = fakeServer();
  srv = await startServer({ port: 0, dataDir: dir, quiet: true, aiProvider: new OnPremProvider({ baseUrl: 'http://127.0.0.1:9/v1', model: 'local-7b', fetchImpl: fake.f }), authRateLimit: { limit: 500, windowMs: 60_000 }, aiRateLimit: { limit: 500, windowMs: 60_000 } });
  srv.ai.saveConfig('test', { anonDailyLimit: 500, userDailyLimit: 500, timeoutMs: 2000 });
});
after(async () => { await srv.close(); fs.rmSync(dir, { recursive: true, force: true }); });
function client() {
  const c = { cookie: '', csrf: '' };
  c.call = async (method, p, body) => {
    const r = await fetch(srv.origin + p, { method, headers: { 'content-type': 'application/json', origin: srv.origin, ...(c.cookie ? { cookie: c.cookie } : {}), ...(c.csrf ? { 'x-csrf-token': c.csrf } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    const sc = r.headers.get('set-cookie'); if (sc) c.cookie = sc.split(';')[0];
    const j = await r.json().catch(() => null); if (j?.csrfToken) c.csrf = j.csrfToken;
    return { status: r.status, body: j };
  };
  return c;
}
const req = (text) => { const { segments } = buildSegments(text); return { schemaVersion: '1.0', language: 'uz', analysisKind: 'message', segments, knownSignals: [] }; };

test('[ONPREM-4] consent: standing switch works only for our own server; signed-in users must choose "auto"', async () => {
  fake.set('fenced');
  const st = (await client().call('GET', '/api/ai/status')).body.ai;
  assert.equal(st.onPremise, true); assert.equal(st.consentMode, 'standing');
  const anon = await client().call('POST', '/api/ai/analyse', { consent: 'standing', request: req('Hozir avans tashlang, 5 daqiqa qoldi') });
  assert.equal(anon.status, 200, JSON.stringify(anon.body)); assert.equal(anon.body.ai.status, 'ok'); assert.equal(anon.body.ai.provider, 'onprem');
  const u = client();
  await u.call('POST', '/api/auth/register', { login: 'onprem_u', password: 'parol12345' });
  const noAuto = await u.call('POST', '/api/ai/analyse', { consent: 'standing', request: req('Hozir avans tashlang') });
  assert.equal(noAuto.status, 422, 'signed in without "auto" → per-request consent needed');
  assert.equal((await u.call('PUT', '/api/me/settings', { aiConsent: 'auto' })).body.user.settings.aiConsent, 'auto');
  assert.equal((await u.call('POST', '/api/ai/analyse', { consent: 'standing', request: req('Hozir avans tashlang') })).status, 200);
  await u.call('PUT', '/api/me/settings', { aiConsent: 'never' });
  assert.equal((await u.call('POST', '/api/ai/analyse', { consent: 'standing', request: req('Hozir avans tashlang') })).status, 403, '"never" still wins');
});

test('[ONPREM-5] masking still happens before our own server sees anything; residual secret → zero egress', async () => {
  fake.set('fenced');
  const before = fake.calls.length;
  const r = await client().call('POST', '/api/ai/analyse', { consent: 'standing', request: req('Karta 8600 9999 0000 1116, SMS kod 482913 ni ayting, parol: Qwerty123') });
  assert.equal(r.status, 200);
  const sent = JSON.stringify(fake.calls.at(-1).body);
  for (const secret of ['8600 9999 0000 1116', '8600999900001116', '482913', 'Qwerty123']) assert.ok(!sent.includes(secret), `not sent: ${secret}`);
  const raw = await client().call('POST', '/api/ai/analyse', { consent: 'standing', request: { schemaVersion: '1.0', language: 'uz', segments: [{ id: 's1', text: 'karta 8600 9999 0000 1116' }] } });
  assert.equal(raw.status, 422); assert.equal(raw.body.code, 'ai_residual_secret');
  assert.equal(fake.calls.length, before + 1, 'the unmasked request never reached the server');
});

test('[ONPREM-6] graceful fallback: server down, busy or talking nonsense → local result, no exception', async () => {
  for (const [style, expect] of [['down', 'unavailable'], ['busy', 'unavailable'], ['garbage', 'partial']]) {
    fake.set(style);
    const r = await client().call('POST', '/api/ai/analyse', { consent: 'standing', request: req('Hozir avans tashlang') });
    assert.equal(r.status, 200, style);
    assert.equal(r.body.ai.status, expect, style);
    assert.deepEqual(r.body.ai.result.observations, [], `${style}: no invented observations`);
    assert.ok(r.body.ai.result.replyDraft.length > 10, `${style}: local template`);
  }
  fake.set('fenced');
});
