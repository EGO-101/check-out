// @ts-check
import * as api from '../api.js';
import * as store from '../store.js';
import { t, when, num } from '../i18n/index.js';
import { h, ico, levelChip, confirm, toast } from '../ui.js';

const KINDS = ['link', 'card', 'phone', 'username', 'message', 'screenshot', 'seller'];
const LEVELS = ['high', 'caution', 'low', 'unknown'];

export async function renderHistory() {
  const f = { kind: '', level: '', q: '', from: '', to: '', sort: 'newest' };
  let sequence = 0;
  const list = h('ul', { class: 'list', 'aria-live': 'polite' });
  const summary = h('div', { class: 'history-summary', 'aria-live': 'polite' });
  const actionError = h('p', { class: 'field-error', role: 'alert' });
  const where = h('p', { class: 'small muted' }, api.signedIn() ? t('history.where.account') : t('history.where.local'));
  const offNote = store.prefs().saveHistory ? null : h('p', { class: 'banner' }, ico('info'), t('history.off'), ' ', h('a', { href: '#/profile/privacy' }, t('profile.privacy')));

  async function load() {
    const request = ++sequence;
    list.setAttribute('aria-busy', 'true');
    summary.replaceChildren();
    list.replaceChildren(h('li', { class: 'skel' }), h('li', { class: 'skel' }), h('li', { class: 'skel' }));
    try {
      if (f.from && f.to && f.from > f.to) throw { code: t('history.date.invalid') };
      const items = await api.history({ ...f });
      if (request !== sequence) return;
      list.removeAttribute('aria-busy');
      summary.replaceChildren(h('div', { class: 'glass card history-stat' }, h('strong', { class: 'num' }, num(items.length)), h('span', null, t('history.shown'))),
        ...LEVELS.map((level) => h('div', { class: `glass card history-stat lv lv-${level}` }, h('strong', { class: 'num' }, num(items.filter((/** @type {any} */ it) => it.level === level).length)), h('span', null, t(`level.${level}`)))));
      const filtered = f.kind || f.level || f.q || f.from || f.to;
      if (!items.length) { list.replaceChildren(h('li', { class: 'empty' }, ico('history'), h('p', null, filtered ? t('history.empty.filtered') : t('history.empty')), filtered ? null : h('a', { class: 'btn btn-primary', href: '#/scan' }, ico('scan'), t('home.scanner')))); return; }
      list.replaceChildren(...items.map((/** @type {any} */ it) => h('li', { class: 'glass history-entry' },
        h('div', { class: 'item' },
          h('span', { class: `dot lv lv-${it.level}`, 'aria-hidden': 'true' }),
          h('div', { class: 'item-main' },
            h('strong', null, t(`kind.${it.kind}`)),
            h('span', { class: 'pii' }, [it.summary, when(it.at)].filter(Boolean).join(' · '))),
          it.demo ? h('span', { class: 'demo-tag' }, 'DEMO') : null,
          levelChip(it.level),
          h('button', { class: 'icon-btn', type: 'button', 'aria-label': `${t('history.delete')}: ${t(`kind.${it.kind}`)}, ${when(it.at)}`, onclick: async () => mutate(() => api.removeScan(it.id)) }, ico('trash'))),
        h('details', { class: 'history-detail' }, h('summary', null, t('history.details')),
          h('p', { class: 'small muted' }, `${t('score.label')}: ${it.level === 'unknown' ? '—' : it.score + '/100'} · ${when(it.at)}`),
          it.signals?.length ? h('ul', { class: 'history-signals' }, ...it.signals.map((/** @type {any} */ s) => h('li', null, t(`sig.${s.id}.t`).replace(/\{\w+\}/g, '—')))) : h('p', { class: 'small muted' }, t('history.noSignals'))))));
    } catch (e) {
      if (request !== sequence) return;
      list.removeAttribute('aria-busy');
      list.replaceChildren(h('li', { class: 'banner err' }, ico('alert'), t('state.error', { msg: /** @type {any} */ (e).code }), h('button', { class: 'btn btn-sm', type: 'button', onclick: load }, t('state.retry'))));
    }
  }
  /** @param {() => Promise<void>} action */
  async function mutate(action) {
    actionError.textContent = '';
    try { await action(); await load(); }
    catch (e) { actionError.textContent = t('state.error', { msg: /** @type {any} */ (e).code || 'error' }); }
  }

  const search = /** @type {HTMLInputElement} */ (h('input', { class: 'input', type: 'search', id: 'h-q', placeholder: t('history.search') }));
  let timer = 0;
  search.addEventListener('input', () => { clearTimeout(timer); timer = /** @type {any} */ (setTimeout(() => { f.q = search.value.trim(); load(); }, 250)); });
  const sel = (/** @type {string} */ id, /** @type {string} */ label, /** @type {string[]} */ opts, /** @type {(v:string)=>string} */ txt, /** @type {'kind'|'level'|'sort'} */ key) => {
    const s = /** @type {HTMLSelectElement} */ (h('select', { class: 'input', id }, key === 'sort' ? null : h('option', { value: '' }, t('history.filter.all')), ...opts.map((o) => h('option', { value: o }, txt(o)))));
    s.addEventListener('change', () => { f[key] = s.value; load(); });
    return h('div', { class: 'field' }, h('label', { for: id }, label), s);
  };
  const date = (/** @type {'from'|'to'} */ key) => {
    const id = `h-${key}`;
    const el = /** @type {HTMLInputElement} */ (h('input', { type: 'date', class: 'input', id }));
    el.addEventListener('change', () => { f[key] = el.value; load(); });
    return h('div', { class: 'field' }, h('label', { for: id }, t(`history.date.${key}`)), el);
  };
  const filters = h('div', { class: 'glass card history-filters' },
    h('div', { class: 'field' }, h('label', { for: 'h-q' }, t('history.search')), search),
    sel('h-kind', t('history.filter.kind'), KINDS, (k) => t(`kind.${k}`), 'kind'), sel('h-level', t('history.filter.level'), LEVELS, (l) => t(`level.${l}`), 'level'),
    date('from'), date('to'), sel('h-sort', t('history.sort'), ['newest', 'oldest', 'score'], (s) => t(`history.sort.${s}`), 'sort'));
  const clear = h('button', { class: 'btn btn-danger', type: 'button', onclick: async () => { if (await confirm(t('history.clear.confirm'), t('history.clear'))) await mutate(async () => { await api.clearHistory(); toast(t('history.cleared')); }); } }, ico('trash'), t('history.clear'));
  load();
  return h('section', { class: 'view', 'aria-labelledby': 'h-h' },
    h('div', { class: 'view-head' }, h('h1', { id: 'h-h' }, t('history.title')), h('a', { class: 'btn btn-sm', href: '#/dashboard' }, ico('chart'), t('profile.dashboard'))),
    where, offNote, filters, h('p', { class: 'small muted' }, t('history.stats.scope')), summary, list, actionError, h('div', { class: 'row' }, clear));
}
