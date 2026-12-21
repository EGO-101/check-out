// @ts-check
/**
 * Live Risk Reveal — «Summary → Evidence → Details».
 * 1. Summary card: the level and the one thing to do now («Do not send money yet»).
 * 2. Evidence: the exact phrase highlighted, one line of explanation, a small source badge.
 * 3. Indicator, full advice and secondary actions; technical details folded away.
 * States: checking → ready | not enough information | error. The animation only presents a finished result.
 */
import * as api from '../api.js';
import * as store from '../store.js';
import { run, maskedText } from '../runner.js';
import { t, when, sigParams } from '../i18n/index.js';
import { h, ico, meter, stagger, levelChip, toast, announce, haptic, LEVEL_ICON } from '../ui.js';
import { setReportPrefill } from './report.js';
import { simpleCard } from './extra.js';
import { buildSegments, residualSecrets } from '../../../../packages/ai-contract/contract.js';
import { fuse } from '../../../../packages/risk/fusion.js';
import { contractView } from '../../../../packages/risk/quickscan.js';
import { getLang } from '../i18n/index.js';

const STAGES = { id: ['parse', 'rules', 'reputation', 'done'], local: ['parse', 'local', 'reputation', 'done'] };
/** small icon next to every piece of evidence: where it came from */
const SOURCE_ICON = { analysis: 'message', rules: 'shield', format: 'check', demo: 'play', community: 'user', official_list: 'globe', ai: 'sparkle' };
/** neutral or reassuring facts (shown apart from the risk signs) */
const NEUTRAL = ['link_official', 'card_network', 'phone_uz', 'card_no_source', 'rep_unavailable', 'msg_card_in_text'];

/**
 * @param {{kind:string, input:any, rawText?:string, sessionId?:string|null, demo?:boolean, compact?:boolean, onAgain?:()=>void, onRetry?:()=>void, onDone?:(r:any)=>void, prefill?:{targetKind:string, value:string}}} o
 * @returns {HTMLElement}
 */
