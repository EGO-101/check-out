// @ts-check
/** CHECK-OUT platform shell: theme, language, top bar, floating nav, router, Edge Assist, PWA. */
import * as api from './api.js';
import * as store from './store.js';
import { t, setLang, getLang, LANGS } from './i18n/index.js';
import { h, ico, sheet, magnetic, toast } from './ui.js';
import { renderHome } from './views/home.js';
import { renderScan, quickScan } from './views/scan.js';
import { renderHistory } from './views/history.js';
import { renderAlerts } from './views/alerts.js';
import { renderProfile, renderAuth, renderRecover, renderAppearance, renderPrivacy, renderAccount, renderDashboard, renderAbout } from './views/profile.js';
import { renderPay } from './views/pay.js';
import { renderReceipt, renderApk, renderSos } from './views/tools.js';
import { renderPartners } from './views/extra.js';
import { renderSessions, renderSession } from './views/sessions.js';
import { renderReport } from './views/report.js';
import { renderDemo } from './views/demo.js';

export const APP_VERSION = '1.0.0';
const main = /** @type {HTMLElement} */ (document.getElementById('main'));
const topbar = /** @type {HTMLElement} */ (document.getElementById('topbar'));
const nav = /** @type {HTMLElement} */ (document.getElementById('nav'));
const root = document.documentElement;
const systemDark = matchMedia('(prefers-color-scheme: dark)');

// ---------------- theme & preferences
const META_COLOR = { ruby: { dark: '#0D080A', light: '#F6EFF0' }, emerald: { dark: '#03160F', light: '#E9F6EF' }, cyber: { dark: '#050D19', light: '#EAF2FA' } };
/** @param {Partial<import('./store.js').Prefs>} [patch] @param {boolean} [sync] */
export function applyPrefs(patch, sync = false) {
  const p = patch ? store.savePrefs(patch) : store.prefs();
  const mode = p.theme === 'auto' ? (systemDark.matches ? 'dark' : 'light') : p.theme;
  root.dataset.palette = p.palette;
  root.dataset.theme = mode;
  root.dataset.perf = p.perfMode ? 'on' : 'off';
  root.dataset.privacy = p.privacyMode ? 'on' : 'off';
  root.dataset.simple = p.simpleMode ? 'on' : 'off';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', META_COLOR[p.palette][mode]);
  if (getLang() !== p.lang) setLang(p.lang);
  if (sync && patch) api.saveSettings(patch);
  return p;
}
systemDark.addEventListener('change', () => { if (store.prefs().theme === 'auto') applyPrefs(); });

/**
 * On-screen keyboard: when it takes a large part of the viewport, the bottom bar steps aside
 * (html[data-kb="on"]) so the focused field and the main button stay visible.
 */
