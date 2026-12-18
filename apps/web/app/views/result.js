// @ts-check
/**
 * Live Risk Reveal. Stage 1: the lens scans while the real check runs and its real stages tick.
 * Stage 2: signals appear one by one. Stage 3: the indicator fills. Stage 4: the plain verdict.
 * The animation only presents a finished result; it never delays or invents one.
 */
import * as api from '../api.js';
import * as store from '../store.js';
import { run, maskedText } from '../runner.js';
import { t, when } from '../i18n/index.js';
import { h, ico, meter, signalItem, stagger, levelChip, toast, announce, haptic, LEVEL_ICON } from '../ui.js';
import { setReportPrefill } from './report.js';

const STAGES = { id: ['parse', 'rules', 'reputation', 'done'], local: ['parse', 'local', 'reputation', 'done'] };

/**
 * @param {{kind:string, input:any, rawText?:string, sessionId?:string|null, demo?:boolean, compact?:boolean, onAgain?:()=>void, onDone?:(r:any)=>void, prefill?:{targetKind:string, value:string}}} o
 * @returns {HTMLElement}
 */
export function renderReveal(o) {
  const local = ['message', 'screenshot', 'seller'].includes(o.kind);
  const order = local ? STAGES.local : STAGES.id;
  const stageEls = Object.fromEntries(order.map((s) => [s, h('li', { class: 'wait' }, t(`stage.${s}`))]));
  const offlineEl = h('li', { class: 'on', hidden: true }, t('stage.offline'));
  const m = meter();
  const verdict = h('div', { class: 'verdict', 'aria-live': 'polite' }, h('p', { class: 'muted small' }, t('stage.parse')));
  const side = h('div', { class: 'glass reveal-side' }, m.el, verdict, h('ul', { class: 'stages' }, ...order.map((s) => stageEls[s]), offlineEl));
  const body = h('div', { class: 'stack' }, h('div', { class: 'skel' }), h('div', { class: 'skel' }));
  const root = h('div', { class: 'reveal' }, side, body);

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
    verdict.replaceChildren(
      h('span', { class: `lv lv-${result.level}` }, h('h2', null, t(`level.${result.level}`))),
      h('p', null, t(`level.${result.level}.d`)),
      h('p', { class: 'small muted' }, t('score.note')));
    verdict.classList.add('lv', `lv-${result.level}`);
    announce(`${t(`level.${result.level}`)}. ${t(`level.${result.level}.d`)}`);
    body.replaceChildren(...details(result, o, offline, saved));
    o.onDone?.(result);
  }).catch((e) => {
    m.set('unknown', 0);
    verdict.replaceChildren(h('h2', null, t('level.unknown')), h('p', { class: 'banner err' }, ico('alert'), t('state.error', { msg: e?.code || e?.message || 'error' })));
    body.replaceChildren(h('button', { class: 'btn', type: 'button', onclick: () => o.onAgain?.() }, t('state.retry')));
    o.onDone?.(null);
  });
  return root;
}

/** @param {any} r @param {any} o @param {boolean} offline @param {any} saved */
function details(r, o, offline, saved) {
  const out = [];
  if (offline) out.push(h('p', { class: 'banner warn' }, ico('alert'), t('state.serverDown')));
  if (r.demo) out.push(h('p', { class: 'banner' }, h('span', { class: 'demo-tag' }, 'DEMO'), t('result.demo')));

  const sigs = r.signals.filter((/** @type {any} */ s) => s.sev !== 'info' || ['link_official', 'card_network', 'phone_uz', 'card_no_source', 'rep_unavailable', 'msg_card_in_text'].includes(s.id));
  const list = h('ul', { class: 'signals' }, ...sigs.map((/** @type {any} */ s, /** @type {number} */ i) => signalItem(s, i)));
  stagger(list, 160);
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
        h('button', { class: 'btn btn-sm', type: 'button', onclick: async () => { try { await navigator.clipboard.writeText(a.reply); toast(t('result.copied')); } catch { /* clipboard blocked */ } } }, ico('copy'), t('result.copy'))));
    }
  }
  if (r.extra?.parts) {
    out.push(h('section', { class: 'section' }, h('h3', null, t('kind.seller')), h('ul', { class: 'list' }, ...r.extra.parts.map((/** @type {any} */ p) => h('li', { class: 'item' }, h('div', { class: 'item-main' }, h('strong', null, t(`kind.${p.kind}`)), h('span', { class: 'pii' }, p.subject || '')), levelChip(p.level))))));
  }

  out.push(h('section', { class: 'section glass card' },
    h('h3', null, t('result.recs')),
    h('ol', { class: 'recs' }, ...r.recommendations.map((/** @type {string} */ k) => h('li', null, t(`rec.${k}`)))),
    h('dl', { class: 'kv' },
      r.subject && !['message', 'screenshot'].includes(r.kind) ? [h('dt', null, t('result.subject')), h('dd', { class: 'pii' }, r.subject)] : null,
      h('dt', null, t('result.sources')), h('dd', null, (r.sources.length ? r.sources : ['rules']).map((/** @type {string} */ s) => t(`source.${s}`)).join(', ')),
      h('dt', null, t('result.time')), h('dd', null, when(r.checkedAt))),
    h('p', { class: 'small muted' }, saved ? t('result.saved') : store.prefs().saveHistory ? '' : t('result.notSaved'))));

  const actions = h('div', { class: 'row' },
    h('button', { class: 'btn btn-primary', type: 'button', onclick: () => o.onAgain?.() }, ico('scan'), t('result.again')));
  if (r.level === 'high' || r.level === 'caution') {
    actions.append(h('button', { class: 'btn', type: 'button', onclick: () => { if (o.prefill) setReportPrefill(o.prefill); location.hash = '#/report'; } }, ico('flag'), t('result.report')));
  }
  if (!o.sessionId && !o.compact) actions.append(h('a', { class: 'btn btn-ghost', href: '#/sessions' }, ico('folder'), t('result.toSession')));
  out.push(actions);
  return out;
}

export { LEVEL_ICON, api };
