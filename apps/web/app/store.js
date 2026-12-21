// @ts-check
/**
 * Device storage: preferences, local history and local purchase sessions (for people without an account).
 * Only masked summaries are stored — never a full card number, a message text or an image.
 */
const PREF_KEY = 'checkout.prefs.v2';
const HIST_KEY = 'checkout.history.v2';
const SESS_KEY = 'checkout.sessions.v2';
const ACTIVE_KEY = 'checkout.activeSession';
const HIST_LIMIT = 300;

const ls = (() => { try { const s = window.localStorage; s.setItem('__t', '1'); s.removeItem('__t'); return s; } catch { return null; } })();
const read = (/** @type {string} */ k, /** @type {any} */ d) => { try { const v = ls?.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
const write = (/** @type {string} */ k, /** @type {any} */ v) => { try { ls?.setItem(k, JSON.stringify(v)); } catch { /* storage full or private mode */ } };

/**
 * @typedef {{palette:'ruby'|'emerald'|'cyber', theme:'light'|'dark'|'auto', lang:'uz'|'ru'|'en', saveHistory:boolean,
 *   privacyMode:boolean, notifications:boolean, perfMode:boolean, edgeAssist:boolean, edgeSide:'left'|'right', aiConsent:'ask'|'never'|'auto', simpleMode:boolean}} Prefs
 */
/** @type {Prefs} */
const DEFAULTS = { palette: 'cyber', theme: 'dark', lang: 'uz', saveHistory: true, privacyMode: false, notifications: true, perfMode: false, edgeAssist: true, edgeSide: 'right', aiConsent: 'ask', simpleMode: false };

function initialLang() {
  const n = (navigator.language || 'uz').toLowerCase();
  return n.startsWith('ru') ? 'ru' : n.startsWith('en') ? 'en' : 'uz';
}

/** @returns {Prefs} */
export function prefs() {
  const p = { ...DEFAULTS, lang: initialLang(), ...read(PREF_KEY, {}) };
  p.palette = normalizePalette(p.palette);
  if (!['light', 'dark', 'auto'].includes(p.theme)) p.theme = DEFAULTS.theme;
  return p;
}
/** @param {unknown} value @returns {Prefs['palette']} */
export function normalizePalette(value) {
  if (value === 'golden') return 'emerald';
  return value === 'emerald' || value === 'ruby' ? value : 'cyber';
}
/** Device choices take precedence over account defaults on this device. */
export function localAppearance() {
  const saved = read(PREF_KEY, {}) || {};
  /** @type {Partial<Prefs>} */
  const appearance = {};
  if (['cyber', 'ruby', 'emerald', 'golden'].includes(saved.palette)) appearance.palette = normalizePalette(saved.palette);
  if (['light', 'dark', 'auto'].includes(saved.theme)) appearance.theme = saved.theme;
  return appearance;
}
/** @param {Partial<Prefs>} p */
export function savePrefs(p) {
  const next = { ...prefs(), ...p };
  next.palette = normalizePalette(next.palette);
  if (!['light', 'dark', 'auto'].includes(next.theme)) next.theme = DEFAULTS.theme;
  write(PREF_KEY, next);
  return next;
}

/**
 * @typedef {{id:string, kind:string, level:string, score:number, summary:string, at:string, demo:boolean, sessionId:string|null, signals:{id:string,sev:string}[]}} HistItem
 */
/** @returns {HistItem[]} */
export function localHistory() { const v = read(HIST_KEY, []); return Array.isArray(v) ? v : []; }
/** @param {Omit<HistItem,'id'|'at'>} item */
export function addLocalHistory(item) {
  const it = { ...item, id: `L-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, at: new Date().toISOString() };
  write(HIST_KEY, [it, ...localHistory()].slice(0, HIST_LIMIT));
  return it;
}
/** @param {string} id */
export function removeLocalHistory(id) { write(HIST_KEY, localHistory().filter((h) => h.id !== id)); }
export function clearLocalHistory() { write(HIST_KEY, []); }

/**
 * @typedef {{id:string, title:string, status:string, decision:string, createdAt:string, updatedAt:string,
 *   events:{type:string, scanId:string|null, text:string, at:string}[], scans:HistItem[]}} LocalSession
 */
/** @returns {LocalSession[]} */
export function localSessions() { const v = read(SESS_KEY, []); return Array.isArray(v) ? v : []; }
/** @param {LocalSession[]} list */
function saveSessions(list) { write(SESS_KEY, list); }
/** @param {string} title */
export function createLocalSession(title) {
  const now = new Date().toISOString();
  /** @type {LocalSession} */
  const s = { id: `LS-${Date.now().toString(36)}`, title, status: 'open', decision: '', createdAt: now, updatedAt: now, events: [{ type: 'created', scanId: null, text: '', at: now }], scans: [] };
  saveSessions([s, ...localSessions()]);
  return s;
}
/** @param {string} id @param {(s:LocalSession)=>void} fn */
export function updateLocalSession(id, fn) {
  const list = localSessions();
  const s = list.find((x) => x.id === id);
  if (!s) return null;
  fn(s);
  s.updatedAt = new Date().toISOString();
  saveSessions(list);
  return s;
}
/** @param {string} id */
export function removeLocalSession(id) {
  saveSessions(localSessions().filter((s) => s.id !== id));
  // M08 policy (same as the server): the checks stored in a deleted session go with it
  write(HIST_KEY, localHistory().filter((h) => h.sessionId !== id));
  if (activeSession() === id) setActiveSession(null);
}

export function activeSession() { return /** @type {string|null} */ (read(ACTIVE_KEY, null)); }
/** @param {string|null} id */
export function setActiveSession(id) { write(ACTIVE_KEY, id); }

export function clearDevice() {
  for (const k of [PREF_KEY, HIST_KEY, SESS_KEY, ACTIVE_KEY, 'checkout.history', 'checkout.osint-images:v1', 'checkout.theme', 'checkout.brand']) { try { ls?.removeItem(k); } catch { /* ignore */ } }
}
export function exportDevice() {
  return { exportedAt: new Date().toISOString(), prefs: prefs(), history: localHistory(), sessions: localSessions() };
}
