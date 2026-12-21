// @ts-check
import * as api from '../api.js';
import { t, when } from '../i18n/index.js';
import { h, ico, levelChip, KIND_ICON, haptic } from '../ui.js';

const QUICK = [['card', 'card'], ['link', 'link'], ['screenshot', 'image'], ['message', 'message'], ['seller', 'seller']];

/** One history row (shared with History view). @param {any} it */
export function historyRow(it) {
  return h('li', { class: 'item' },
    h('span', { class: 'history-icon', 'aria-hidden': 'true' }, ico(/** @type {any} */ (KIND_ICON)[it.kind] || 'scan')),
    h('div', { class: 'item-main' },
      h('strong', null, t(`kind.${it.kind}`)),
      h('span', { class: 'pii' }, [it.summary, when(it.at)].filter(Boolean).join(' · '))),
    it.demo ? h('span', { class: 'demo-tag' }, 'DEMO') : null,
    levelChip(it.level));
}

export async function renderHome() {
  const lens = h('button', { class: 'lens', type: 'button', 'aria-label': t('home.scanner'), 'aria-describedby': 'scanner-hint', onclick: () => { haptic(); location.hash = '#/scan'; } },
    h('span', { class: 'lens-orb', 'aria-hidden': 'true' },
      h('span', { class: 'lens-pulse' }), h('span', { class: 'lens-pulse p2' }),
      h('span', { class: 'lens-ring' }), h('span', { class: 'lens-ring r2' }),
      h('span', { class: 'lens-glass' }), h('span', { class: 'lens-core' }, ico('shield'))),
    h('span', { class: 'lens-action' }, t('home.scanner'), h('span', { class: 'lens-arrow' }, ico('chevron'))));

  const quick = h('nav', { class: 'quick', 'aria-label': t('scan.choose') },
    ...QUICK.map(([k, i]) => h('a', { href: `#/scan/${k}` }, h('span', { class: 'q-ico' }, ico(i)), t(`quick.${k}`))));

  const recent = h('ul', { class: 'list', 'aria-busy': 'true' }, h('li', { class: 'skel' }), h('li', { class: 'skel' }));
  api.history().then((items) => {
    recent.removeAttribute('aria-busy');
    if (!items.length) recent.replaceChildren(h('li', { class: 'empty' }, ico('history'), h('p', null, t('home.recent.empty'))));
    else recent.replaceChildren(...items.slice(0, 4).map(historyRow));
  }).catch(() => { recent.removeAttribute('aria-busy'); recent.replaceChildren(h('li', { class: 'banner warn' }, ico('alert'), t('state.serverDown'))); });

  const alertsBox = h('ul', { class: 'list' }, h('li', { class: 'skel' }));
  api.alerts().then((list) => {
    alertsBox.replaceChildren(...list.slice(0, 2).map((/** @type {any} */ a) => h('li', { class: `item lv lv-${a.level === 'info' ? 'unknown' : a.level}` },
      h('span', { class: 'dot', 'aria-hidden': 'true' }),
      h('div', { class: 'item-main' }, h('strong', null, t(a.title)), h('span', { class: 'clamp' }, t(a.body))))));
    if (!list.length) alertsBox.replaceChildren(h('li', { class: 'empty' }, t('alerts.empty')));
  }).catch(() => alertsBox.replaceChildren(h('li', { class: 'banner warn' }, ico('alert'), navigator.onLine ? t('state.serverDown') : t('state.offline'))));

  const tips = h('div', { class: 'tips' }, ...['tip.1', 'tip.2', 'tip.3', 'tip.4'].map((k, i) => h('div', { class: 'tip' }, ico(['shield', 'lock', 'link', 'card'][i]), h('span', null, t(k)))));
  const question = t('home.question');
  const lastSpace = question.lastIndexOf(' ');

  return h('section', { class: 'view home-view' },
    api.demoMode() ? h('p', { class: 'banner warn demo-notice' }, ico('info'), t('home.demo.notice')) : null,
    h('div', { class: 'hero' }, h('h1', null, question.slice(0, lastSpace + 1), h('span', null, question.slice(lastSpace + 1))), lens, h('p', { class: 'scanner-hint small muted', id: 'scanner-hint' }, t('home.scanner.hint')), quick),
    h('div', { class: 'home-grid' },
      h('div', { class: 'stack' },
        h('section', { class: 'section', 'aria-labelledby': 'rec-h' },
          h('div', { class: 'section-head' }, h('h2', { id: 'rec-h' }, t('home.recent')), h('a', { href: '#/history' }, t('home.all'))),
          recent),
        h('div', { class: 'grid-2' },
          h('a', { class: 'glass promo', href: '#/sessions' }, h('span', { class: 'q-ico' }, ico('folder')), h('div', null, h('strong', null, t('home.session')), h('p', { class: 'small muted' }, t('home.session.hint')))),
          !api.demoMode() ? null : h('a', { class: 'glass promo', href: '#/demo' }, h('span', { class: 'q-ico' }, ico('play')), h('div', null, h('strong', null, t('home.demo')), h('p', { class: 'small muted' }, t('home.demo.hint')))))),
      h('div', { class: 'stack' },
        h('section', { class: 'section', 'aria-labelledby': 'al-h' },
          h('div', { class: 'section-head' }, h('h2', { id: 'al-h' }, t('home.alerts')), h('a', { href: '#/alerts' }, t('home.all'))),
          alertsBox),
        h('section', { class: 'section', 'aria-labelledby': 'tool-h' }, h('h2', { id: 'tool-h' }, t('home.tools')),
          h('ul', { class: 'list' }, ...[['#/sos', 'alert', 'sos'], ['#/receipt', 'card', 'receipt'], ['#/apk', 'shield', 'apk']].map(([href, i, k]) => h('li', null, h('a', { class: 'item', href, 'data-tool': k }, ico(i), h('div', { class: 'item-main' }, h('strong', null, t(`home.tool.${k}`)), h('span', null, t(`home.tool.${k}.d`))), ico('chevron')))))),
        h('section', { class: 'section', 'aria-labelledby': 'tip-h' }, h('h2', { id: 'tip-h' }, t('home.tips')), tips))));
}

export { KIND_ICON };
