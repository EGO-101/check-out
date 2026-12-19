// @ts-check
/** Purchase Sessions + CHECK-OUT Intelligence (one verdict across several checks). */
import * as api from '../api.js';
import * as store from '../store.js';
import { t, when, sigParams } from '../i18n/index.js';
import { h, ico, levelChip, confirm, toast, signalItem, meter } from '../ui.js';
import { intelligence } from '../../../../packages/risk/checks.js';

const RX_PHONE = /\+\d{1,3} \d{2} ••• •• \d{2}/g;
const RX_USER = /(?<![\w@])@[A-Za-z][A-Za-z0-9_]{3,31}\b/g;

/** Where a stored rule id came from (rows keep ids only). @param {string} id */
function sourceOf(id) {
  if (id === 'rep_demo') return 'demo';
  if (id === 'rep_community') return 'community';
  if (id === 'link_official') return 'official_list';
  if (/^(card_|phone_|user_invalid|link_invalid)/.test(id)) return 'format';
  if (/^msg_(urgent|pay_before|needs)/.test(id)) return 'analysis';
  return 'rules';
}

/**
 * Rebuild comparable facts from stored (masked) scan rows: card last-4s and domains.
 * @param {any[]} scans
 */
export function sessionIntel(scans) {
  const items = scans.map((s) => {
    const sum = String(s.summary || '');
    const last4 = [...sum.matchAll(/\d{4} •••• (?:•••• )?(\d{4})/g)].map((m) => m[1]);
    const phones = [...sum.matchAll(RX_PHONE)].map((m) => ({ display: m[0] }));
    const usernames = [...sum.matchAll(RX_USER)].map((m) => m[0]);
    const domains = [...sum.replace(RX_USER, ' ').matchAll(/(?<![@\w])([a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,})(?![\w])/gi)].map((m) => m[1].toLowerCase());
    return { kind: s.kind, result: /** @type {any} */ ({ level: s.level, signals: (s.signals || []).map((/** @type {any} */ x) => ({ ...x, source: sourceOf(x.id) })), extra: { elements: { cards: last4.map((l) => ({ last4: l })), phones, usernames, links: domains.map((d) => ({ domain: d })) } } }) };
  });
  return intelligence(items);
}

export async function renderSessions() {
  const list = h('ul', { class: 'list' }, h('li', { class: 'skel' }));
  const active = store.activeSession();
  const load = async () => {
    try {
      const all = await api.sessions();
      if (!all.length) { list.replaceChildren(h('li', { class: 'empty' }, ico('folder'), t('session.empty'))); return; }
      list.replaceChildren(...all.map((/** @type {any} */ s) => {
        const worst = ['high', 'caution', 'low', 'unknown'].find((l) => s.levels.includes(l)) || 'unknown';
        return h('li', { class: 'item' },
          h('span', { class: `dot lv lv-${worst}`, 'aria-hidden': 'true' }),
          h('a', { class: 'item-main', href: `#/sessions/${encodeURIComponent(s.id)}` }, h('strong', null, s.title, s.id === active ? h('span', { class: 'small muted' }, ` · ${t('session.active')}`) : ''), h('span', null, `${t('session.scans', { n: s.scanCount })} · ${when(s.updatedAt)}${s.decision ? ' · ' + t(`session.decision.${s.decision}`) : ''}`)),
          s.levels.length ? levelChip(worst) : null);
      }));
    } catch (e) { list.replaceChildren(h('li', { class: 'banner err' }, ico('alert'), t('state.error', { msg: /** @type {any} */ (e).code }))); }
  };
  const title = /** @type {HTMLInputElement} */ (h('input', { class: 'input', id: 'sess-title', placeholder: t('session.new.ph'), maxlength: '80' }));
  const err = h('p', { class: 'field-error', role: 'alert' });
  const form = h('form', { class: 'glass card stack', novalidate: true },
    h('div', { class: 'field' }, h('label', { for: 'sess-title' }, t('session.new')), title), err,
    h('button', { class: 'btn btn-primary', type: 'submit' }, ico('plus'), t('session.create')),
    api.signedIn() ? null : h('p', { class: 'small muted' }, t('session.where.local')));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (title.value.trim().length < 2) { err.textContent = t('common.required'); title.focus(); return; }
    try { const s = await api.createSession(title.value.trim()); location.hash = `#/sessions/${encodeURIComponent(s.id)}`; } catch (x) { err.textContent = t('state.error', { msg: /** @type {any} */ (x).code }); }
  });
  load();
  return h('section', { class: 'view', 'aria-labelledby': 'ss-h' }, h('div', { class: 'view-head' }, h('h1', { id: 'ss-h' }, t('session.title'))), h('div', { class: 'grid-2' }, form, h('div', { class: 'stack' }, list)));
}

