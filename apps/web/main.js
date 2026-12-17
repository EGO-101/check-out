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
// @ts-ignore — served absolute path (exists in dist/, see tools/build.mjs)
import * as acc from '/account.js';

const APP_VERSION = '0.3.0';
const main = /** @type {HTMLElement} */ (document.getElementById('main'));
const store = (() => { try { return window.localStorage; } catch { return null; } })();

// ---- preferences (UI only, stored on this device)
const systemDark = matchMedia('(prefers-color-scheme: dark)');
const pref = (k, d) => { try { return store?.getItem(k) || d; } catch { return d; } };
const save = (k, v) => { try { store?.setItem(k, v); } catch { /* private mode */ } };
/** @param {string} t @param {boolean} [sync] save to the account too (a user's own choice) */
function applyTheme(t, sync = false) {
  document.documentElement.dataset.theme = t === 'auto' ? (systemDark.matches ? 'dark' : 'light') : t;
  document.documentElement.dataset.themePref = t;
  for (const b of document.querySelectorAll('[data-theme-set]')) b.setAttribute('aria-pressed', String(b.getAttribute('data-theme-set') === t));
  save('checkout.theme', t);
  if (sync) acc.saveSettings({ theme: t }).catch(() => {});
}
/** @param {string} a @param {boolean} [sync] */
function applyAccent(a, sync = false) {
  document.documentElement.dataset.accent = a;
  for (const b of document.querySelectorAll('[data-color]')) b.setAttribute('aria-pressed', String(b.getAttribute('data-color') === a));
  save('checkout.brand', a);
  if (sync) acc.saveSettings({ accent: a }).catch(() => {});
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

/** Signed in: checks saved to the account. Otherwise: this device's opt-in history. */
function history() {
  if (acc.signedIn()) return { enabled: true, items: acc.account().checks, account: true };
  return store ? { ...readHistory(store), account: false } : { enabled: false, items: [], account: false };
}
async function clearAll() {
  if (acc.signedIn()) await acc.clearChecks().catch(() => {});
  else if (store) clearHistory(store);
}

/** One history row. Only time and result type exist: the message itself is never stored. */
function historyItem(i) {
  const s = STATUS[i.type] || STATUS.error;
  return h('li', { class: `hist-item tone-${TYPE_TONE[i.type] || 'neutral'}` },
    icon(s.icon),
    h('span', { class: 'hist-type' }, TYPE_LABEL[i.type] || i.type),
    h('time', { datetime: new Date(i.at).toISOString() }, when(i.at)));
}

function historyToggle(onChange) {
  if (acc.signedIn()) {
    const u = acc.account().user;
    return h('div', { class: 'acct-note' }, icon('shield'),
      h('span', null, h('strong', null, `Hisobingizda saqlanmoqda: ${u.login}`),
        h('small', null, 'Faqat vaqt va natija turi. Xabar matni serverga yuborilmaydi. Boshqa qurilmadan ham ko‘rasiz.')));
  }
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
          h('button', { class: 'btn btn-secondary', type: 'button', onclick: () => { if (store) setHistoryEnabled(store, true); renderRecent(); } }, 'Tarixni yoqish'),
          h('p', { class: 'hint' }, h('a', { href: '#/kirish' }, 'Hisobga kiring'), ', shunda tarix barcha qurilmalaringizda saqlanadi.'))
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
    onResult: (r) => { renderRecent(); acc.recordCheck(r.status).then(renderRecent); },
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
        hst.enabled && hst.items.length ? h('button', { class: 'btn btn-ghost clear-hist', type: 'button', onclick: async () => { await clearAll(); filter = 'all'; render(); } }, 'Tarixni tozalash') : null,
      ),
    );
  };
  render();
  main.replaceChildren(page);
}

// ---- profile: this device, no account
let profileTab = 'account';
/** @param {{ name?: string, login: string }} u */
const initial = (u) => (u.name || u.login).trim().charAt(0).toUpperCase();

/** Field with a label, hint and an error slot linked for screen readers. */
function field(id, label, attrs, hint = '') {
  const input = /** @type {HTMLInputElement} */ (h('input', { id, name: id, class: 'input', ...attrs, ...(hint ? { 'aria-describedby': `${id}-hint` } : {}) }));
  return { input, el: h('div', { class: 'field' }, h('label', { for: id }, label), input, hint ? h('small', { id: `${id}-hint`, class: 'hint' }, hint) : null) };
}
/** Password field with a show/hide button. */
function passwordField(id, label, autocomplete, hint = '') {
  const f = field(id, label, { type: 'password', autocomplete, required: true, maxlength: '128' }, hint);
  const btn = h('button', { type: 'button', class: 'pw-toggle', 'aria-label': 'Parolni ko‘rsatish', 'aria-pressed': 'false' }, icon('eye'));
  btn.addEventListener('click', () => {
    const show = f.input.type === 'password';
    f.input.type = show ? 'text' : 'password';
    btn.setAttribute('aria-pressed', String(show));
    btn.setAttribute('aria-label', show ? 'Parolni yashirish' : 'Parolni ko‘rsatish');
  });
  const slot = h('span');
  f.input.replaceWith(slot);
  slot.replaceWith(h('div', { class: 'pw-wrap' }, f.input, btn));
  return f;
}
/** Wire a form: disable while sending, show the server's message on failure. */
function wireForm(form, submitLabel, busyLabel, run) {
  const err = h('p', { class: 'form-error', role: 'alert' });
  const btn = /** @type {HTMLButtonElement} */ (h('button', { class: 'btn btn-primary', type: 'submit' }, submitLabel));
  form.append(err, btn);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    err.textContent = '';
    btn.disabled = true; btn.textContent = busyLabel;
    try { await run(); } catch (x) { err.textContent = x?.message || 'Amal bajarilmadi.'; } finally { btn.disabled = false; btn.textContent = submitLabel; }
  });
}

