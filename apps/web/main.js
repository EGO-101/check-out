// @ts-check
// @ts-ignore — served absolute path (exists in dist/, see tools/build.mjs); the module itself is type-checked from packages/
import { createPanel } from '/packages/ui/panel.js';
// @ts-ignore — served absolute path (exists in dist/, see tools/build.mjs); the module itself is type-checked from packages/
import { h, icon } from '/packages/ui/dom.js';
// @ts-ignore — served absolute path (exists in dist/, see tools/build.mjs); the module itself is type-checked from packages/
import { STATUS } from '/packages/ui/strings.js';
// @ts-ignore — served absolute path (exists in dist/, see tools/build.mjs); the module itself is type-checked from packages/
import { readHistory, setHistoryEnabled, clearHistory, HISTORY_LIMITS } from '/packages/ui/history.js';
// @ts-ignore — served absolute path (exists in dist/, see tools/build.mjs); the module itself is type-checked from packages/
import { ANALYSIS_VERSION } from '/packages/analysis/analyse.js';
// @ts-ignore — served absolute path (exists in dist/, see tools/build.mjs); the module itself is type-checked from packages/
import { renderDeal } from '/deal.js';
// @ts-ignore — served absolute path (exists in dist/, see tools/build.mjs); the module itself is type-checked from packages/
import { renderEvidence } from '/evidence.js';

const APP_VERSION = '0.3.0';
const main = /** @type {HTMLElement} */ (document.getElementById('main'));
const store = (() => { try { return window.localStorage; } catch { return null; } })();

// ---- preferences (UI only, stored on this device)
const systemDark = matchMedia('(prefers-color-scheme: dark)');
const pref = (k, d) => { try { return store?.getItem(k) || d; } catch { return d; } };
const save = (k, v) => { try { store?.setItem(k, v); } catch { /* private mode */ } };
function applyTheme(t) {
  document.documentElement.dataset.theme = t === 'auto' ? (systemDark.matches ? 'dark' : 'light') : t;
  document.documentElement.dataset.themePref = t;
  for (const b of document.querySelectorAll('[data-theme-set]')) b.setAttribute('aria-pressed', String(b.getAttribute('data-theme-set') === t));
  save('checkout.theme', t);
}
function applyAccent(a) {
  document.documentElement.dataset.accent = a;
  for (const b of document.querySelectorAll('[data-color]')) b.setAttribute('aria-pressed', String(b.getAttribute('data-color') === a));
  save('checkout.brand', a);
}
systemDark.addEventListener('change', () => { if (document.documentElement.dataset.themePref === 'auto') applyTheme('auto'); });
applyTheme(pref('checkout.theme', 'dark'));
applyAccent(pref('checkout.brand', 'paradox'));

// ---- shared bits
const TYPE_LABEL = {
  risk: 'Xavf belgisi topildi',
  need_info: 'Qo‘shimcha ma’lumot kerak',
  no_signals: 'Belgi topilmadi',
  error: 'Tekshiruv yakunlanmadi',
  invalid_input: 'Matn tekshirilmadi',
};
const TYPE_TONE = { risk: 'stop', need_info: 'caution', no_signals: 'neutral', error: 'caution', invalid_input: 'caution' };

const tashkentTime = new Intl.DateTimeFormat('uz-Latn-UZ', { timeZone: 'Asia/Tashkent', hour: '2-digit', minute: '2-digit' });
const tashkentDay = new Intl.DateTimeFormat('uz-Latn-UZ', { timeZone: 'Asia/Tashkent', day: 'numeric', month: 'long' });
function when(at) {
  const dayKey = (t) => new Date(t + 5 * 3600_000).toISOString().slice(0, 10);
  const now = Date.now();
  const time = tashkentTime.format(at);
  if (dayKey(at) === dayKey(now)) return `Bugun, ${time}`;
  if (dayKey(at) === dayKey(now - 86400_000)) return `Kecha, ${time}`;
  return `${tashkentDay.format(at)}, ${time}`;
}

function history() { return store ? readHistory(store) : { enabled: false, items: [] }; }

/** One history row. Only time and result type exist: the message itself is never stored. */
function historyItem(i) {
  const s = STATUS[i.type] || STATUS.error;
  return h('li', { class: `hist-item tone-${TYPE_TONE[i.type] || 'neutral'}` },
    icon(s.icon),
    h('span', { class: 'hist-type' }, TYPE_LABEL[i.type] || i.type),
    h('time', { datetime: new Date(i.at).toISOString() }, when(i.at)));
}

