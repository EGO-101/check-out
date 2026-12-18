// @ts-check
import * as api from '../api.js';
import * as store from '../store.js';
import { t, when } from '../i18n/index.js';
import { h, ico, levelChip, confirm, toast } from '../ui.js';

const KINDS = ['link', 'card', 'phone', 'username', 'message', 'screenshot', 'seller'];
const LEVELS = ['high', 'caution', 'low', 'unknown'];

export async function renderHistory() {
  const f = { kind: '', level: '', q: '' };
  const list = h('ul', { class: 'list', 'aria-live': 'polite' });
  const where = h('p', { class: 'small muted' }, api.signedIn() ? t('history.where.account') : t('history.where.local'));
  const offNote = store.prefs().saveHistory ? null : h('p', { class: 'banner' }, ico('info'), t('history.off'), ' ', h('a', { href: '#/profile/privacy' }, t('profile.privacy')));

  async function load() {
    list.setAttribute('aria-busy', 'true');
    list.replaceChildren(h('li', { class: 'skel' }), h('li', { class: 'skel' }), h('li', { class: 'skel' }));
    try {
      const items = await api.history(f);
      list.removeAttribute('aria-busy');
      if (!items.length) { list.replaceChildren(h('li', { class: 'empty' }, ico('history'), h('p', null, f.kind || f.level || f.q ? t('history.empty.filtered') : t('history.empty')), f.kind || f.level || f.q ? null : h('a', { class: 'btn btn-primary', href: '#/scan' }, ico('scan'), t('home.scanner')))); return; }
      list.replaceChildren(...items.map((/** @type {any} */ it) => h('li', { class: 'item' },
        h('span', { class: `dot lv lv-${it.level}`, 'aria-hidden': 'true' }),
        h('div', { class: 'item-main' },
          h('strong', null, t(`kind.${it.kind}`), it.signals?.length ? h('span', { class: 'small muted' }, ` · ${it.signals.filter((/** @type {any} */ s) => s.sev !== 'info').map((/** @type {any} */ s) => t(`sig.${s.id}.t`, {})).slice(0, 2).join(', ')}`) : null),
          h('span', { class: 'pii' }, [it.summary, when(it.at)].filter(Boolean).join(' · '))),
        it.demo ? h('span', { class: 'demo-tag' }, 'DEMO') : null,
        levelChip(it.level),
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': `${t('history.delete')}: ${t(`kind.${it.kind}`)}, ${when(it.at)}`, onclick: async () => { await api.removeScan(it.id); load(); } }, ico('trash')))));
    } catch (e) {
      list.removeAttribute('aria-busy');
      list.replaceChildren(h('li', { class: 'banner err' }, ico('alert'), t('state.error', { msg: /** @type {any} */ (e).code }), h('button', { class: 'btn btn-sm', type: 'button', onclick: load }, t('state.retry'))));
    }
  }

  const search = /** @type {HTMLInputElement} */ (h('input', { class: 'input', type: 'search', id: 'h-q', placeholder: t('history.search') }));
  let timer = 0;
  search.addEventListener('input', () => { clearTimeout(timer); timer = /** @type {any} */ (setTimeout(() => { f.q = search.value.trim(); load(); }, 250)); });
  const sel = (/** @type {string} */ id, /** @type {string} */ label, /** @type {string[]} */ opts, /** @type {(v:string)=>string} */ txt, /** @type {'kind'|'level'} */ key) => {
    const s = /** @type {HTMLSelectElement} */ (h('select', { class: 'input', id }, h('option', { value: '' }, t('history.filter.all')), ...opts.map((o) => h('option', { value: o }, txt(o)))));
    s.addEventListener('change', () => { f[key] = s.value; load(); });
    return h('div', { class: 'field' }, h('label', { for: id }, label), s);
  };
  const filters = h('div', { class: 'glass card grid-2' },
    h('div', { class: 'field' }, h('label', { for: 'h-q' }, t('history.search')), search),
    h('div', { class: 'grid-2' }, sel('h-kind', t('history.filter.kind'), KINDS, (k) => t(`kind.${k}`), 'kind'), sel('h-level', t('history.filter.level'), LEVELS, (l) => t(`level.${l}`), 'level')));
  const clear = h('button', { class: 'btn btn-danger', type: 'button', onclick: async () => { if (await confirm(t('history.clear.confirm'), t('history.clear'))) { await api.clearHistory(); toast(t('history.cleared')); load(); } } }, ico('trash'), t('history.clear'));
  load();
  return h('section', { class: 'view', 'aria-labelledby': 'h-h' },
    h('div', { class: 'view-head' }, h('h1', { id: 'h-h' }, t('history.title')), h('a', { class: 'btn btn-sm', href: '#/dashboard' }, ico('chart'), t('profile.dashboard'))),
    where, offNote, filters, list, h('div', { class: 'row' }, clear));
}
