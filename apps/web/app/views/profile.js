// @ts-check
/** Profile, authentication, appearance, Privacy Center, account management, dashboard, about. */
import * as api from '../api.js';
import * as store from '../store.js';
import { t, num, getLang, LANGS } from '../i18n/index.js';
import { h, ico, toast, confirm, downloadJson, stagger } from '../ui.js';
import { appearanceControls, applyPrefs, rerender, APP_VERSION, canInstall, install } from '../app.js';
import { ENGINE_VERSION } from '../../../../packages/risk/core.js';

/** @param {string} href @param {string} iconName @param {string} label @param {string} [sub] */
const link = (href, iconName, label, sub) => h('a', { class: 'item', href }, ico(iconName), h('div', { class: 'item-main' }, h('strong', null, label), sub ? h('span', null, sub) : null), ico('chevron'));

export async function renderProfile() {
  const u = api.state.user;
  const head = u
    ? h('div', { class: 'glass card row' }, h('span', { class: 'icon-btn', 'aria-hidden': 'true' }, ico('user')),
      h('div', { class: 'item-main' }, h('strong', null, u.name || u.login), h('span', { class: 'small muted' }, `@${u.login} · ${t('profile.role', { role: t(`role.${u.role}`) })}`)),
      h('button', { class: 'btn btn-sm', type: 'button', onclick: async () => { await api.logout(); toast(t('auth.signedOut')); rerender(); } }, ico('logout'), t('profile.signout')))
    : h('div', { class: 'glass card stack' }, h('strong', null, t('profile.guest')), h('p', { class: 'small muted' }, t('profile.guest.hint')),
      h('div', { class: 'row' }, h('a', { class: 'btn btn-primary', href: '#/auth/signin' }, t('profile.signin')), h('a', { class: 'btn', href: '#/auth/signup' }, t('profile.signup'))));
  const items = [
    link('#/dashboard', 'chart', t('profile.dashboard')),
    link('#/sessions', 'folder', t('profile.sessions')),
    link('#/profile/appearance', 'palette', t('profile.appearance'), `${t(`theme.${store.prefs().palette}`)} · ${t(`theme.${store.prefs().theme}`)}`),
    link('#/profile/privacy', 'lock', t('profile.privacy')),
    u ? link('#/profile/account', 'settings', t('profile.account')) : null,
    link('#/report', 'flag', t('report.title')),
    api.demoMode() ? link('#/demo', 'play', t('profile.demo')) : null,
    link('#/partners', 'chart', t('part.title')),
    link('#/about', 'info', t('profile.about')),
    api.isStaff() ? h('a', { class: 'item', href: '/admin.html' }, ico('shield'), h('div', { class: 'item-main' }, h('strong', null, t('profile.admin'))), ico('chevron')) : null,
    api.demoMode() ? h('a', { class: 'item', href: '/classic.html' }, ico('scan'), h('div', { class: 'item-main' }, h('strong', null, t('profile.classic'))), ico('chevron')) : null,
  ].filter(Boolean);
  const langs = h('div', { class: 'seg', role: 'group', 'aria-label': t('top.lang') }, ...LANGS.map((l) => h('button', { type: 'button', 'aria-pressed': String(getLang() === l), onclick: () => { applyPrefs({ lang: l }, true); rerender(); } }, t(`lang.${l}`))));
  return h('section', { class: 'view', 'aria-labelledby': 'p-h' },
    h('div', { class: 'view-head' }, h('h1', { id: 'p-h' }, t('profile.title'))),
    head, langs,
    canInstall() ? h('button', { class: 'btn', type: 'button', onclick: install }, ico('download'), t('install.app')) : null,
    h('nav', { class: 'list', 'aria-label': t('profile.title') }, ...items));
}