/** @param {string} id */
export async function renderSession(id) {
  const s = await api.session(id);
  const isActive = store.activeSession() === s.id;
  const scans = s.scans || [];
  const intel = scans.length ? sessionIntel(scans) : null;
  const m = meter();
  if (intel) setTimeout(() => m.set(intel.level, intel.score), 60);

  const intelBox = h('section', { class: 'glass card stack', 'aria-labelledby': 'intel-h' },
    h('h2', { id: 'intel-h' }, t('session.intel')),
    intel ? h('div', { class: 'reveal' },
      h('div', { class: 'reveal-side' }, m.el, h('div', { class: `verdict lv lv-${intel.level}` }, h('h2', null, t(`level.${intel.level}`)), h('p', null, t(`level.${intel.level}.d`)))),
      h('div', { class: 'stack' },
        h('p', { class: 'small muted' }, t('session.intel.d')),
        h('ul', { class: 'intel-list' }, ...intel.checks.map((c) => h('li', null, h('span', { class: `dot lv lv-${c.ok ? 'low' : 'caution'}`, 'aria-hidden': 'true' }), h('span', { class: 'pii' }, t(`intel.${c.id}`, c.params || {}))))),
        h('ul', { class: 'signals' }, ...intel.signals.filter((x) => x.sev === 'high' || x.sev === 'medium').slice(0, 8).map((x, i) => signalItem(x, i))))) : h('p', { class: 'muted' }, t('session.intel.empty')));

  const timeline = h('ol', { class: 'timeline' }, ...(s.events || []).map((/** @type {any} */ e) => {
    const scan = e.scanId ? scans.find((/** @type {any} */ x) => x.id === e.scanId) : null;
    return h('li', null, h('time', null, when(e.at)),
      h('strong', null, t(`session.ev.${e.type}`)),
      scan ? h('span', null, ' · ', t(`kind.${scan.kind}`), ' ', levelChip(scan.level), scan.summary ? h('span', { class: 'small muted pii' }, ` ${scan.summary}`) : '') : '',
      e.type === 'note' ? h('p', { class: 'small' }, e.text) : '',
      e.type === 'decision' ? h('span', null, ' · ', t(`session.decision.${e.text}`)) : '');
  }));

  const note = /** @type {HTMLInputElement} */ (h('input', { class: 'input', id: 'sess-note', maxlength: '140', placeholder: t('session.note.ph') }));
  const noteForm = h('form', { class: 'row' }, h('label', { class: 'sr-only', for: 'sess-note' }, t('session.note')), note, h('button', { class: 'btn btn-sm', type: 'submit' }, ico('plus'), t('session.note')));
  noteForm.addEventListener('submit', async (e) => { e.preventDefault(); if (!note.value.trim()) return; await api.addNote(s.id, note.value.trim()); location.hash = `#/sessions/${encodeURIComponent(s.id)}?n=${Date.now()}`; });

  const decide = h('section', { class: 'glass card stack' }, h('h2', null, t('session.decide')), h('p', { class: 'small muted' }, t('session.decide.d')),
    h('div', { class: 'seg', role: 'group', 'aria-label': t('session.decide') }, ...['paid', 'cancelled', 'postponed'].map((d) => h('button', { type: 'button', 'aria-pressed': String(s.decision === d), onclick: async () => { await api.decide(s.id, d); location.hash = `#/sessions/${encodeURIComponent(s.id)}?d=${d}`; } }, t(`session.decision.${d}`)))));

  return h('section', { class: 'view', 'aria-labelledby': 'sd-h' },
    h('div', { class: 'view-head' }, h('a', { class: 'icon-btn', href: '#/sessions', 'aria-label': t('common.back') }, ico('back')), h('h1', { id: 'sd-h' }, s.title)),
    h('div', { class: 'row' },
      h('a', { class: 'btn btn-primary', href: '#/scan', onclick: () => store.setActiveSession(s.id) }, ico('plus'), t('session.addCheck')),
      h('button', { class: 'btn', type: 'button', onclick: () => { store.setActiveSession(isActive ? null : s.id); toast(isActive ? t('session.deactivate') : t('session.active')); location.hash = `#/sessions/${encodeURIComponent(s.id)}?a=${Date.now()}`; } }, isActive ? t('session.deactivate') : t('session.activate')),
      h('button', { class: 'btn btn-danger', type: 'button', onclick: async () => { if (await confirm(t('session.delete.confirm', { n: scans.length }), t('session.delete'))) { await api.removeSession(s.id); location.hash = '#/sessions'; } } }, ico('trash'), t('session.delete'))),
    intelBox,
    h('div', { class: 'grid-2' },
      h('section', { class: 'glass card stack' }, h('h2', null, t('session.timeline')), timeline, noteForm),
      decide));
}

export { sigParams };