function historyToggle(onChange) {
  const hst = history();
  const cb = /** @type {HTMLInputElement} */ (h('input', { type: 'checkbox', id: 'hist-switch', role: 'switch' }));
  cb.checked = hst.enabled;
  cb.disabled = !store;
  cb.addEventListener('change', () => { if (store) setHistoryEnabled(store, cb.checked); onChange(); });
  return h('label', { class: 'switch', for: 'hist-switch' }, cb, h('span', { class: 'switch-track', 'aria-hidden': 'true' }),
    h('span', null, h('strong', null, 'Tarixni saqlash'), h('small', null, `Faqat vaqt va natija turi, ${HISTORY_LIMITS.days} kun. Xabar matni saqlanmaydi.`)));
}

// ---- home: the checker itself, with recent results beside it
function home() {
  const recent = h('section', { class: 'card side-card', 'aria-labelledby': 'recent-h' });
  const renderRecent = () => {
    const hst = history();
    const items = [...hst.items].reverse().slice(0, 5);
    recent.replaceChildren(
      h('div', { class: 'card-head' }, h('h2', { id: 'recent-h' }, 'So‘nggi tekshiruvlar'),
        hst.items.length ? h('a', { href: '#/tarix', class: 'more' }, 'Hammasi') : null),
      !hst.enabled
        ? h('div', { class: 'empty' },
          h('p', null, 'Tarix o‘chiq. Yoqsangiz, har tekshiruvning vaqti va natijasi shu qurilmada saqlanadi.'),
          h('button', { class: 'btn btn-secondary', type: 'button', onclick: () => { if (store) setHistoryEnabled(store, true); renderRecent(); } }, 'Tarixni yoqish'))
        : items.length
          ? h('ol', { class: 'hist-list' }, ...items.map(historyItem))
          : h('p', { class: 'empty' }, 'Hali tekshiruv yo‘q. Birinchi xabarni shu yerda tekshiring.'),
    );
  };
  renderRecent();

  const tips = h('section', { class: 'card side-card', 'aria-labelledby': 'tips-h' },
    h('h2', { id: 'tips-h' }, 'Pul yuborishdan oldin'),
    h('ul', { class: 'tips' },
      h('li', null, h('strong', null, 'Shoshirish'), h('span', null, '“5 daqiqada to‘lang, bo‘lmasa boshqasiga beraman” kabi bosim')),
      h('li', null, h('strong', null, 'Oldindan to‘lov'), h('span', null, 'Tovar yoki kanalni ko‘rmasdan avans yoki to‘liq summa so‘rash')),
      h('li', null, h('strong', null, 'Pul, keyin egalik'), h('span', null, '“Oldin pul, keyin admin qilaman”: admin kanal egasi emas')),
    ));

  const panelRoot = h('section', { class: 'panel', 'aria-label': 'Xabarni tekshirish' });
  const layout = h('div', { class: 'home' },
    h('div', { class: 'home-intro' },
      h('h1', null, 'Pul yuborishdan oldin xabarni tekshiring'),
      h('p', null, 'Sotuvchi xabarini joylang yoki skrinshot tanlang. Tahlil shu qurilmada bajariladi, matn hech qayerga yuborilmaydi.')),
    h('div', { class: 'home-grid' }, panelRoot, h('aside', { class: 'home-side', 'aria-label': 'Qo‘shimcha' }, recent, tips)),
  );
  main.replaceChildren(layout);
  createPanel(panelRoot, {
    env: 'web',
    app: true,
    assetBase: `${location.origin}/vendor`,
    onResult: () => renderRecent(),
    openDeal: () => { location.hash = '#/demo/deal'; },
  });
}

