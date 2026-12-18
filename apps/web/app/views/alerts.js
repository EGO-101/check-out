// @ts-check
import * as api from '../api.js';
import { t, when, has } from '../i18n/index.js';
import { h, ico } from '../ui.js';

export async function renderAlerts() {
  const pub = h('ul', { class: 'list' }, h('li', { class: 'skel' }), h('li', { class: 'skel' }));
  const mine = h('div', { class: 'stack' });
  api.alerts().then((list) => {
    if (!list.length) { pub.replaceChildren(h('li', { class: 'empty' }, ico('bell'), t('alerts.empty'))); return; }
    pub.replaceChildren(...list.map((/** @type {any} */ a) => h('li', { class: `item lv lv-${a.level === 'info' ? 'unknown' : a.level}` },
      h('span', { class: 'dot', 'aria-hidden': 'true' }),
      h('div', { class: 'item-main' }, h('strong', null, has(a.title) ? t(a.title) : a.title), h('p', { class: 'small muted' }, has(a.body) ? t(a.body) : a.body), h('span', null, when(a.at))))));
  }).catch(() => pub.replaceChildren(h('li', { class: 'banner warn' }, ico('alert'), navigator.onLine ? t('state.serverDown') : t('state.offline'))));

  if (!api.signedIn()) {
    mine.replaceChildren(h('p', { class: 'banner' }, ico('info'), t('alerts.mine.signin'), ' ', h('a', { href: '#/auth/signin' }, t('profile.signin'))));
  } else {
    api.notifications().then((list) => {
      const items = list.map((/** @type {any} */ n) => h('li', { class: 'item' }, h('span', { class: `dot lv ${n.read ? 'lv-unknown' : 'lv-low'}`, 'aria-hidden': 'true' }),
        h('div', { class: 'item-main' }, h('strong', null, t(`notif.${n.type}`)), h('span', null, `${n.params?.id || ''} · ${when(n.at)}`))));
      mine.replaceChildren(
        list.length ? h('ul', { class: 'list' }, ...items) : h('p', { class: 'empty' }, t('alerts.empty')),
        list.some((/** @type {any} */ n) => !n.read) ? h('button', { class: 'btn btn-sm', type: 'button', onclick: async () => { await api.markRead(); location.hash = '#/alerts'; } }, ico('check'), t('alerts.markRead')) : '');
    }).catch(() => mine.replaceChildren(h('p', { class: 'banner warn' }, ico('alert'), t('state.serverDown'))));
  }
  return h('section', { class: 'view', 'aria-labelledby': 'al-h' },
    h('div', { class: 'view-head' }, h('h1', { id: 'al-h' }, t('alerts.title')), h('a', { class: 'btn btn-sm', href: '#/report' }, ico('flag'), t('report.title'))),
    h('div', { class: 'grid-2' },
      h('section', { class: 'section' }, h('h2', null, t('alerts.public')), pub),
      h('section', { class: 'section' }, h('h2', null, t('alerts.mine')), mine)));
}
