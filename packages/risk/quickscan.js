// @ts-check
/**
 * MVP-040 — one QuickScan contract for every surface (web PWA, browser extension, Windows client).
 *
 * The same text gives the same level, score and signal list on every surface. The only allowed
 * difference is reputation: a surface with a server may add rep_* signals, and `quickscan.reputation`
 * says whether that lookup was on, off or unavailable. `contractView()` is the part every surface
 * must agree on.
 *
 * Local-first: the text and any screenshot stay on the device. Only minimised keys (card hash,
 * domain, E.164, username) may leave it, and only when the surface passes a reputation function.
 * Nothing here stores the text or the image (`stored` is always false/false).
 */
import { checkMessage } from './checks.js';
import { levelOf } from './core.js';

export const QUICKSCAN_CONTRACT = 'quickscan/1';

/** @typedef {'paste'|'ocr'|'page'|'share'} QuickSource */
/** @typedef {'web'|'extension'|'checker'|'windows'} QuickSurface */
/**
 * @typedef {{contract:string, source:QuickSource, surface:QuickSurface, reputation:'on'|'off'|'unavailable',
 *   stored:{image:false, text:false}}} QuickMeta
 * @typedef {import('./core.js').RiskResult & {quickscan: QuickMeta}} QuickResult
 */

const SOURCES = /** @type {const} */ (['paste', 'ocr', 'page', 'share']);
const SURFACES = /** @type {const} */ (['web', 'extension', 'checker', 'windows']);

/**
 * @param {{text:string, source?:QuickSource}} input
 * @param {{surface?:QuickSurface, reputation?:import('./core.js').Reputation, config?:Record<string, any>, now?:number}} [ctx]
 * @returns {Promise<QuickResult>}
 */
export async function quickScan(input, ctx = {}) {
  const text = String(input?.text ?? '');
  const source = SOURCES.includes(/** @type {any} */ (input?.source)) ? /** @type {QuickSource} */ (input.source) : 'paste';
  const surface = SURFACES.includes(/** @type {any} */ (ctx.surface)) ? /** @type {QuickSurface} */ (ctx.surface) : 'web';
  const r = await checkMessage(text, { reputation: ctx.reputation, config: ctx.config, now: ctx.now });
  const repDown = r.signals.some((s) => s.id === 'rep_unavailable');
  return {
    ...r,
    kind: source === 'ocr' ? 'screenshot' : 'message',
    quickscan: {
      contract: QUICKSCAN_CONTRACT, source, surface,
      reputation: !ctx.reputation ? 'off' : repDown ? 'unavailable' : 'on',
      stored: { image: false, text: false },
    },
  };
}

/**
 * The surface-independent part of a result: what web, extension and Windows must show alike.
 * Reputation signals are left out because they depend on the network, not on the text.
 * @param {any} r a QuickResult (or a checkMessage result)
 */
export function contractView(r) {
  const local = (r.signals || []).filter((/** @type {any} */ s) => !String(s.id).startsWith('rep_'));
  const { level, score } = levelOf(local, !!r.insufficient);
  return {
    contract: QUICKSCAN_CONTRACT,
    level, score,
    analysis: r.extra?.analysis?.status ?? null,
    signals: local.map((/** @type {any} */ s) => `${s.id}:${s.sev}`).sort(),
    cards: (r.extra?.elements?.cards || []).map((/** @type {any} */ c) => c.masked),
    links: (r.extra?.elements?.links || []).map((/** @type {any} */ l) => l.domain || l.display),
  };
}