function keyboardWatch() {
  const vv = window.visualViewport;
  if (!vv) return;
  const update = () => {
    const el = document.activeElement;
    const typing = !!el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !['checkbox', 'radio', 'button', 'submit', 'file'].includes(/** @type {HTMLInputElement} */ (el).type)));
    root.dataset.kb = typing && innerHeight - vv.height > 140 ? 'on' : 'off';
  };
  vv.addEventListener('resize', update);
  addEventListener('focusin', update);
  addEventListener('focusout', () => setTimeout(update, 50));
}
/** Slow parallax of the background with pointer/scroll (cheap: one transform). */
function parallax() {
  const img = /** @type {HTMLElement|null} */ (document.querySelector('.bg-mesh'));
  if (!img || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  let raf = 0;
  addEventListener('pointermove', (e) => {
    if (root.dataset.perf === 'on' || raf) return;
    raf = requestAnimationFrame(() => { raf = 0; img.style.translate = `${(e.clientX / innerWidth - .5) * -18}px ${(e.clientY / innerHeight - .5) * -14}px`; });
  }, { passive: true });
}

// ---------------- top bar & nav
/** Main sections (bottom bar on phones, glass sidebar on desktop). */
const NAV = [['home', '#/', 'home'], ['scan', '#/scan', 'scan'], ['pay', '#/pay', 'shield'], ['history', '#/history', 'history']];
/** Secondary sections: nothing is removed, they live under «More». [route, href, icon, label key] */
const MORE = [
  ['alerts', '#/alerts', 'bell', 'alerts.title'], ['profile', '#/profile', 'user', 'profile.title'], ['sessions', '#/sessions', 'folder', 'profile.sessions'],
  ['sos', '#/sos', 'alert', 'home.tool.sos'], ['receipt', '#/receipt', 'card', 'home.tool.receipt'], ['apk', '#/apk', 'shield', 'home.tool.apk'],
  ['report', '#/report', 'flag', 'report.title'], ['partners', '#/partners', 'chart', 'part.title'], ['about', '#/about', 'info', 'profile.about'],
];
/** route → main section that is marked active */
const SECTION = { '': 'home', home: 'home', scan: 'scan', receipt: 'more', apk: 'more', pay: 'pay', history: 'history', demo: 'home' };
const currentRoute = () => location.hash.replace(/^#\/?/, '').split(/[/?]/)[0] || 'home';
function renderChrome() {
  const p = store.prefs();
  const brand = h('a', { class: 'brand', href: '#/', 'aria-label': 'CHECK-OUT' },
    logo(),
    h('span', { class: 'brand-word' }, 'CHECK-OUT', h('small', null, t('brand.tagline'))));
  const langBtn = h('button', { class: 'icon-btn lang-btn top-opt', type: 'button', 'aria-label': `${t('top.lang')}: ${t(`lang.${p.lang}`)}`, title: t('top.lang'), onclick: openLang }, p.lang.toUpperCase());
  const themeBtn = h('button', { class: 'icon-btn top-opt', type: 'button', 'aria-label': t('top.theme'), title: t('top.theme'), onclick: openTheme }, ico('palette'));
  const bell = h('a', { class: 'icon-btn', href: '#/alerts', 'data-top': 'alerts', 'aria-label': t('top.notifications') + (api.state.unread ? ` (${api.state.unread})` : ''), title: t('top.notifications') }, ico('bell'), api.state.unread ? h('span', { class: 'badge-dot' }, String(api.state.unread)) : null);
  const prof = h('a', { class: 'icon-btn', href: '#/profile', 'data-top': 'profile', 'aria-label': t('top.profile'), title: t('top.profile') }, ico('user'));
  topbar.replaceChildren(brand, h('div', { class: 'top-tools' }, langBtn, themeBtn, bell, prof));
  nav.setAttribute('aria-label', t('nav.main'));
  nav.replaceChildren(
    ...NAV.map(([id, href, icon]) => h('a', { class: 'nav-item', href, 'data-nav': id }, ico(icon), h('span', null, t(`nav.${id}`)))),
    h('button', { class: 'nav-item', type: 'button', 'data-nav': 'more', 'aria-haspopup': 'dialog', onclick: openMore }, ico('more'), h('span', null, t('nav.more'))));
  const skip = document.getElementById('skip');
  if (skip) skip.textContent = t('skip');
  markNav();
}
function logo() {
  return h('img', { class: 'brand-mark', src: '/favicon.svg', alt: '', width: '34', height: '34', decoding: 'async' });
}
function markNav() {
  const route = currentRoute();
  const cur = /** @type {any} */ (SECTION)[route] || 'more';
  for (const el of nav.querySelectorAll('[data-nav]')) {
    if (el.getAttribute('data-nav') === cur) el.setAttribute('aria-current', 'page'); else el.removeAttribute('aria-current');
  }
  const top = { alerts: 'alerts', profile: 'profile', auth: 'profile', dashboard: 'profile' }[route];
  for (const el of topbar.querySelectorAll('[data-top]')) {
    if (el.getAttribute('data-top') === top) el.setAttribute('aria-current', 'page'); else el.removeAttribute('aria-current');
  }
}

/** «More»: every secondary section plus language and theme (they leave the top bar on small phones). */
function openMore() {
  const route = currentRoute();
  const items = [...MORE];
  if (api.demoMode()) items.push(['demo', '#/demo', 'play', 'home.demo']);
  const groups = [
    ['more.account', ['alerts', 'profile', 'sessions']],
    ['more.security', ['sos', 'receipt', 'apk', 'report']],
    ['more.platform', ['partners', 'about', 'demo']],
  ];
  const close = sheet(t('nav.more'), h('div', { class: 'more-groups' },
    ...groups.map(([title, ids]) => h('section', { class: 'stack' }, h('h3', null, t(/** @type {string} */ (title))),
      h('ul', { class: 'more-list' }, ...items.filter(([id]) => ids.includes(id)).map(([id, href, icon, key]) => h('li', null,
        h('a', { href, 'aria-current': id === route ? 'page' : null, onclick: () => close() }, ico(icon), h('span', null, t(key)), ico('chevron'))))))),
    h('section', { class: 'stack' }, h('h3', null, t('profile.appearance')),
      h('div', { class: 'row' },
        h('button', { class: 'btn btn-sm', type: 'button', onclick: () => { close(); openLang(); } }, ico('globe'), `${t('top.lang')}: ${getLang().toUpperCase()}`),
        h('button', { class: 'btn btn-sm', type: 'button', onclick: () => { close(); openTheme(); } }, ico('palette'), t('top.theme'))))));
  /** @type {HTMLElement|null} */ (document.querySelector('.sheet .more-list a'))?.focus();
}

function openLang() {
  const close = sheet(t('top.lang'), h('div', { class: 'stack' }, ...LANGS.map((l) => h('button', { class: 'btn btn-block', type: 'button', 'aria-pressed': String(getLang() === l), onclick: () => { applyPrefs({ lang: l }, true); close(); rerender(); } }, t(`lang.${l}`)))));
}
function openTheme() {
  sheet(t('top.theme'), h('div', { class: 'stack' }, ...appearanceControls()));
}
/** Shared theme controls (sheet + profile). */
export function appearanceControls() {
  const p = store.prefs();
  /** @param {Event} event */
  const select = (event) => {
    const button = /** @type {HTMLButtonElement} */ (event.currentTarget);
    for (const item of button.parentElement?.querySelectorAll('button') || []) item.setAttribute('aria-pressed', String(item === button));
  };
  const seg = (/** @type {string} */ label, /** @type {string[]} */ opts, /** @type {string} */ cur, /** @type {(v:string)=>void} */ set, /** @type {(v:string)=>string} */ txt) =>
    h('div', { class: 'field' }, h('span', { class: 'field-label' }, label), h('div', { class: 'seg', role: 'group', 'aria-label': label }, ...opts.map((o) => h('button', { type: 'button', 'aria-pressed': String(cur === o), onclick: (/** @type {Event} */ e) => { set(o); select(e); } }, txt(o)))));
  return [
    h('div', { class: 'field' }, h('span', { class: 'field-label' }, t('theme.palette')),
      h('div', { class: 'palette-picker', role: 'group', 'aria-label': t('theme.palette') },
        ...['cyber', 'ruby', 'emerald'].map((v) => h('button', { type: 'button', class: 'palette-choice', 'data-choice': v, 'aria-pressed': String(p.palette === v), onclick: (/** @type {Event} */ e) => { applyPrefs({ palette: store.normalizePalette(v) }, true); select(e); } },
          h('span', { class: 'palette-preview', 'aria-hidden': 'true' }), h('span', null, t(`theme.${v}`)))))),
    seg(t('theme.mode'), ['light', 'dark', 'auto'], p.theme, (v) => applyPrefs({ theme: /** @type {any} */ (v) }, true), (v) => t(`theme.${v}`)),
    h('label', { class: 'setting' }, h('div', null, h('strong', null, t('perf.mode')), h('span', { class: 'small muted' }, t('perf.mode.d'))),
      h('input', { class: 'switch', type: 'checkbox', role: 'switch', checked: p.perfMode, onchange: (/** @type {any} */ e) => { applyPrefs({ perfMode: e.target.checked }, true); } })),
    h('label', { class: 'setting' }, h('div', null, h('strong', null, t('simple.mode')), h('span', { class: 'small muted' }, t('simple.mode.d'))),
      h('input', { class: 'switch', type: 'checkbox', role: 'switch', 'aria-label': t('simple.mode'), checked: !!p.simpleMode, onchange: (/** @type {any} */ e) => { applyPrefs({ simpleMode: e.target.checked }, true); } })),
  ];
}

// ---------------- Edge Assist (in-page; the browser extension has its own)
export function renderEdge() {
  const host = /** @type {HTMLElement} */ (document.getElementById('edge-root'));
  const p = store.prefs();
  if (!p.edgeAssist) { host.replaceChildren(); return; }
  const capsule = h('div', { class: 'edge-capsule', hidden: true, role: 'group', 'aria-label': t('edge.open') },
    magnetic(h('button', { type: 'button', 'aria-label': t('edge.quick'), title: t('edge.quick'), onclick: () => { toggle(false); quickScan(); } }, ico('scan'))),
    magnetic(h('button', { type: 'button', 'aria-label': t('edge.app'), title: t('edge.app'), onclick: () => { toggle(false); location.hash = '#/scan'; } }, ico('shield'))));
  const handle = h('button', { class: 'edge-handle', type: 'button', 'aria-expanded': 'false', 'aria-label': t('edge.open'), onclick: () => toggle() });
  const edge = h('div', { class: `edge ${p.edgeSide}`, 'data-open': 'false' }, handle, capsule);
  function toggle(/** @type {boolean} */ open = capsule.hidden) {
    capsule.hidden = !open;
    edge.dataset.open = String(open);
    handle.setAttribute('aria-expanded', String(open));
  }
  edge.addEventListener('keydown', (e) => { if (e.key === 'Escape') { toggle(false); handle.focus(); } });
  host.replaceChildren(edge);
}

// ---------------- router
/** @type {Record<string, (arg:string, arg2:string) => Promise<Node>|Node>} */
const ROUTES = {
  '': () => renderHome(), home: () => renderHome(),
  scan: (arg) => renderScan(arg),
  history: () => renderHistory(),
  alerts: () => renderAlerts(),
  profile: (arg) => (arg === 'appearance' ? renderAppearance() : arg === 'privacy' ? renderPrivacy() : arg === 'account' ? renderAccount() : renderProfile()),
  auth: (arg) => (arg === 'recover' ? renderRecover() : renderAuth(arg === 'signup' ? 'signup' : 'signin')),
  dashboard: () => renderDashboard(),
  sessions: (arg) => (arg ? renderSession(arg) : renderSessions()),
  report: () => renderReport(),
  demo: () => renderDemo(),
  about: () => renderAbout(),
  pay: (arg, arg2) => renderPay(arg, arg2),
  receipt: () => renderReceipt(),
  apk: () => renderApk(),
  sos: () => renderSos(),
  partners: () => renderPartners(),
};
let renderSeq = 0;
export async function rerender() {
  const seq = ++renderSeq;
  renderChrome();
  renderEdge();
  const [route, arg = '', arg2 = ''] = location.hash.replace(/^#\/?/, '').split('?')[0].split('/');
  const fn = ROUTES[route] || ROUTES[''];
  main.setAttribute('aria-busy', 'true');
  let view;
  try { view = await fn(decodeURIComponent(arg), decodeURIComponent(arg2)); } catch (e) {
    view = h('section', { class: 'view' }, h('p', { class: 'banner err' }, ico('alert'), t('state.error', { msg: /** @type {any} */ (e)?.code || 'error' })));
  }
  if (seq !== renderSeq) return;
  const hadFocusInside = main.contains(document.activeElement);
  main.replaceChildren(view);
  main.removeAttribute('aria-busy');
  // The focused control was replaced: keep keyboard users in the content, not back at the skip link.
  if (hadFocusInside || document.activeElement === document.body) main.focus({ preventScroll: true });
  const title = view instanceof HTMLElement ? view.querySelector('h1, h2')?.textContent : '';
  document.title = title ? `${title} · CHECK-OUT` : 'CHECK-OUT · O‘yla. Tekshir. To‘la.';
}
let lastRoute = '';
addEventListener('hashchange', () => {
  const r = location.hash.split('?')[0];
  if (r !== lastRoute) { lastRoute = r; scrollTo({ top: 0 }); main.focus({ preventScroll: true }); }
  rerender();
});

// ---------------- PWA
let installEvent = /** @type {any} */ (null);
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent = e; });
export const canInstall = () => !!installEvent;
export async function install() { if (installEvent) { installEvent.prompt(); installEvent = null; } }
function registerSW() {
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === '127.0.0.1' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => { /* app works without it */ });
  }
}
addEventListener('online', () => toast(t('stage.done')));
addEventListener('offline', () => toast(t('state.offline')));

// ---------------- boot
async function boot() {
  const localAppearance = store.localAppearance();
  applyPrefs();
  keyboardWatch();
  parallax();
  api.onChange(() => renderChrome());
  lastRoute = location.hash.split('?')[0];
  await api.init();
  const s = api.state.user?.settings;
  if (s) applyPrefs({ ...Object.fromEntries(Object.entries(s).filter(([k]) => ['palette', 'theme', 'lang', 'saveHistory', 'privacyMode', 'notifications', 'perfMode', 'edgeAssist', 'edgeSide'].includes(k))), ...localAppearance });
  await rerender();
  document.getElementById('boot')?.classList.add('gone');
  setTimeout(() => document.getElementById('boot')?.remove(), 600);
  registerSW();
}
boot();