/** Profile → Hisob tab. */
function accountSection() {
  const u = acc.account().user;
  if (!u) {
    return [
      h('p', null, 'Hisob shart emas: tekshiruv usiz ham to‘liq ishlaydi. Hisob ochsangiz:'),
      h('ul', { class: 'facts-list' },
        h('li', null, 'tekshiruvlar tarixi har qanday qurilmadan ko‘rinadi;'),
        h('li', null, 'mavzu va rang sozlamalari saqlanadi;'),
        h('li', null, 'xabar matni baribir serverga yuborilmaydi.')),
      h('div', { class: 'row' },
        h('a', { class: 'btn btn-primary w-auto', href: '#/kirish/yangi' }, 'Ro‘yxatdan o‘tish'),
        h('a', { class: 'btn btn-secondary w-auto', href: '#/kirish' }, 'Kirish')),
    ];
  }
  // name
  const nameF = field('acct-name', 'Ism', { type: 'text', autocomplete: 'name', maxlength: '60', value: u.name || '' });
  const nameForm = h('form', { class: 'stack', 'aria-label': 'Ismni o‘zgartirish' }, nameF.el);
  const nameOk = h('p', { class: 'form-ok', role: 'status' });
  wireForm(nameForm, 'Saqlash', 'Saqlanmoqda…', async () => { await acc.saveSettings({ name: nameF.input.value }); nameOk.textContent = 'Ism saqlandi.'; });
  nameForm.append(nameOk);
  // password
  const cur = passwordField('pw-current', 'Joriy parol', 'current-password');
  const nw = passwordField('pw-new', 'Yangi parol', 'new-password', 'Kamida 8 belgi, harf va raqam bilan.');
  const pwOk = h('p', { class: 'form-ok', role: 'status' });
  const pwForm = h('form', { class: 'stack', 'aria-label': 'Parolni almashtirish' }, cur.el, nw.el);
  wireForm(pwForm, 'Parolni almashtirish', 'Almashtirilmoqda…', async () => {
    await acc.changePassword({ current: cur.input.value, password: nw.input.value });
    cur.input.value = ''; nw.input.value = '';
    pwOk.textContent = 'Parol almashtirildi. Boshqa qurilmalardagi kirishlar yopildi.';
  });
  pwForm.append(pwOk);
  // delete
  const delPw = passwordField('del-pw', 'Tasdiqlash uchun parol', 'current-password');
  const delForm = h('form', { class: 'stack danger-zone', 'aria-label': 'Hisobni o‘chirish' },
    h('p', { class: 'hint' }, 'Hisob, uning tarixi va sozlamalari butunlay o‘chiriladi. Buni qaytarib bo‘lmaydi.'), delPw.el);
  wireForm(delForm, 'Hisobni o‘chirish', 'O‘chirilmoqda…', async () => { await acc.deleteAccount(delPw.input.value); location.hash = '#/'; });
  return [
    h('div', { class: 'row acct-row' },
      h('span', null, h('strong', null, u.name || u.login), h('small', { class: 'hint' }, ` @${u.login}`)),
      h('button', { class: 'btn btn-secondary w-auto', type: 'button', id: 'logout', onclick: async () => { await acc.logout(); route(); } }, 'Chiqish')),
    nameForm,
    h('h3', null, 'Parol'), pwForm,
    h('details', { class: 'danger' }, h('summary', null, 'Hisobni o‘chirish'), delForm),
  ];
}