// ---- history page
function historyPage() {
  const page = h('div', { class: 'page app-page hist-page' });
  /** @type {'all'|'risk'|'need_info'|'no_signals'} */ let filter = 'all';
  /** @type {'new'|'old'} */ let order = 'new';
  const render = () => {
    const hst = history();
    const count = (t) => hst.items.filter((i) => i.type === t).length;
    const shown = hst.items.filter((i) => filter === 'all' || i.type === filter);
    const items = order === 'new' ? [...shown].reverse() : shown;
    // Stat cards double as the filter: press one to show only that result type.
    const stat = (key, label, n, tone = '') => h('button', {
      type: 'button', class: `stat${tone ? ' tone-' + tone : ''}`, 'aria-pressed': String(filter === key),
      onclick: () => { filter = filter === key && key !== 'all' ? 'all' : key; render(); },
    }, h('b', null, String(n)), h('span', null, label));
    const sortSel = /** @type {HTMLSelectElement} */ (h('select', { id: 'hist-sort', 'aria-label': 'Tartib' },
      h('option', { value: 'new' }, 'Avval yangilari'), h('option', { value: 'old' }, 'Avval eskilari')));
    sortSel.value = order;
    sortSel.addEventListener('change', () => { order = /** @type {'new'|'old'} */ (sortSel.value); render(); });
    const FILTER_NAME = { all: 'Barcha tekshiruvlar', risk: 'Xavf belgisi topilganlar', need_info: 'Aniqlik kerak bo‘lganlar', no_signals: 'Belgi topilmaganlar' };
    page.replaceChildren(
      h('h1', { tabindex: '-1' }, 'Tarix'),
      h('section', { class: 'card' }, historyToggle(render)),
      hst.enabled && hst.items.length ? h('div', { class: 'stats', role: 'group', 'aria-label': `Saralash, oxirgi ${HISTORY_LIMITS.days} kun` },
        stat('all', 'Tekshiruv', hst.items.length),
        stat('risk', 'Xavf belgisi', count('risk'), 'stop'),
        stat('need_info', 'Aniqlik kerak', count('need_info'), 'caution'),
        stat('no_signals', 'Belgi yo‘q', count('no_signals'))) : null,
      h('section', { class: 'card hist-card' },
        h('div', { class: 'card-head' }, h('h2', null, hst.enabled && hst.items.length ? FILTER_NAME[filter] : 'Tekshiruvlar'),
          hst.enabled && hst.items.length ? sortSel : null),
        !hst.enabled ? h('p', { class: 'empty' }, 'Tarix o‘chiq, shuning uchun hech narsa saqlanmagan.')
          : !hst.items.length ? h('div', { class: 'empty' }, h('p', null, 'Hali tekshiruv yo‘q.'), h('a', { class: 'btn btn-primary', href: '#/' }, 'Xabarni tekshirish'))
            : items.length ? h('ol', { class: 'hist-list' }, ...items.map(historyItem))
              : h('div', { class: 'empty' }, h('p', null, 'Bu turdagi tekshiruv yo‘q.'),
                h('button', { class: 'btn btn-secondary', type: 'button', onclick: () => { filter = 'all'; render(); } }, 'Hammasini ko‘rsatish')),
        hst.enabled && hst.items.length ? h('button', { class: 'btn btn-ghost clear-hist', type: 'button', onclick: () => { if (store) clearHistory(store); filter = 'all'; render(); } }, 'Tarixni tozalash') : null,
      ),
    );
  };
  render();
  main.replaceChildren(page);
}

