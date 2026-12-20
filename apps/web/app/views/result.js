// @ts-check
/**
 * Live Risk Reveal. Four distinct states: checking → result ready | not enough information | error.
 * Left (desktop) / first (phone): state, indicator, verdict, recommendation, «New check».
 * Right / after: the evidence. The animation only presents a finished result; it never delays or invents one.
 */
import * as api from '../api.js';
import * as store from '../store.js';
import { run, maskedText } from '../runner.js';
import { t, when } from '../i18n/index.js';
import { h, ico, meter, signalItem, stagger, levelChip, toast, announce, haptic, LEVEL_ICON } from '../ui.js';
import { setReportPrefill } from './report.js';
import { simpleCard } from './extra.js';
import { buildSegments, residualSecrets } from '../../../../packages/ai-contract/contract.js';
import { fuse } from '../../../../packages/risk/fusion.js';
import { contractView } from '../../../../packages/risk/quickscan.js';
import { getLang } from '../i18n/index.js';

const STAGES = { id: ['parse', 'rules', 'reputation', 'done'], local: ['parse', 'local', 'reputation', 'done'] };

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
  const verdict = h('div', { class: 'verdict', 'aria-live': 'polite' }, h('p', { class: 'muted small' }, t('stage.parse')));
  const stages = h('ul', { class: 'stages', 'aria-label': t('result.state.checking') }, ...order.map((s) => stageEls[s]), offlineEl);
  const side = h('div', { class: 'glass reveal-side', 'aria-busy': 'true' }, h('div', { class: 'reveal-summary' }, stateLine, m.el, verdict), stages);
  const body = h('div', { class: 'stack reveal-body' }, h('div', { class: 'skel' }), h('div', { class: 'skel' }));
  const root = h('div', { class: `reveal${o.compact ? ' compact' : ''}`, 'data-state': 'checking' }, side, body);
  /** @param {string} state @param {string} icon @param {string} text */
  const setState = (state, icon, text) => { root.dataset.state = state; stateLine.dataset.state = state; stateLine.replaceChildren(ico(icon), text); };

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
    side.removeAttribute('aria-busy');
    m.set(result.level, result.score);
    // «not enough information» is its own state: grey, question mark, empty ring — never shown as "safe"
    if (result.level === 'unknown') { stateLine.remove(); root.dataset.state = 'insufficient'; } else setState('ready', 'check', t('result.state.ready'));
    verdict.replaceChildren(
      h('h2', null, ico(/** @type {any} */ (LEVEL_ICON)[result.level] || 'question'), t(`level.${result.level}`)),
      h('p', { class: 'lead' }, t(`level.${result.level}.d`)),
      h('p', { class: 'small muted' }, t('score.note')));
    verdict.classList.add('lv', `lv-${result.level}`, 'enter');
    // MVP-040: surface-independent level (without reputation) for cross-surface checks
    if (result.quickscan) { const q = contractView(result); verdict.dataset.quickLevel = q.level; verdict.dataset.quickContract = q.contract; }
    announce(`${t(`level.${result.level}`)}. ${t(`level.${result.level}.d`)}`);
    side.insertBefore(sideBlocks(result, o), stages);
    // A30 Simple mode: one plain card first; the full details stay one tap away
    if (store.prefs().simpleMode) body.replaceChildren(simpleCard(result.level), h('details', { class: 'glass card' }, h('summary', null, t('simple.more')), ...details(result, o, offline, saved)));
    else body.replaceChildren(...details(result, o, offline, saved));
    o.onDone?.(result);
  }).catch((e) => {
    side.removeAttribute('aria-busy');
    m.set('unknown', 0);
    setState('error', 'alert', t('result.state.error'));
    const retry = o.onRetry || o.onAgain;
    verdict.replaceChildren(
      h('p', { class: 'banner err', role: 'alert' }, ico('alert'), t('state.error', { msg: e?.code || e?.message || 'error' })),
      o.onRetry ? h('p', { class: 'small muted' }, t('result.error.kept')) : '');
    if (retry) side.insertBefore(h('div', { class: 'side-actions' }, h('button', { class: 'btn btn-primary', type: 'button', 'data-result': 'retry', onclick: () => retry() }, ico('history'), t('state.retry'))), stages);
    body.replaceChildren();
    o.onDone?.(null);
  });
  return root;
}

/** Left column after the verdict: what to do now, then the actions («New check» first). @param {any} r @param {any} o */
function sideBlocks(r, o) {
  const frag = document.createDocumentFragment();
  if (r.recommendations?.length) {
    frag.append(h('section', { class: 'side-block enter', 'aria-labelledby': 'recs-h' },
      h('h3', { id: 'recs-h' }, t('result.recs')),
      h('ol', { class: 'recs' }, ...r.recommendations.map((/** @type {string} */ k) => h('li', null, t(`rec.${k}`))))));
  }
  const actions = h('div', { class: 'side-actions side-block enter' });
  if (o.onAgain) actions.append(h('button', { class: 'btn btn-primary', type: 'button', 'data-result': 'again', onclick: () => o.onAgain?.() }, ico('plus'), t('result.again')));
  if (r.level === 'high' || r.level === 'caution') {
    actions.append(h('button', { class: 'btn', type: 'button', onclick: () => { if (o.prefill) setReportPrefill(o.prefill); location.hash = '#/report'; } }, ico('flag'), t('result.report')));
  }
  if (!o.sessionId && !o.compact) actions.append(h('a', { class: 'btn btn-ghost', href: '#/sessions' }, ico('folder'), t('result.toSession')));
  if (actions.childElementCount) frag.append(actions);
  return frag;
}

