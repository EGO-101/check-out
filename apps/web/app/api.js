// @ts-check
/**
 * API client + data layer. Same-origin only. The session lives in an HttpOnly cookie the page cannot
 * read; the CSRF token stays in memory. When signed in, history and sessions live in the account;
 * otherwise on this device (store.js). Every method fails with an ApiError carrying a code.
 */
import * as store from './store.js';
import { summarize } from '../../../packages/risk/summary.js';

export class ApiError extends Error {
  /** @param {string} message @param {string} code @param {number} status */
  constructor(message, code, status) { super(message); this.code = code; this.status = status; }
}

/** @typedef {{login:string, name:string, role:string, mfa?:boolean, createdAt:string, settings:Record<string, any>}} User */
export const state = {
  /** @type {User|null} */ user: null,
  csrf: '',
  serverUp: true,
  /** @type {Record<string, any>} */ rules: {},
  sources: { demo: false, community: false },
  /** Assume production privacy until the server explicitly confirms demo mode. @type {'demo'|'production'} */ dataMode: 'production',
  unread: 0,
};
const listeners = new Set();
/** @param {() => void} f */
export const onChange = (f) => { listeners.add(f); return () => listeners.delete(f); };
const emit = () => { for (const f of listeners) f(); };

/** @param {string} method @param {string} path @param {unknown} [body] */
export async function call(method, path, body) {
  /** @type {Record<string,string>} */
  const headers = { accept: 'application/json' };
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (method !== 'GET' && state.csrf) headers['x-csrf-token'] = state.csrf;
  let res;
  try {
    res = await fetch(path, { method, headers, credentials: 'same-origin', cache: 'no-store', body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    if (state.serverUp) { state.serverUp = false; emit(); }
    throw new ApiError('network', navigator.onLine ? 'server_down' : 'offline', 0);
  }
  if (!state.serverUp) { state.serverUp = true; emit(); }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(data?.message || 'error', data?.code || 'error', res.status);
  if (data && typeof data === 'object' && 'csrfToken' in data) state.csrf = data.csrfToken || '';
  return data;
}

export async function init() {
  const [me, cfg] = await Promise.allSettled([call('GET', '/api/auth/me'), call('GET', '/api/config')]);
  if (me.status === 'fulfilled') state.user = me.value.user;
  if (cfg.status === 'fulfilled') { state.rules = cfg.value.rules || {}; state.sources = cfg.value.sources || state.sources; state.dataMode = cfg.value.dataMode === 'production' ? 'production' : 'demo'; }
  if (state.user) refreshUnread();
  emit();
}
export const signedIn = () => !!state.user;
export const demoMode = () => state.dataMode === 'demo';
export const isStaff = () => ['moderator', 'admin'].includes(state.user?.role || '');

// ---- auth
/** @param {{login:string,password:string,name?:string}} b */
export async function register(b) { const r = await call('POST', '/api/auth/register', b); state.user = r.user; emit(); return r.user; }
/** @param {{login:string,password:string}} b */
export async function login(b) { const r = await call('POST', '/api/auth/login', b); state.user = r.user; refreshUnread(); emit(); return r.user; }
/** MVP-024: forgotten password with a one-time recovery code. @param {{login:string, code:string, password:string, totp?:string}} b */
export async function recover(b) { const r = await call('POST', '/api/auth/recover', b); state.user = r.user; refreshUnread(); emit(); return r.user; }
export const recoveryStatus = async () => (await call('GET', '/api/auth/recovery-codes')).recovery;
/** @param {string} password */
export const recoveryCodes = async (password) => (await call('POST', '/api/auth/recovery-codes', { password })).recovery;

// ---- CHECK-OUT Pay v1 (sandbox). Money state is read from the server only — never set by the page.
export const pay = {
  list: async () => (await call('GET', '/api/me/deals')).deals,
  /** @param {any} b */ create: (b) => call('POST', '/api/pay/v1/deals', b),
  /** @param {string} token */ join: async (token) => (await call('POST', '/api/pay/v1/join', { token })).deal,
  /** @param {string} id */ get: async (id) => (await call('GET', `/api/pay/v1/deals/${encodeURIComponent(id)}/status`)).deal,
  /** @param {string} id */ invite: async (id) => (await call('POST', `/api/pay/v1/deals/${encodeURIComponent(id)}/invite`, {})).invite,
  /** @param {string} id @param {string} action @param {any} [b] */ act: (id, action, b = {}) => call('POST', `/api/pay/v1/deals/${encodeURIComponent(id)}/${action}`, b),
  /** @param {string} handoff sandbox bank-app URL returned by the server */ bank: (handoff) => call('POST', handoff, {}),
};
export async function logout() { try { await call('POST', '/api/auth/logout', {}); } finally { state.user = null; state.csrf = ''; state.unread = 0; emit(); } }
/** @param {{current:string,password:string}} b */
export async function changePassword(b) { const r = await call('POST', '/api/auth/password', b); state.user = r.user; emit(); }
/** @param {string} password */
export async function deleteAccount(password) { await call('DELETE', '/api/me', { password }); state.user = null; state.csrf = ''; emit(); }
/** @param {Record<string, any>} s */
export async function saveSettings(s) { if (!state.user) return; try { const r = await call('PUT', '/api/me/settings', s); state.user = r.user; } catch { /* preference stays local */ } }

// ---- checks
/** @param {string} kind @param {any} input */
export async function scanRemote(kind, input) { return (await call('POST', '/api/scan', { kind, input })).result; }
/** @type {import('../../../packages/risk/core.js').Reputation} */
export async function reputation(items) { return (await call('POST', '/api/reputation', { items })).results; }

// ---- history (account or device)
/** @param {{kind?:string, level?:string, q?:string, from?:string, to?:string, sort?:string}} [f] */
export async function history(f = {}) {
  if (state.user) {
    const q = new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString();
    return (await call('GET', `/api/me/scans${q ? '?' + q : ''}`)).scans;
  }
  const from = f.from ? Date.parse(`${f.from}T00:00:00+05:00`) : -Infinity;
  const to = f.to ? Date.parse(`${f.to}T00:00:00+05:00`) + 86400_000 : Infinity;
  return store.localHistory().filter((h) => {
    const at = Date.parse(h.at);
    return (!f.kind || h.kind === f.kind) && (!f.level || h.level === f.level) && (!f.q || h.summary.toLowerCase().includes(f.q.toLowerCase())) && at >= from && at < to;
  }).sort((a, b) => f.sort === 'oldest' ? Date.parse(a.at) - Date.parse(b.at) : f.sort === 'score' ? b.score - a.score || Date.parse(b.at) - Date.parse(a.at) : Date.parse(b.at) - Date.parse(a.at));
}
/** @param {any} entry {kind, level, score, summary, demo, signals, sessionId} */
export async function saveScan(entry) {
  const p = store.prefs();
  if (!p.saveHistory && !entry.sessionId) return null;
  if (state.user) return (await call('POST', '/api/me/scans', entry)).scan;
  const it = store.addLocalHistory(entry);
  if (entry.sessionId) store.updateLocalSession(entry.sessionId, (s) => { s.scans.push(it); s.events.push({ type: 'scan', scanId: it.id, text: '', at: it.at }); });
  return it;
}
/** @param {string} id */
export async function removeScan(id) { if (state.user) await call('DELETE', `/api/me/scans/${id}`); else store.removeLocalHistory(id); }
export async function clearHistory() { if (state.user) await call('DELETE', '/api/me/scans'); store.clearLocalHistory(); }
export async function stats() {
  if (state.user) return (await call('GET', '/api/me/stats')).stats;
  const rows = store.localHistory();
  const signals = rows.reduce((a, r) => a + (r.signals || []).filter((s) => s.sev === 'high' || s.sev === 'medium').length, 0);
  return summarize(rows.map((r) => ({ kind: r.kind, level: r.level, at: Date.parse(r.at) })), signals, Date.now());
}

// ---- purchase sessions
export async function sessions() { return state.user ? (await call('GET', '/api/me/sessions')).sessions : store.localSessions().map((s) => ({ ...s, scanCount: s.scans.length, levels: s.scans.map((x) => x.level) })); }
/** @param {string} id */
export async function session(id) {
  if (state.user && id.startsWith('S-')) return (await call('GET', `/api/me/sessions/${id}`)).session;
  const s = store.localSessions().find((x) => x.id === id);
  if (!s) throw new ApiError('not found', 'session_not_found', 404);
  return s;
}
/** @param {string} title */
export async function createSession(title) {
  const s = state.user ? (await call('POST', '/api/me/sessions', { title })).session : store.createLocalSession(title);
  store.setActiveSession(s.id);
  return s;
}
/** @param {string} id @param {string} text */
export async function addNote(id, text) {
  if (state.user && id.startsWith('S-')) return (await call('POST', `/api/me/sessions/${id}/notes`, { text })).session;
  return store.updateLocalSession(id, (s) => { s.events.push({ type: 'note', scanId: null, text: text.slice(0, 140), at: new Date().toISOString() }); });
}
/** @param {string} id @param {string} decision */
export async function decide(id, decision) {
  if (state.user && id.startsWith('S-')) return (await call('POST', `/api/me/sessions/${id}/decision`, { decision })).session;
  return store.updateLocalSession(id, (s) => { s.decision = decision; s.status = decision === 'postponed' ? 'open' : 'closed'; s.events.push({ type: 'decision', scanId: null, text: decision, at: new Date().toISOString() }); });
}
/** @param {string} id */
export async function removeSession(id) {
  if (state.user && id.startsWith('S-')) await call('DELETE', `/api/me/sessions/${id}`); else store.removeLocalSession(id);
  if (store.activeSession() === id) store.setActiveSession(null);
}

// ---- community
/** @param {any} b */
export async function submitReport(b) { return (await call('POST', '/api/reports', b)).report; }
export async function myReports() { return state.user ? (await call('GET', '/api/me/reports')).reports : []; }
/** MVP-022: contest a rejected report once. @param {string} id @param {string} text */
export async function appealReport(id, text) { return (await call('POST', `/api/me/reports/${encodeURIComponent(id)}/appeal`, { text })).report; }
export async function alerts() { return (await call('GET', '/api/alerts')).alerts; }
export async function notifications() { return state.user ? (await call('GET', '/api/me/notifications')).notifications : []; }
export async function markRead() { if (state.user) { await call('POST', '/api/me/notifications/read', {}); state.unread = 0; emit(); } }
async function refreshUnread() {
  try { const n = await notifications(); state.unread = n.filter((/** @type {any} */ x) => !x.read).length; emit(); } catch { /* offline */ }
}
export async function exportAll() {
  const device = store.exportDevice();
  if (!state.user) return device;
  return { device, account: await call('GET', '/api/me/export') };
}

// ---- AI Gateway (consent per request; only masked segments are sent)
export const aiStatus = async () => (await call('GET', '/api/ai/status')).ai;
/** @param {any} request */
/** @param {any} request @param {boolean} [standing] on-premise only: the Privacy Center switch is the consent */
export const aiAnalyse = async (request, standing = false) => (await call('POST', '/api/ai/analyse', { consent: standing ? 'standing' : true, request })).ai;

// ---- MFA (TOTP) and session control
/** @param {string} password */
export const mfaSetup = async (password) => call('POST', '/api/auth/mfa/setup', { password });
/** @param {string} code */
export async function mfaEnable(code) { const r = await call('POST', '/api/auth/mfa/enable', { code }); state.user = r.user; emit(); return r.user; }
/** @param {string} password @param {string} code */
export async function mfaDisable(password, code) { const r = await call('POST', '/api/auth/mfa/disable', { password, code }); state.user = r.user; emit(); return r.user; }
export const logoutOthers = async () => (await call('POST', '/api/auth/logout-others')).revoked;