// ---- profile: this device, no account
let profileTab = 'view';
function profilePage() {
  const seg = (attr, options) => h('div', { class: 'seg', role: 'group' }, ...options.map(([v, label]) =>
    h('button', { type: 'button', [attr]: v, 'aria-pressed': 'false', onclick: () => (attr === 'data-theme-set' ? applyTheme(v) : applyAccent(v)) }, label)));
  const page = h('div', { class: 'page app-page' },
    h('div', { class: 'profile-head' },
      h('span', { class: 'profile-avatar', 'aria-hidden': 'true' }, icon('shield')),
      h('div', null, h('h1', { tabindex: '-1' }, 'Profil'), h('p', null, 'Akkaunt kerak emas. Sozlamalar faqat shu qurilmada saqlanadi.'))),
  );
  // Sections as horizontal tabs (WAI-ARIA tabs: arrows, Home/End).
  /** @type {[string, string, () => any[]][]} */
  const sections = [
    ['view', 'Ko‘rinish', () => [
      h('div', { class: 'setting' }, h('span', null, 'Mavzu'), seg('data-theme-set', [['light', 'Kun'], ['dark', 'Tun'], ['auto', 'Avto']])),
      h('div', { class: 'setting' }, h('span', null, 'Rang'), seg('data-color', [['paradox', 'Paradox'], ['blue', 'Ko‘k'], ['red', 'Qizil']]))]],
    ['privacy', 'Maxfiylik', () => [
      historyToggle(() => {}),
      h('ul', { class: 'facts-list' },
        h('li', null, 'Xabar va skrinshot shu qurilmada tahlil qilinadi.'),
        h('li', null, 'Havolalar ochilmaydi va tashqi saytga so‘rov ketmaydi.'),
        h('li', null, 'Karta raqami, parol yoki SMS kod hech qachon so‘ralmaydi.'))]],
    ['about', 'Ilova haqida', () => [
      h('dl', { class: 'facts' },
        h('dt', null, 'Versiya'), h('dd', null, APP_VERSION),
        h('dt', null, 'Tahlil'), h('dd', null, `${ANALYSIS_VERSION}, qoidaga asoslangan (AI emas)`),
        h('dt', null, 'Ishlab chiquvchi'), h('dd', null, 'Paradox Core'))]],
    ['dev', 'Ishlab chiquvchilar', () => [
      h('p', { class: 'hint' }, 'Hakaton namoyishi. Haqiqiy pul ishlatilmaydi.'),
      h('div', { class: 'row' },
        h('a', { class: 'btn btn-secondary', href: '#/demo/deal' }, 'Sinov bitimi'),
        h('a', { class: 'btn btn-secondary', href: '#/dalil' }, 'Sinov dalillari'))]],
  ];
  const tabs = h('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Profil bo‘limlari' });
  const tabPanel = h('section', { class: 'card tab-panel', role: 'tabpanel', id: 'profile-panel', tabindex: '0' });
  const select = (key, focus = false) => {
    profileTab = key;
    for (const t of tabs.querySelectorAll('[role=tab]')) {
      const on = t.getAttribute('data-tab') === key;
      t.setAttribute('aria-selected', String(on));
      t.setAttribute('tabindex', on ? '0' : '-1');
      if (on) { tabPanel.setAttribute('aria-labelledby', t.id); if (focus) /** @type {HTMLElement} */ (t).focus(); }
    }
    const sec = sections.find(([k]) => k === key) || sections[0];
    tabPanel.replaceChildren(h('h2', { class: 'sr-only' }, sec[1]), ...sec[2]());
    applyTheme(document.documentElement.dataset.themePref || 'dark');
    applyAccent(document.documentElement.dataset.accent || 'paradox');
  };
  for (const [key, label] of sections) {
    tabs.append(h('button', { type: 'button', role: 'tab', id: `tab-${key}`, 'data-tab': key, 'aria-controls': 'profile-panel', onclick: () => select(key) }, label));
  }
  tabs.addEventListener('keydown', (e) => {
    const keys = sections.map(([k]) => k);
    const i = keys.indexOf(profileTab);
    const next = e.key === 'ArrowRight' ? keys[(i + 1) % keys.length] : e.key === 'ArrowLeft' ? keys[(i - 1 + keys.length) % keys.length]
      : e.key === 'Home' ? keys[0] : e.key === 'End' ? keys[keys.length - 1] : null;
    if (next) { e.preventDefault(); select(next, true); }
  });
  page.append(tabs, tabPanel);
  select(profileTab);
  main.replaceChildren(page);
  applyTheme(document.documentElement.dataset.themePref || 'dark');
  applyAccent(document.documentElement.dataset.accent || 'paradox');
}

// ---- router
function route() {
  const hash = location.hash;
  const r = hash.startsWith('#/demo/deal') ? 'deal' : hash.startsWith('#/dalil') ? 'dalil'
    : hash.startsWith('#/tarix') ? 'tarix' : hash.startsWith('#/profil') ? 'profil' : 'home';
  const navKey = r === 'deal' || r === 'dalil' ? 'profil' : r;
  for (const a of document.querySelectorAll('[data-route]')) {
    if (a.getAttribute('data-route') === navKey) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  /** @type {HTMLElement} */ (document.getElementById('dev-banner')).hidden = navKey !== 'profil' || r === 'profil';
  if (r === 'deal') renderDeal(main);
  else if (r === 'dalil') renderEvidence(main);
  else if (r === 'tarix') historyPage();
  else if (r === 'profil') profilePage();
  else home();
}
window.addEventListener('hashchange', () => { route(); window.scrollTo(0, 0); });
route();
