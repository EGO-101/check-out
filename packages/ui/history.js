// @ts-check
/**
 * Optional, opt-in check history (M06.06): OFF by default; stores only time and
 * result type. Never text, images, links or ids. Max 20 items, 7 days.
 */
const KEY = 'checkout.history.v1';
export const HISTORY_LIMITS = Object.freeze({ max: 20, days: 7 });

/** @param {Storage} store */
export function readHistory(store, now = Date.now()) {
  let raw;
  try { raw = JSON.parse(store.getItem(KEY) || 'null'); } catch { raw = null; }
  const enabled = !!raw?.enabled;
  const cutoff = now - HISTORY_LIMITS.days * 86400_000;
  const items = Array.isArray(raw?.items) ? raw.items.filter((/** @type {any} */ i) => typeof i?.at === 'number' && i.at >= cutoff && typeof i.type === 'string').slice(-HISTORY_LIMITS.max) : [];
  return { enabled, items };
}

/** @param {Storage} store @param {boolean} enabled */
export function setHistoryEnabled(store, enabled) {
  const h = readHistory(store);
  if (!enabled) { store.removeItem(KEY); return { enabled: false, items: [] }; }
  store.setItem(KEY, JSON.stringify({ enabled: true, items: h.items }));
  return { enabled: true, items: h.items };
}

/** @param {Storage} store @param {string} type result status code only */
export function addHistory(store, type, now = Date.now()) {
  const h = readHistory(store, now);
  if (!h.enabled) return h;
  const allowed = ['risk', 'need_info', 'no_signals', 'error', 'invalid_input'];
  if (!allowed.includes(type)) return h;
  const items = [...h.items, { at: now, type }].slice(-HISTORY_LIMITS.max);
  store.setItem(KEY, JSON.stringify({ enabled: true, items }));
  return { enabled: true, items };
}

/** @param {Storage} store */
export function clearHistory(store) {
  const h = readHistory(store);
  store.setItem(KEY, JSON.stringify({ enabled: h.enabled, items: [] }));
  if (!h.enabled) store.removeItem(KEY);
  return { enabled: h.enabled, items: [] };
}
