// @ts-check
/** Dashboard counting, shared by the server (account history) and the browser (device history). */

export const SCAN_KINDS = ['link', 'card', 'phone', 'username', 'message', 'screenshot', 'seller'];

/**
 * Shared with the browser (local history uses the same counting).
 * @param {{kind:string, level:string, at:number}[]} rows @param {number} signals @param {number} now
 */
export function summarize(rows, signals, now) {
  const byLevel = { low: 0, caution: 0, high: 0, unknown: 0 };
  const byKind = Object.fromEntries(SCAN_KINDS.map((k) => [k, 0]));
  const week = Array(7).fill(0);
  const day = 86400_000;
  for (const r of rows) {
    byLevel[/** @type {'low'} */ (r.level)]++;
    byKind[r.kind] = (byKind[r.kind] || 0) + 1;
    const ago = Math.floor((now - r.at) / day);
    if (ago >= 0 && ago < 7) week[6 - ago]++;
  }
  return { total: rows.length, signals, byLevel, byKind, week };
}