export function renderReveal(o) {
  const local = ['message', 'screenshot', 'seller'].includes(o.kind);
  const order = local ? STAGES.local : STAGES.id;
  const stageEls = Object.fromEntries(order.map((s) => [s, h('li', { class: 'wait' }, t(`stage.${s}`))]));
  const offlineEl = h('li', { class: 'on', hidden: true }, t('stage.offline'));
  const m = meter();
  const stateLine = h('p', { class: 'state-line', 'data-state': 'checking' }, ico('loader'), t('result.state.checking'));
  const headActions = h('div', { class: 'reveal-head-actions' });
  const head = h('div', { class: 'reveal-head' }, stateLine, headActions);
  const stages = h('ul', { class: 'stages', 'aria-label': t('result.state.checking') }, ...order.map((s) => stageEls[s]), offlineEl);
  const verdict = h('div', { class: 'verdict', 'aria-live': 'polite' }, h('h2', { class: 'verdict-wait' }, t('result.state.checking')), stages);
  const hero = h('section', { class: 'verdict-card', tabindex: '-1', 'aria-labelledby': 'verdict-h' }, verdict);
  const meterCard = h('section', { class: 'glass meter-card', 'aria-label': t('score.label') }, m.el);
  const evidence = h('div', { class: 'stack reveal-evidence' }, h('div', { class: 'skel' }), h('div', { class: 'skel' }));
  const rest = h('div', { class: 'stack reveal-rest' });
  const root = h('div', { class: `reveal${o.compact ? ' compact' : ''}`, 'data-state': 'checking' },
    head,
    h('div', { class: 'reveal-col col-a' }, hero, meterCard),
    h('div', { class: 'reveal-col col-b' }, evidence, rest));
  /** @param {string} state @param {string} icon @param {string} text */
  const setState = (state, icon, text) => { root.dataset.state = state; stateLine.dataset.state = state; stateLine.replaceChildren(ico(icon), text); };
  if (o.onAgain) headActions.append(h('button', { class: 'btn btn-sm btn-primary', type: 'button', 'data-result': 'again', onclick: () => o.onAgain?.() }, ico('plus'), t('result.again')));

  let current = -1;
  const onStage = (/** @type {string} */ s) => {
    if (s === 'offline') { offlineEl.hidden = false; return; }
    const i = order.indexOf(s);
    if (i < 0 || i <= current) return;
    for (let k = 0; k < order.length; k++) {
      const el = stageEls[order[k]];
      el.className = k < i ? 'on ok' : k === i ? (s === 'done' ? 'on ok' : 'on run') : 'wait';
    }
    current = i;
  };

  run(o.kind, o.input, { onStage, sessionId: o.sessionId, demo: o.demo }).then(({ result, offline, saved }) => {
    haptic(result.level === 'high' ? 30 : 12);
    m.set(result.level, result.score);
    if (result.level === 'unknown') setState('insufficient', 'question', t('level.unknown')); else setState('ready', 'check', t('result.state.ready'));
    const recs = result.recommendations || [];
    // 1. the summary: level, then the one action that matters now
    verdict.replaceChildren(
      h('h2', { id: 'verdict-h' }, ico(/** @type {any} */ (LEVEL_ICON)[result.level] || 'question'), t(`level.${result.level}`)),
      h('p', { class: 'result-meta small muted' }, ico('history'), `${t(`kind.${o.kind}`)} · ${when(Date.now())}`),
      recs[0] ? h('p', { class: 'verdict-do' }, t(`rec.${recs[0]}`)) : null,
      h('p', { class: 'verdict-why' }, t(`level.${result.level}.d`)));
    verdict.classList.add('lv', `lv-${result.level}`, 'enter');
    hero.className = `verdict-card lv lv-${result.level}`;
    // MVP-040: surface-independent level (without reputation) for cross-surface checks
    if (result.quickscan) { const q = contractView(result); verdict.dataset.quickLevel = q.level; verdict.dataset.quickContract = q.contract; }
    announce(`${t(`level.${result.level}`)}. ${recs[0] ? t(`rec.${recs[0]}`) : t(`level.${result.level}.d`)}`);
    // 3. indicator, the full advice and the secondary actions
    meterCard.append(h('p', { class: 'small muted meter-note' }, t('score.note')), ...adviceBlocks(result, o));
    // whether it was saved is not a technical detail: it stays visible
    const note = saved ? t('result.saved') : store.prefs().saveHistory ? '' : t('result.notSaved');
    if (note) meterCard.append(h('p', { class: 'small muted meter-note' }, ico(saved ? 'check' : 'lock'), ' ', note));
    // 2. evidence first on the right / right after the summary on a phone
    const ev = evidenceBlocks(result, o, offline);
    if (store.prefs().simpleMode) evidence.replaceChildren(simpleCard(result.level), h('details', { class: 'glass card' }, h('summary', null, t('simple.more')), ...ev));
    else evidence.replaceChildren(...ev);
    rest.replaceChildren(...restBlocks(result, o, offline, saved, stages));
    o.onDone?.(result);
  }).catch((e) => {
    m.set('unknown', 0);
    setState('error', 'alert', t('result.state.error'));
    const retry = o.onRetry || o.onAgain;
    verdict.replaceChildren(
      h('h2', { id: 'verdict-h' }, ico('alert'), t('result.state.error')),
      h('p', { class: 'banner err', role: 'alert' }, ico('alert'), t('state.error', { msg: e?.code || e?.message || 'error' })),
      o.onRetry ? h('p', { class: 'verdict-why' }, t('result.error.kept')) : '',
      retry ? h('div', { class: 'row' }, h('button', { class: 'btn btn-primary', type: 'button', 'data-result': 'retry', onclick: () => retry() }, ico('history'), t('state.retry'))) : '');
    hero.className = 'verdict-card lv lv-unknown';
    meterCard.hidden = true;
    evidence.replaceChildren();
    o.onDone?.(null);
  });
  return root;
}