/** #/kirish (sign in) and #/kirish/yangi (create account). */
function authPage(mode) {
  const isNew = mode === 'new';
  const page = h('div', { class: 'page app-page auth-page' });
  if (acc.signedIn()) {
    page.append(h('h1', { tabindex: '-1' }, 'Siz hisobga kirgansiz'),
      h('a', { class: 'btn btn-primary w-auto', href: '#/profil' }, 'Profilni ochish'));
    main.replaceChildren(page); return;
  }
  const tabs = h('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Hisob' },
    h('a', { role: 'tab', href: '#/kirish', 'aria-selected': String(!isNew) }, 'Kirish'),
    h('a', { role: 'tab', href: '#/kirish/yangi', 'aria-selected': String(isNew) }, 'Ro‘yxatdan o‘tish'));
  const loginF = field('auth-login', 'Login', { type: 'text', autocomplete: 'username', required: true, maxlength: '32', autocapitalize: 'none', spellcheck: 'false' },
    isNew ? '3–32 belgi: lotin harflari, raqam, “_” yoki “.”' : '');
  const nameF = isNew ? field('auth-name', 'Ism (ixtiyoriy)', { type: 'text', autocomplete: 'name', maxlength: '60' }) : null;
  const pwF = passwordField('auth-password', 'Parol', isNew ? 'new-password' : 'current-password', isNew ? 'Kamida 8 belgi, harf va raqam bilan.' : '');
  const form = h('form', { class: 'card stack auth-card', novalidate: true }, loginF.el, nameF?.el ?? null, pwF.el);
  wireForm(form, isNew ? 'Hisob ochish' : 'Kirish', isNew ? 'Ochilmoqda…' : 'Kirilmoqda…', async () => {
    const f = { login: loginF.input.value, password: pwF.input.value };
    const u = isNew ? await acc.register({ ...f, name: nameF?.input.value || '' }) : await acc.login(f);
    if (u.settings?.theme) applyTheme(u.settings.theme);
    if (u.settings?.accent) applyAccent(u.settings.accent);
    location.hash = isNew ? '#/profil' : '#/';
  });
  page.append(
    h('h1', { tabindex: '-1' }, isNew ? 'Hisob ochish' : 'Hisobga kirish'),
    h('p', { class: 'lede' }, isNew ? 'Tarix va sozlamalaringiz barcha qurilmalarda saqlanadi. Telefon raqami yoki karta so‘ralmaydi.'
      : 'Tekshiruv tarixingiz va sozlamalaringiz shu yerda.'),
    tabs, form,
    h('p', { class: 'hint center' }, 'Parol shifrlangan holda saqlanadi. CHECK-OUT hech qachon SMS kod yoki karta ma’lumotini so‘ramaydi.'));
  main.replaceChildren(page);
}
function profilePage() {
  const seg = (attr, options) => h('div', { class: 'seg', role: 'group' }, ...options.map(([v, label]) =>
    h('button', { type: 'button', [attr]: v, 'aria-pressed': 'false', onclick: () => (attr === 'data-theme-set' ? applyTheme(v, true) : applyAccent(v, true)) }, label)));
  const u = acc.account().user;
  const page = h('div', { class: 'page app-page' },
    h('div', { class: 'profile-head' },
      u ? h('span', { class: 'profile-avatar initial', 'aria-hidden': 'true' }, initial(u))
        : h('span', { class: 'profile-avatar', 'aria-hidden': 'true' }, icon('shield')),
      h('div', null, h('h1', { tabindex: '-1' }, u ? (u.name || u.login) : 'Profil'),
        h('p', null, u ? `@${u.login} · hisob ochilgan: ${tashkentDay.format(Date.parse(u.createdAt))}`
          : 'Hisobsiz ham ishlaydi. Kirsangiz, tarix va sozlamalar barcha qurilmalaringizda saqlanadi.'))),
  );
  // Sections as horizontal tabs (WAI-ARIA tabs: arrows, Home/End).
  /** @type {[string, string, () => any[]][]} */
  const sections = [
    ['account', 'Hisob', accountSection],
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
    : hash.startsWith('#/kirish') ? 'kirish'
    : hash.startsWith('#/tarix') ? 'tarix' : hash.startsWith('#/profil') ? 'profil' : 'home';
  const navKey = r === 'deal' || r === 'dalil' || r === 'kirish' ? 'profil' : r;
  for (const a of document.querySelectorAll('[data-route]')) {
    if (a.getAttribute('data-route') === navKey) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  /** @type {HTMLElement} */ (document.getElementById('dev-banner')).hidden = r !== 'deal' && r !== 'dalil';
  if (r === 'deal') renderDeal(main);
  else if (r === 'dalil') renderEvidence(main);
  else if (r === 'kirish') authPage(hash.startsWith('#/kirish/yangi') ? 'new' : 'in');
  else if (r === 'tarix') historyPage();
  else if (r === 'profil') profilePage();
  else home();
}
/** Header shows who is signed in on the Profil tab. */
function renderNavUser() {
  const link = document.querySelector('[data-route="profil"]');
  const label = link?.querySelector('.nav-label');
  const u = acc.account().user;
  if (label) label.textContent = u ? (u.name || u.login).split(' ')[0] : 'Profil';
  link?.classList.toggle('signed-in', !!u);
}
window.addEventListener('hashchange', () => { route(); window.scrollTo(0, 0); });
route();
acc.initAccount().then(() => {
  const u = acc.account().user;
  if (u?.settings?.theme) applyTheme(u.settings.theme);
  if (u?.settings?.accent) applyAccent(u.settings.accent);
  renderNavUser();
  acc.onAccount(renderNavUser);
  if (u) route();
});