/** @param {'signin'|'signup'} mode */
export async function renderAuth(mode) {
  const err = h('p', { class: 'field-error', role: 'alert' });
  const login = /** @type {HTMLInputElement} */ (h('input', { class: 'input', id: 'a-login', autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false', required: true }));
  const pw = /** @type {HTMLInputElement} */ (h('input', { class: 'input', id: 'a-pw', type: 'password', autocomplete: mode === 'signup' ? 'new-password' : 'current-password', required: true }));
  const name = /** @type {HTMLInputElement} */ (h('input', { class: 'input', id: 'a-name', autocomplete: 'name', maxlength: '60' }));
  const totp = /** @type {HTMLInputElement} */ (h('input', { class: 'input', id: 'a-totp', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '6', pattern: '[0-9]{6}' }));
  const totpField = h('div', { class: 'field', hidden: true }, h('label', { for: 'a-totp' }, t('mfa.code')), totp, h('p', { class: 'hint' }, t('mfa.code.hint')));
  const btn = /** @type {HTMLButtonElement} */ (h('button', { class: 'btn btn-primary btn-block', type: 'submit' }, mode === 'signup' ? t('profile.signup') : t('profile.signin')));
  const form = h('form', { class: 'glass card stack', novalidate: true },
    h('div', { class: 'field' }, h('label', { for: 'a-login' }, t('auth.login')), login, mode === 'signup' ? h('p', { class: 'hint' }, t('auth.login.hint')) : null),
    h('div', { class: 'field' }, h('label', { for: 'a-pw' }, t('auth.password')), pw, mode === 'signup' ? h('p', { class: 'hint' }, t('auth.password.hint')) : null),
    mode === 'signup' ? h('div', { class: 'field' }, h('label', { for: 'a-name' }, t('auth.name')), name) : null,
    mode === 'signup' ? null : totpField,
    err, btn,
    mode === 'signup' ? null : h('p', { class: 'small' }, h('a', { href: '#/auth/recover' }, t('auth.forgot'))),
    h('p', { class: 'small muted' }, mode === 'signup' ? t('auth.haveAccount') : t('auth.noAccount'), ' ', h('a', { href: mode === 'signup' ? '#/auth/signin' : '#/auth/signup' }, mode === 'signup' ? t('profile.signin') : t('profile.signup'))));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    err.textContent = '';
    if (!login.value.trim() || !pw.value) { err.textContent = t('common.required'); (login.value.trim() ? pw : login).focus(); return; }
    btn.disabled = true;
    try {
      if (mode === 'signup') await api.register({ login: login.value.trim(), password: pw.value, name: name.value.trim() });
      else await api.login({ login: login.value.trim(), password: pw.value, ...(totp.value ? { totp: totp.value.trim() } : {}) });
      await api.saveSettings(store.prefs());
      toast(t('auth.signedIn'));
      location.hash = '#/profile';
    } catch (x) {
      const code = /** @type {any} */ (x).code;
      if (code === 'mfa_required' || code === 'mfa_invalid') { totpField.hidden = false; totp.focus(); }
      err.textContent = /** @type {any} */ (x).status ? /** @type {any} */ (x).message : t('state.serverDown'); btn.disabled = false;
    }
  });
  return h('section', { class: 'view', 'aria-labelledby': 'a-h' }, h('div', { class: 'view-head' }, h('a', { class: 'icon-btn', href: '#/profile', 'aria-label': t('common.back') }, ico('back')), h('h1', { id: 'a-h' }, mode === 'signup' ? t('auth.signup.title') : t('auth.signin.title'))), form);
}

export async function renderAppearance() {
  const box = h('div', { class: 'glass card stack' });
  const p = store.prefs();
  const edge = () => {
    const q = store.prefs();
    return [
      h('label', { class: 'setting' }, h('div', null, h('strong', null, t('edge.setting')), h('span', { class: 'small muted' }, t('edge.setting.d'))),
        h('input', { class: 'switch', type: 'checkbox', role: 'switch', checked: q.edgeAssist, onchange: (/** @type {any} */ e) => { applyPrefs({ edgeAssist: e.target.checked }, true); rerender(); } })),
      h('div', { class: 'field' }, h('span', { class: 'field-label' }, t('edge.side')), h('div', { class: 'seg', role: 'group', 'aria-label': t('edge.side') }, ...['left', 'right'].map((s) => h('button', { type: 'button', 'aria-pressed': String(q.edgeSide === s), onclick: () => { applyPrefs({ edgeSide: /** @type {any} */ (s) }, true); rerender(); } }, t(`edge.${s}`))))),
    ];
  };
  const draw = () => box.replaceChildren(...appearanceControls(draw), ...edge());
  draw();
  void p;
  return h('section', { class: 'view', 'aria-labelledby': 'ap-h' }, h('div', { class: 'view-head' }, h('a', { class: 'icon-btn', href: '#/profile', 'aria-label': t('common.back') }, ico('back')), h('h1', { id: 'ap-h' }, t('profile.appearance'))), box);
}

/** MVP-024: forgotten password → login + one-time recovery code (+ TOTP if MFA is on) → new password. */
export async function renderRecover() {
  const err = h('p', { class: 'field-error', role: 'alert' });
  const input = (/** @type {string} */ id, /** @type {Record<string,string>} */ attrs = {}) => /** @type {HTMLInputElement} */ (h('input', { class: 'input', id, ...attrs }));
  const login = input('rc-login', { autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false' });
  const code = input('rc-code', { autocomplete: 'one-time-code', autocapitalize: 'characters', spellcheck: 'false', maxlength: '20' });
  const pw = input('rc-pw', { type: 'password', autocomplete: 'new-password' });
  const totp = input('rc-totp', { inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '6' });
  const totpField = h('div', { class: 'field', hidden: true }, h('label', { for: 'rc-totp' }, t('mfa.code')), totp, h('p', { class: 'hint' }, t('mfa.code.hint')));
  const btn = /** @type {HTMLButtonElement} */ (h('button', { class: 'btn btn-primary btn-block', type: 'submit' }, t('auth.recover.submit')));
  const form = h('form', { class: 'glass card stack', novalidate: true },
    h('p', { class: 'muted' }, t('auth.recover.d')),
    h('div', { class: 'field' }, h('label', { for: 'rc-login' }, t('auth.login')), login),
    h('div', { class: 'field' }, h('label', { for: 'rc-code' }, t('auth.recover.code')), code),
    h('div', { class: 'field' }, h('label', { for: 'rc-pw' }, t('auth.new')), pw, h('p', { class: 'hint' }, t('auth.password.hint'))),
    totpField, err, btn,
    h('p', { class: 'small muted' }, t('auth.recover.nocodes')));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    err.textContent = '';
    if (!login.value.trim() || !code.value.trim() || !pw.value) { err.textContent = t('common.required'); return; }
    btn.disabled = true;
    try {
      await api.recover({ login: login.value.trim(), code: code.value.trim(), password: pw.value, ...(totp.value ? { totp: totp.value.trim() } : {}) });
      toast(t('auth.recovered'));
      location.hash = '#/profile';
    } catch (x) {
      const c = /** @type {any} */ (x).code;
      if (c === 'mfa_required' || c === 'mfa_invalid') { totpField.hidden = false; totp.focus(); }
      err.textContent = /** @type {any} */ (x).status ? /** @type {any} */ (x).message : t('state.serverDown'); btn.disabled = false;
    }
  });
  return h('section', { class: 'view', 'aria-labelledby': 'rc-h' }, h('div', { class: 'view-head' }, h('a', { class: 'icon-btn', href: '#/auth/signin', 'aria-label': t('common.back') }, ico('back')), h('h1', { id: 'rc-h' }, t('auth.recover.title'))), form);
}

/** Privacy Center AI card: the opt-out switch and what the connected provider is (MVP-024). */
function aiPrivacyCard() {
  const p = store.prefs();
  const info = h('p', { class: 'small muted' }, t('state.loading'));
  api.aiStatus().then((st) => { info.textContent = st.provider ? t('privacy.ai.provider', { provider: st.mode === 'demo' ? `${st.provider} (DEMO)` : st.provider, model: st.model || '—', prompt: st.promptVersion || '—' }) : t('privacy.ai.local'); })
    .catch(() => { info.textContent = t('privacy.ai.local'); });
  // On-premise only: a standing "use automatically" switch (our own server; masking still happens first).
  const autoRow = h('label', { class: 'setting', hidden: true }, h('div', null, h('strong', null, t('privacy.ai.auto')), h('span', { class: 'small muted' }, t('privacy.ai.auto.d'))),
    h('input', { class: 'switch', type: 'checkbox', role: 'switch', 'aria-label': t('privacy.ai.auto'), checked: p.aiConsent === 'auto', onchange: (/** @type {any} */ e) => { applyPrefs({ aiConsent: e.target.checked ? 'auto' : 'ask' }, true); } }));
  api.aiStatus().then((st) => { autoRow.hidden = !st.onPremise || store.prefs().aiConsent === 'never'; }).catch(() => {});
  return h('div', { class: 'glass card stack', id: 'ai-privacy' },
    h('label', { class: 'setting' }, h('div', null, h('strong', null, t('privacy.ai')), h('span', { class: 'small muted' }, t('privacy.ai.d'))),
      h('input', { class: 'switch', type: 'checkbox', role: 'switch', 'aria-label': t('privacy.ai'), checked: p.aiConsent !== 'never', onchange: (/** @type {any} */ e) => { applyPrefs({ aiConsent: e.target.checked ? 'ask' : 'never' }, true); rerender(); } })),
    autoRow, info, h('p', { class: 'small' }, t('privacy.ai.sent')));
}

export async function renderPrivacy() {
  const p = store.prefs();
  const toggle = (/** @type {'saveHistory'|'privacyMode'|'notifications'} */ key, /** @type {string} */ label, /** @type {string} */ desc) =>
    h('label', { class: 'setting' }, h('div', null, h('strong', null, label), h('span', { class: 'small muted' }, desc)),
      h('input', { class: 'switch', type: 'checkbox', role: 'switch', checked: p[key], onchange: (/** @type {any} */ e) => { applyPrefs({ [key]: e.target.checked }, true); } }));
  return h('section', { class: 'view', 'aria-labelledby': 'pv-h' },
    h('div', { class: 'view-head' }, h('a', { class: 'icon-btn', href: '#/profile', 'aria-label': t('common.back') }, ico('back')), h('h1', { id: 'pv-h' }, t('privacy.title'))),
    h('div', { class: 'glass card' },
      toggle('saveHistory', t('privacy.history'), t('privacy.history.d')),
      toggle('privacyMode', t('privacy.mode'), t('privacy.mode.d')),
      toggle('notifications', t('privacy.notifications'), t('privacy.notifications.d'))),
    aiPrivacyCard(),
    h('div', { class: 'grid-2' },
      h('div', { class: 'glass card stack' }, h('h3', null, t('privacy.export')), h('p', { class: 'small muted' }, t('privacy.export.d')),
        h('button', { class: 'btn', type: 'button', onclick: async () => { try { downloadJson(`checkout-data-${new Date().toISOString().slice(0, 10)}.json`, await api.exportAll()); } catch (e) { toast(t('state.error', { msg: /** @type {any} */ (e).code })); } } }, ico('download'), t('privacy.export'))),
      h('div', { class: 'glass card stack' }, h('h3', null, t('privacy.delete')), h('p', { class: 'small muted' }, t('privacy.delete.d')),
        h('button', { class: 'btn btn-danger', type: 'button', onclick: async () => {
          if (!(await confirm(t('privacy.delete.confirm'), t('privacy.delete')))) return;
          if (api.signedIn()) { try { await api.clearHistory(); } catch { /* offline: device data still goes */ } }
          store.clearDevice(); applyPrefs(); toast(t('privacy.deleted')); rerender();
        } }, ico('trash'), t('privacy.delete')))),
    h('div', { class: 'glass card stack' }, h('h3', null, t('privacy.permissions')), h('p', { class: 'small' }, t('privacy.permissions.d')), h('h3', null, t('privacy.collected')), h('p', { class: 'small' }, t('privacy.collected.d'))));
}

export async function renderAccount() {
  if (!api.signedIn()) { location.hash = '#/auth/signin'; return h('div'); }
  const msg = h('p', { class: 'field-error', role: 'alert' });
  const cur = /** @type {HTMLInputElement} */ (h('input', { class: 'input', id: 'c-cur', type: 'password', autocomplete: 'current-password' }));
  const nw = /** @type {HTMLInputElement} */ (h('input', { class: 'input', id: 'c-new', type: 'password', autocomplete: 'new-password' }));
  const pwForm = h('form', { class: 'glass card stack', novalidate: true }, h('h2', null, t('auth.changePassword')),
    h('div', { class: 'field' }, h('label', { for: 'c-cur' }, t('auth.current')), cur), h('div', { class: 'field' }, h('label', { for: 'c-new' }, t('auth.new')), nw, h('p', { class: 'hint' }, t('auth.password.hint'))), msg,
    h('button', { class: 'btn', type: 'submit' }, t('common.save')));
  pwForm.addEventListener('submit', async (e) => { e.preventDefault(); msg.textContent = ''; try { await api.changePassword({ current: cur.value, password: nw.value }); toast(t('auth.passwordChanged')); cur.value = ''; nw.value = ''; } catch (x) { msg.textContent = /** @type {any} */ (x).message; } });
  const del = /** @type {HTMLInputElement} */ (h('input', { class: 'input', id: 'd-pw', type: 'password', autocomplete: 'current-password' }));
  const delMsg = h('p', { class: 'field-error', role: 'alert' });
  const delForm = h('form', { class: 'glass card stack', novalidate: true }, h('h2', null, t('auth.delete')), h('p', { class: 'small muted' }, t('auth.delete.d')),
    h('div', { class: 'field' }, h('label', { for: 'd-pw' }, t('auth.delete.confirm')), del), delMsg, h('button', { class: 'btn btn-danger', type: 'submit' }, ico('trash'), t('auth.delete')));
  delForm.addEventListener('submit', async (e) => { e.preventDefault(); delMsg.textContent = ''; if (!(await confirm(t('auth.delete.d'), t('auth.delete')))) return; try { await api.deleteAccount(del.value); toast(t('auth.deleted')); location.hash = '#/profile'; } catch (x) { delMsg.textContent = /** @type {any} */ (x).message; } });
  return h('section', { class: 'view', 'aria-labelledby': 'acc-h' }, h('div', { class: 'view-head' }, h('a', { class: 'icon-btn', href: '#/profile', 'aria-label': t('common.back') }, ico('back')), h('h1', { id: 'acc-h' }, t('profile.account'))), h('div', { class: 'grid-2' }, pwForm, delForm, mfaCard(), recoveryCard(), sessionsCard()));
}

/** Two-step sign-in (TOTP): password → secret for the authenticator app → first code. */
function mfaCard() {
  const box = h('div', { class: 'glass card stack', id: 'mfa-card' });
  const msg = h('p', { class: 'field-error', role: 'alert' });
  const pw = /** @type {HTMLInputElement} */ (h('input', { class: 'input', id: 'm-pw', type: 'password', autocomplete: 'current-password' }));
  const code = /** @type {HTMLInputElement} */ (h('input', { class: 'input', id: 'm-code', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '6' }));
  const pwField = h('div', { class: 'field' }, h('label', { for: 'm-pw' }, t('auth.current')), pw);
  const codeField = h('div', { class: 'field' }, h('label', { for: 'm-code' }, t('mfa.code')), code);
  const draw = () => {
    msg.textContent = ''; pw.value = ''; code.value = '';
    const on = !!api.state.user?.mfa;
    box.replaceChildren(h('h2', null, t('mfa.title')), h('p', { class: 'small muted' }, t(on ? 'mfa.on' : 'mfa.off')),
      pwField, on ? codeField : null, msg,
      h('button', { class: on ? 'btn btn-ghost' : 'btn', type: 'button', onclick: on ? disable : setup }, t(on ? 'mfa.disable' : 'mfa.setup')));
  };
  async function setup() {
    msg.textContent = '';
    try {
      const r = await api.mfaSetup(pw.value);
      box.replaceChildren(h('h2', null, t('mfa.title')), h('p', { class: 'small' }, t('mfa.scan')),
        h('p', { class: 'original pii', 'data-mfa': 'secret' }, r.secret), h('p', { class: 'small muted pii' }, r.uri),
        codeField, msg, h('button', { class: 'btn btn-primary', type: 'button', onclick: enable }, t('mfa.enable')));
      code.focus();
    } catch (x) { msg.textContent = /** @type {any} */ (x).message; }
  }
  async function enable() {
    try { await api.mfaEnable(code.value.trim()); toast(t('mfa.enabled')); draw(); } catch (x) { msg.textContent = /** @type {any} */ (x).message; }
  }
  async function disable() {
    try { await api.mfaDisable(pw.value, code.value.trim()); toast(t('mfa.disabled')); draw(); } catch (x) { msg.textContent = /** @type {any} */ (x).message; }
  }
  draw();
  return box;
}

/** MVP-024: one-time recovery codes, shown once after a password re-check. */
function recoveryCard() {
  const box = h('div', { class: 'glass card stack', id: 'recovery-card' });
  const msg = h('p', { class: 'field-error', role: 'alert' });
  const pw = /** @type {HTMLInputElement} */ (h('input', { class: 'input', id: 'rk-pw', type: 'password', autocomplete: 'current-password' }));
  const status = h('p', { class: 'small muted' }, t('state.loading'));
  const show = (/** @type {any} */ st) => { status.textContent = st.total ? t('rec.status', { remaining: st.remaining, total: st.total }) : t('rec.none'); };
  api.recoveryStatus().then(show).catch(() => { status.textContent = ''; });
  const gen = async () => {
    msg.textContent = '';
    try {
      const r = await api.recoveryCodes(pw.value);
      pw.value = '';
      show(r);
      box.replaceChildren(h('h2', null, t('rec.title')), h('p', { class: 'banner' }, ico('info'), t('rec.warn')),
        h('ol', { class: 'codes num', 'data-recovery': 'codes' }, ...r.codes.map((/** @type {string} */ c) => h('li', { class: 'pii' }, c))),
        h('button', { class: 'btn', type: 'button', onclick: () => downloadJson('checkout-recovery-codes.json', { login: api.state.user?.login, createdAt: r.createdAt, codes: r.codes }) }, ico('download'), t('rec.download')), status);
    } catch (x) { msg.textContent = /** @type {any} */ (x).message; }
  };
  box.append(h('h2', null, t('rec.title')), h('p', { class: 'small muted' }, t('rec.d')), status,
    h('div', { class: 'field' }, h('label', { for: 'rk-pw' }, t('auth.current')), pw), msg,
    h('button', { class: 'btn', type: 'button', onclick: gen }, t('rec.generate')));
  return box;
}

function sessionsCard() {
  return h('div', { class: 'glass card stack' }, h('h2', null, t('sess.title')), h('p', { class: 'small muted' }, t('sess.d')),
    h('button', { class: 'btn', type: 'button', onclick: async () => { try { const n = await api.logoutOthers(); toast(t('sess.done', { n })); } catch (x) { toast(/** @type {any} */ (x).message); } } }, t('sess.revoke')));
}

export async function renderDashboard() {
  const box = h('div', { class: 'stack' }, h('div', { class: 'bento' }, h('div', { class: 'skel' }), h('div', { class: 'skel' }), h('div', { class: 'skel' }), h('div', { class: 'skel' })));
  api.stats().then((s) => {
    if (!s.total) { box.replaceChildren(h('div', { class: 'glass empty' }, ico('chart'), h('p', null, t('dash.empty')), h('a', { class: 'btn btn-primary', href: '#/scan' }, ico('scan'), t('home.scanner')))); return; }
    const max = Math.max(1, ...s.week);
    const days = [...Array(7)].map((_, i) => new Intl.DateTimeFormat(getLang() === 'uz' ? 'uz-Latn-UZ' : getLang(), { weekday: 'short', timeZone: 'Asia/Tashkent' }).format(new Date(Date.now() - (6 - i) * 86400_000)));
    const kinds = Object.entries(s.byKind).filter(([, n]) => Number(n) > 0).sort((a, b) => Number(b[1]) - Number(a[1]));
    const kmax = Math.max(1, ...kinds.map(([, n]) => Number(n)));
    const tile = (/** @type {string} */ label, /** @type {number} */ v, /** @type {string} */ lv) => h('div', { class: `glass tile lv lv-${lv}` }, h('span', { class: 'num' }, num(v)), h('span', null, label));
    const bento = h('div', { class: 'bento' },
      tile(t('dash.total'), s.total, 'unknown'), tile(t('dash.signals'), s.signals, 'caution'), tile(t('dash.high'), s.byLevel.high, 'high'), tile(t('dash.unknown'), s.byLevel.unknown, 'unknown'),
      h('div', { class: 'glass tile wide' }, h('h3', null, t('dash.week')), h('div', { class: 'bars', role: 'img', 'aria-label': `${t('dash.week')}: ${s.week.join(', ')}` }, ...s.week.map((/** @type {number} */ n) => { const b = h('i'); b.style.height = `${(n / max) * 100}%`; return b; })), h('div', { class: 'bars-labels', 'aria-hidden': 'true' }, ...days.map((d) => h('span', null, d)))),
      h('div', { class: 'glass tile wide' }, h('h3', null, t('dash.kinds')), ...kinds.map(([k, n]) => { const b = h('b'); b.style.width = `${(Number(n) / kmax) * 100}%`; return h('div', { class: 'hbar' }, h('span', null, t(`kind.${k}`)), h('i', null, b), h('span', { class: 'num' }, String(n))); })));
    stagger(bento, 90);
    box.replaceChildren(bento, h('p', { class: 'small muted' }, t('dash.note')));
  }).catch((e) => box.replaceChildren(h('p', { class: 'banner err' }, ico('alert'), t('state.error', { msg: e.code }))));
  return h('section', { class: 'view', 'aria-labelledby': 'd-h' }, h('div', { class: 'view-head' }, h('h1', { id: 'd-h' }, t('dash.title'))), box);
}

export async function renderAbout() {
  return h('section', { class: 'view', 'aria-labelledby': 'ab-h' },
    h('div', { class: 'view-head' }, h('a', { class: 'icon-btn', href: '#/profile', 'aria-label': t('common.back') }, ico('back')), h('h1', { id: 'ab-h' }, t('profile.about'))),
    h('div', { class: 'glass card stack' }, h('h2', null, 'CHECK-OUT'), h('p', null, t('brand.tagline'), ' · Think. Check. Pay.'), h('p', { class: 'muted' }, t('about.text')), h('p', { class: 'small' }, t('about.real')),
      h('p', { class: 'small muted' }, t('about.version', { v: APP_VERSION, e: ENGINE_VERSION })), h('p', { class: 'small muted' }, t('brand.team'))));
}