/** Below the indicator: the rest of the advice, the reply draft and the secondary actions. @param {any} r @param {any} o */
function adviceBlocks(r, o) {
  const out = [];
  const recs = (r.recommendations || []).slice(1);
  if (recs.length) {
    out.push(h('section', { class: 'side-block', 'aria-labelledby': 'recs-h' },
      h('h3', { id: 'recs-h' }, t('result.recs')),
      h('ol', { class: 'recs' }, ...recs.map((/** @type {string} */ k) => h('li', null, t(`rec.${k}`))))));
  }
  const a = r.extra?.analysis;
  if (a?.reply && (o.kind === 'message' || o.kind === 'screenshot')) {
    out.push(h('section', { class: 'side-block' }, h('h3', null, t('result.reply')), h('p', { class: 'original' }, a.reply),
      h('div', null, h('button', { class: 'btn btn-sm', type: 'button', onclick: async () => { try { await navigator.clipboard.writeText(a.reply); toast(t('result.copied')); } catch { /* clipboard blocked */ } } }, ico('copy'), t('result.copy')))));
  }
  const actions = h('div', { class: 'side-actions side-block' });
  if (r.level === 'high' || r.level === 'caution') {
    actions.append(h('button', { class: 'btn', type: 'button', onclick: () => { if (o.prefill) setReportPrefill(o.prefill); location.hash = '#/report'; } }, ico('flag'), t('result.report')));
  }
  if (!o.sessionId && !o.compact) actions.append(h('a', { class: 'btn btn-ghost', href: '#/sessions' }, ico('folder'), t('result.toSession')));
  if (actions.childElementCount) out.push(actions);
  return out;
}

/** One piece of evidence: highlighted phrase → one-line explanation → small source badge. @param {any} s */
function evidenceItem(s) {
  const params = sigParams(s.params);
  const title = t(`sig.${s.id}.t`, params).replace(/\s*[:(]?\s*\{\w+\}\)?/g, '');
  const detail = t(`sig.${s.id}.d`, params);
  return h('li', { class: `signal sev-${s.sev}` },
    s.quote ? h('p', { class: 'ev-quote pii' }, h('mark', null, s.quote)) : null,
    h('strong', null, title),
    detail && !/\{\w+\}/.test(detail) ? h('p', null, detail) : null,
    h('span', { class: 'meta' },
      h('span', { class: 'src-badge' }, ico(/** @type {any} */ (SOURCE_ICON)[s.source] || 'info'), t(`source.${s.source}`)),
      params.part ? h('span', null, t(`kind.${params.part}`)) : null));
}

/** @param {any} r @param {any} o @param {boolean} offline */
function evidenceBlocks(r, o, offline) {
  const out = [];
  if (offline) out.push(h('p', { class: 'banner warn' }, ico('alert'), t('state.serverDown')));
  if (r.demo) out.push(h('p', { class: 'banner' }, h('span', { class: 'demo-tag' }, 'DEMO'), t('result.demo')));
  const risky = r.signals.filter((/** @type {any} */ s) => s.sev !== 'info');
  const other = r.signals.filter((/** @type {any} */ s) => s.sev === 'info' && NEUTRAL.includes(s.id));
  const list = h('ul', { class: 'signals' }, ...risky.map(evidenceItem));
  stagger(list, 50, { max: 5, delay: 120 }); // after the summary
  out.push(h('section', { class: 'section', 'aria-labelledby': 'sig-h' }, h('h3', { id: 'sig-h' }, t('result.risk')),
    risky.length ? list : h('p', { class: 'muted' }, t('result.signals.none'))));
  // the message itself with the phrases marked — the clearest proof for a buyer
  const a = r.extra?.analysis;
  if (a && (o.kind === 'message' || o.kind === 'screenshot') && o.rawText) {
    const text = maskedText(o.rawText);
    const ranges = (a.evidence || []).map((/** @type {any} */ e) => [e.start, e.end]).sort((x, y) => x[0] - y[0]);
    const parts = []; let pos = 0;
    for (const [s, e] of ranges) { if (s < pos) continue; if (s > pos) parts.push(text.slice(pos, s)); parts.push(h('mark', null, text.slice(s, e))); pos = e; }
    if (pos < text.length) parts.push(text.slice(pos));
    out.push(h('section', { class: 'section' }, h('h3', null, t('result.evidence')), h('div', { class: 'original pii' }, ...parts)));
  }
  if (other.length) {
    out.push(h('section', { class: 'section', 'aria-labelledby': 'oth-h' }, h('h3', { id: 'oth-h' }, t('result.other')), h('ul', { class: 'signals signals-quiet' }, ...other.map(evidenceItem))));
  }
  if (r.extra?.parts) {
    out.push(h('section', { class: 'section' }, h('h3', null, t('kind.seller')), h('ul', { class: 'list' }, ...r.extra.parts.map((/** @type {any} */ p) => h('li', { class: 'item' }, h('div', { class: 'item-main' }, h('strong', null, t(`kind.${p.kind}`)), h('span', { class: 'pii' }, p.subject || '')), levelChip(p.level))))));
  }
  return out;
}

