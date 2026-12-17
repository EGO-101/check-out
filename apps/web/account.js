// @ts-check
/**
 * Account client for the web app. Same-origin only; the session lives in an HttpOnly cookie
 * the page cannot read. The CSRF token stays in memory and is fetched again on each load.
 * What goes to the server about a check: its time and result type. Never the message.
 */

/** @typedef {{ login: string, name: string, createdAt: string, settings: { theme?: string, accent?: string } }} User */

const state = { /** @type {User|null} */ user: null, csrf: '', ready: false, /** @type {{at:number,type:string}[]} */ checks: [] };
const listeners = new Set();
const SYNC_TYPES = ['risk', 'need_info', 'no_signals'];

/** Error carrying the server's message (already written for people). */
export class AccountError extends Error {
  /** @param {string} message @param {string} code @param {number} status */
  constructor(message, code, status) { super(message); this.code = code; this.status = status; }
}

/** @param {string} method @param {string} path @param {unknown} [body] */
async function call(method, path, body) {
  /** @type {Record<string,string>} */
  const headers = { accept: 'application/json' };
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (method !== 'GET' && state.csrf) headers['x-csrf-token'] = state.csrf;
  let res;
  try {
    res = await fetch(path, { method, headers, credentials: 'same-origin', body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new AccountError('Server bilan aloqa yo‘q. Internet yoki serverni tekshiring.', 'network', 0);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new AccountError(data?.message || 'Amal bajarilmadi. Qayta urinib ko‘ring.', data?.code || 'error', res.status);
  if (data && 'csrfToken' in data) state.csrf = data.csrfToken || '';
  return data;
}

const emit = () => { for (const f of listeners) f(state); };
/** @param {(s: typeof state) => void} f */
export function onAccount(f) { listeners.add(f); return () => listeners.delete(f); }
export const account = () => state;
export const signedIn = () => !!state.user;

/** @param {any[]} list */
const toChecks = (list) => list.map((c) => ({ at: Date.parse(c.at), type: String(c.type) })).reverse();

async function loadChecks() {
  try { state.checks = toChecks((await call('GET', '/api/me/checks')).checks); } catch { state.checks = []; }
}

/** Ask the server who is signed in. A missing server just means "signed out". */
export async function initAccount() {
  try {
    const d = await call('GET', '/api/auth/me');
    state.user = d.user;
    if (state.user) await loadChecks();
  } catch { state.user = null; }
  state.ready = true;
  emit();
  return state;
}

/** @param {{ login: string, password: string, name?: string }} f */
export async function register(f) {
  const d = await call('POST', '/api/auth/register', f);
  state.user = d.user; state.checks = []; emit();
  return d.user;
}
/** @param {{ login: string, password: string }} f */
export async function login(f) {
  const d = await call('POST', '/api/auth/login', f);
  state.user = d.user; await loadChecks(); emit();
  return d.user;
}
export async function logout() {
  try { await call('POST', '/api/auth/logout', {}); } finally { state.user = null; state.csrf = ''; state.checks = []; emit(); }
}
/** @param {{ current: string, password: string }} f */
export async function changePassword(f) { await call('POST', '/api/auth/password', f); }
/** @param {string} password */
export async function deleteAccount(password) {
  await call('DELETE', '/api/me', { password });
  state.user = null; state.csrf = ''; state.checks = []; emit();
}
/** @param {{ name?: string, theme?: string, accent?: string }} patch */
export async function saveSettings(patch) {
  if (!state.user) return;
  const d = await call('PUT', '/api/me/settings', patch);
  state.user = d.user; emit();
}
/** Record one finished check. Only the result type is sent. @param {string} type */
export async function recordCheck(type) {
  if (!state.user || !SYNC_TYPES.includes(type)) return;
  try { state.checks = toChecks((await call('POST', '/api/me/checks', { type })).checks); emit(); } catch { /* offline: the local result still shows */ }
}
export async function clearChecks() {
  await call('DELETE', '/api/me/checks');
  state.checks = []; emit();
}
