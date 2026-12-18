// @ts-check
/**
 * Decision Engine fusion (TECHNICAL-SPEC I §4.7).
 * - Local signals are never removed and their severity is never lowered by AI.
 * - A validated AI observation that matches a local rule is merged (corroboration, no double score).
 * - A new AI-only observation is at most "medium" → AI alone can reach CAUTION, never HIGH or LOW.
 * - The final level is never below the local level.
 */
import { levelOf, maxLevel } from './core.js';
import { OBSERVATIONS } from '../ai-contract/contract.js';

const AI_SEV = /** @type {const} */ ({ strong: 'medium', medium: 'low', weak: 'info' });

/**
 * @param {import('./core.js').RiskResult} local
 * @param {{observations:{type:string, strength:string, evidenceIds:string[], explanation:string}[]}|null} ai validated AI value or null
 * @returns {import('./core.js').RiskResult & {ai:{merged:number, added:number}}}
 */
export function fuse(local, ai) {
  const signals = local.signals.map((s) => ({ ...s }));
  let merged = 0; let added = 0;
  for (const o of ai?.observations ?? []) {
    const rule = OBSERVATIONS[o.type]?.rule;
    const same = rule ? signals.find((s) => s.id === rule) : null;
    if (same) {
      same.params = { ...(same.params || {}), aiCorroborated: 1 };
      merged++;
      continue;
    }
    const id = `ai_${o.type}`;
    if (signals.some((s) => s.id === id)) { merged++; continue; }
    signals.push({ id, sev: AI_SEV[/** @type {'strong'|'medium'|'weak'} */ (o.strength)] ?? 'info', source: /** @type {any} */ ('ai'), params: { evidence: o.evidenceIds.join(',') }, quote: o.explanation });
    added++;
  }
  const computed = levelOf(signals, local.insufficient && added === 0);
  // AI-only cap: HIGH must come from local evidence. If AI additions are what pushes the count
  // over the v1.1 "3+ medium / score ≥ 65" line, the fused level stays at CAUTION.
  if (computed.level === 'high' && local.level !== 'high') { computed.level = 'caution'; computed.score = Math.min(computed.score, 64); }
  // AI can never produce LOW on its own: an unknown local result stays unknown unless AI raises it to caution.
  const level = local.level === 'unknown' && computed.level === 'low' ? 'unknown' : maxLevel([local.level, computed.level]);
  const score = local.level === 'high' ? Math.max(local.score, computed.score) : Math.min(Math.max(local.score, computed.score), 64);
  const sources = [...new Set(signals.map((s) => s.source))];
  return { ...local, signals, level, score, sources, ai: { merged, added } };
}