/** After the evidence: optional AI analysis, then the technical details folded away. @param {any} r @param {any} o @param {boolean} offline @param {any} saved @param {HTMLElement} stages */
function restBlocks(r, o, offline, saved, stages) {
  const out = [];
  if ((o.kind === 'message' || o.kind === 'screenshot') && o.rawText && !offline) {
    // MVP-024: "never" in the Privacy Center means the AI offer is not even shown.
    if (store.prefs().aiConsent === 'never') out.push(h('p', { class: 'small muted' }, ico('lock'), ' ', t('ai.off.user'), ' ', h('a', { href: '#/profile/privacy' }, t('privacy.title'))));
    else out.push(aiSection(r, o.rawText));
  }
  const el = r.extra?.elements;
  const items = el ? [...el.links.map((/** @type {any} */ l) => `${t('kind.link')}: ${l.domain || l.display}`), ...el.phones.map((/** @type {any} */ p) => `${t('kind.phone')}: ${p.display}`), ...el.cards.map((/** @type {any} */ c) => `${t('kind.card')}: ${c.masked} (${t(`network.${c.network}`)})`), ...el.usernames.map((/** @type {any} */ u) => `${t('kind.username')}: ${u}`)] : [];
  out.push(h('details', { class: 'glass card details-card' },
    h('summary', null, t('result.meta')),
    h('div', { class: 'stack' },
      items.length ? h('section', { class: 'section' }, h('h4', null, t('result.elements')), h('ul', { class: 'list' }, ...items.map((x) => h('li', { class: 'item pii' }, x)))) : '',
      h('dl', { class: 'kv' },
        r.subject && !['message', 'screenshot'].includes(r.kind) ? [h('dt', null, t('result.subject')), h('dd', { class: 'pii' }, r.subject)] : null,
        h('dt', null, t('result.sources')), h('dd', null, (r.sources.length ? r.sources : ['rules']).map((/** @type {string} */ s) => t(`source.${s}`)).join(', ')),
        h('dt', null, t('result.time')), h('dd', null, when(r.checkedAt))),
      stages)));
  return out;
}

/**
 * AI context analysis: local result is already shown; AI runs only after explicit consent for this text,
 * with a preview of exactly what leaves the device. Evidence IDs map back to the original text locally.
 * @param {any} local @param {string} rawText
 */