/** Right column: the evidence. @param {any} r @param {any} o @param {boolean} offline @param {any} saved */
function details(r, o, offline, saved) {
  const out = [];
  if (offline) out.push(h('p', { class: 'banner warn' }, ico('alert'), t('state.serverDown')));
  if (r.demo) out.push(h('p', { class: 'banner' }, h('span', { class: 'demo-tag' }, 'DEMO'), t('result.demo')));

  const sigs = r.signals.filter((/** @type {any} */ s) => s.sev !== 'info' || ['link_official', 'card_network', 'phone_uz', 'card_no_source', 'rep_unavailable', 'msg_card_in_text'].includes(s.id));
  const list = h('ul', { class: 'signals' }, ...sigs.map((/** @type {any} */ s, /** @type {number} */ i) => signalItem(s, i)));
  // summary first, then the first evidence cards 50 ms apart
  stagger(list, 50, { max: 5, delay: 120 });
  out.push(h('section', { class: 'section', 'aria-labelledby': 'sig-h' }, h('h3', { id: 'sig-h' }, t('result.signals')), sigs.length ? list : h('p', { class: 'muted' }, t('result.signals.none'))));

  const a = r.extra?.analysis;
  if (a && (o.kind === 'message' || o.kind === 'screenshot') && o.rawText) {
    const text = maskedText(o.rawText);
    const ranges = (a.evidence || []).map((/** @type {any} */ e) => [e.start, e.end]).sort((x, y) => x[0] - y[0]);
    const parts = []; let pos = 0;
    for (const [s, e] of ranges) { if (s < pos) continue; if (s > pos) parts.push(text.slice(pos, s)); parts.push(h('mark', null, text.slice(s, e))); pos = e; }
    if (pos < text.length) parts.push(text.slice(pos));
    out.push(h('section', { class: 'section' }, h('h3', null, t('result.evidence')), h('div', { class: 'original pii' }, ...parts)));
    const el = r.extra.elements;
    const items = [...el.links.map((/** @type {any} */ l) => `${t('kind.link')}: ${l.domain || l.display}`), ...el.phones.map((/** @type {any} */ p) => `${t('kind.phone')}: ${p.display}`), ...el.cards.map((/** @type {any} */ c) => `${t('kind.card')}: ${c.masked} (${t(`network.${c.network}`)})`), ...el.usernames.map((/** @type {any} */ u) => `${t('kind.username')}: ${u}`)];
    if (items.length) out.push(h('section', { class: 'section' }, h('h3', null, t('result.elements')), h('ul', { class: 'list' }, ...items.map((x) => h('li', { class: 'item pii' }, x)))));
    if (a.reply) {
      const reply = h('p', { class: 'original' }, a.reply);
      out.push(h('section', { class: 'section' }, h('h3', null, t('result.reply')), reply,
        h('div', null, h('button', { class: 'btn btn-sm', type: 'button', onclick: async () => { try { await navigator.clipboard.writeText(a.reply); toast(t('result.copied')); } catch { /* clipboard blocked */ } } }, ico('copy'), t('result.copy')))));
    }
  }
  if ((o.kind === 'message' || o.kind === 'screenshot') && o.rawText && !offline) {
    // MVP-024: "never" in the Privacy Center means the AI offer is not even shown.
    if (store.prefs().aiConsent === 'never') out.push(h('p', { class: 'small muted' }, ico('lock'), ' ', t('ai.off.user'), ' ', h('a', { href: '#/profile/privacy' }, t('privacy.title'))));
    else out.push(aiSection(r, o.rawText));
  }
  if (r.extra?.parts) {
    out.push(h('section', { class: 'section' }, h('h3', null, t('kind.seller')), h('ul', { class: 'list' }, ...r.extra.parts.map((/** @type {any} */ p) => h('li', { class: 'item' }, h('div', { class: 'item-main' }, h('strong', null, t(`kind.${p.kind}`)), h('span', { class: 'pii' }, p.subject || '')), levelChip(p.level))))));
  }

  out.push(h('section', { class: 'section glass card', 'aria-labelledby': 'det-h' },
    h('h3', { id: 'det-h' }, t('result.meta')),
    h('dl', { class: 'kv' },
      r.subject && !['message', 'screenshot'].includes(r.kind) ? [h('dt', null, t('result.subject')), h('dd', { class: 'pii' }, r.subject)] : null,
      h('dt', null, t('result.sources')), h('dd', null, (r.sources.length ? r.sources : ['rules']).map((/** @type {string} */ s) => t(`source.${s}`)).join(', ')),
      h('dt', null, t('result.time')), h('dd', null, when(r.checkedAt))),
    h('p', { class: 'small muted' }, saved ? t('result.saved') : store.prefs().saveHistory ? '' : t('result.notSaved'))));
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