function aiSection(local, rawText) {
  const box = h('section', { class: 'section glass card ai-box', 'aria-live': 'polite' }, h('h3', null, ico('sparkle'), ' ', t('ai.title')), h('p', { class: 'muted small' }, t('state.loading')));
  const head = box.firstChild;
  let startView = () => {};
  api.aiStatus().then((st) => {
    if (!st.available) { box.replaceChildren(head, h('p', { class: 'muted small' }, t(st.reason === 'disabled' ? 'ai.disabled' : 'ai.local'))); return; }
    startView = () => box.replaceChildren(head, st.mode === 'demo' ? h('p', { class: 'banner' }, h('span', { class: 'demo-tag' }, 'DEMO'), t('ai.demo')) : '',
      h('p', { class: 'small muted' }, t('ai.local')), h('button', { class: 'btn', type: 'button', onclick: () => preview(st) }, t('ai.start')));
    // On-premise AI + "use automatically" in the Privacy Center: no popup, the text is still masked here first.
    if (st.onPremise && store.prefs().aiConsent === 'auto') { auto(); return; }
    startView();
  }).catch(() => box.replaceChildren(head, h('p', { class: 'muted small' }, t('ai.local'))));

  /** @param {any} st */
  function preview(st) {
    const { segments, originals } = buildSegments(rawText);
    const left = segments.flatMap((sg) => residualSecrets(sg.text));
    const pre = h('ol', { class: 'ai-preview original' }, ...segments.map((sg) => h('li', null, sg.text)));
    if (left.length) { box.replaceChildren(head, pre, h('p', { class: 'banner err' }, ico('alert'), t('ai.secret', { k: [...new Set(left)].join(', ') }))); return; }
    const request = { schemaVersion: '1.0', language: getLang(), analysisKind: 'message', segments, knownSignals: local.signals.filter((/** @type {any} */ x) => x.source === 'rules').map((/** @type {any} */ x) => ({ id: x.id, evidenceIds: [] })) };
    box.replaceChildren(head, h('p', { class: 'small' }, t('ai.preview')), pre, h('p', { class: 'small muted' }, t('ai.provider', { p: st.provider, m: st.model })),
      h('div', { class: 'row' },
        h('button', { class: 'btn btn-primary', type: 'button', 'data-ai': 'send', onclick: () => send(request, originals) }, t('ai.send')),
        h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => startView() }, t('ai.cancel'))));
  }

  function auto() {
    const { segments, originals } = buildSegments(rawText);
    const left = segments.flatMap((sg) => residualSecrets(sg.text));
    if (left.length) { box.replaceChildren(head, h('p', { class: 'banner err' }, ico('alert'), t('ai.secret', { k: [...new Set(left)].join(', ') }))); return; }
    const request = { schemaVersion: '1.0', language: getLang(), analysisKind: 'message', segments, knownSignals: local.signals.filter((/** @type {any} */ x) => x.source === 'rules').map((/** @type {any} */ x) => ({ id: x.id, evidenceIds: [] })) };
    send(request, originals, true);
  }

  /** @param {any} request @param {Record<string,string>} originals @param {boolean} [standing] */
  async function send(request, originals, standing = false) {
    box.replaceChildren(head, h('p', { class: 'muted' }, t(standing ? 'ai.onprem.auto' : 'ai.running')));
    let res;
    try { res = await api.aiAnalyse(request, standing); } catch (e) {
      const code = /** @type {any} */ (e)?.code;
      box.replaceChildren(head, h('p', { class: 'banner warn' }, ico('alert'), code === 'ai_quota' ? t('ai.quota') : code === 'ai_residual_secret' ? t('ai.secret', { k: '—' }) : t('ai.unavailable', { r: code || 'error' })));
      return;
    }
    if (res.status === 'unavailable' || res.status === 'partial') {
      box.replaceChildren(head, h('p', { class: 'banner warn' }, ico('alert'), res.status === 'partial' ? t('ai.partial') : t('ai.unavailable', { r: res.reason })), replyBlock(res.result.replyDraft));
      return;
    }
    const v = res.result;
    const fused = fuse(local, v);
    const obs = v.observations.length
      ? h('ul', { class: 'signals' }, ...v.observations.map((/** @type {any} */ ob) => h('li', { class: 'signal' }, h('strong', null, t(`aiobs.${ob.type}`)), h('span', { class: 'small muted' }, ` · ${t(`aistr.${ob.strength}`)}`),
        ...ob.evidenceIds.map((/** @type {string} */ id) => h('q', { class: 'pii small' }, maskedText(originals[id] || ''))))))
      : h('p', { class: 'muted' }, t('ai.none'));
    box.replaceChildren(head,
      h('p', { class: `lv lv-${fused.level}` }, h('strong', null, t('ai.fused', { l: t(`level.${fused.level}`) }))),
      h('h4', null, t('ai.obs')), obs,
      v.missingInformation.length ? h('div', null, h('h4', null, t('ai.missing')), h('ul', { class: 'list' }, ...v.missingInformation.map((/** @type {string} */ m) => h('li', { class: 'item' }, m)))) : '',
      v.suggestedActionIds.length ? h('ol', { class: 'recs' }, ...v.suggestedActionIds.map((/** @type {string} */ a) => h('li', null, t(`aiact.${a}`)))) : '',
      h('p', { class: 'small muted' }, t('ai.uncertainty', { u: t(`unc.${v.uncertainty}`) }), ` · ${res.provider}/${res.model} · ${res.promptVersion}`),
      replyBlock(v.replyDraft));
  }

  /** @param {string} text */
  function replyBlock(text) {
    return h('div', null, h('h4', null, t('ai.reply')), h('p', { class: 'original' }, text),
      h('button', { class: 'btn btn-sm', type: 'button', onclick: async () => { try { await navigator.clipboard.writeText(text); toast(t('result.copied')); } catch { /* clipboard blocked */ } } }, ico('copy'), t('result.copy')));
  }
  return box;
}

export { LEVEL_ICON, api };
