// @ts-check
/** Community Report: moderated, privacy-warned, never an automatic accusation. */
import * as api from '../api.js';
import { t, when } from '../i18n/index.js';
import { h, ico, toast } from '../ui.js';
import { prepareCard, analysePhone, analyseUsername } from '../../../../packages/risk/identifiers.js';
import { analyseLink } from '../../../../packages/risk/link.js';
import { objectionForm } from './extra.js';

const INCIDENTS = ['fake_shop', 'prepayment', 'phishing_link', 'fake_support', 'card_request', 'fake_delivery', 'other'];
const TARGETS = ['domain', 'phone', 'username', 'card', 'other'];
/** @type {{targetKind:string, value:string}|null} */ let prefill = null;
/** @param {{targetKind:string, value:string}} p */
export function setReportPrefill(p) { prefill = p; }

/** Turn what the user typed into the minimised key the server accepts. @param {string} kind @param {string} v */
async function keyOf(kind, v) {
  if (kind === 'other') return { key: '', display: '' };
  if (kind === 'domain') { const l = analyseLink(v); return l.domain ? { key: l.domain, display: l.domain } : null; }
  if (kind === 'phone') { const p = analysePhone(v); return p.ok ? { key: /** @type {string} */ (p.e164), display: /** @type {string} */ (p.display) } : null; }
  if (kind === 'username') { const u = analyseUsername(v); return u.ok ? { key: u.name, display: '@' + u.name } : null; }
  // MVP-002: outside demo a card report carries only first4/last4 — no linkable key
  if (kind === 'card') { const c = await prepareCard(v); return c.ok ? { key: api.demoMode() ? c.card.hash : '', display: `${c.card.first4} •••• •••• ${c.card.last4}` } : null; }
  return null;
}

export async function renderReport() {
  const p = prefill; prefill = null;
  const err = h('p', { class: 'field-error', role: 'alert' });
  const inc = /** @type {HTMLSelectElement} */ (h('select', { class: 'input', id: 'r-inc' }, ...INCIDENTS.map((i) => h('option', { value: i }, t(`inc.${i}`)))));
  const tk = /** @type {HTMLSelectElement} */ (h('select', { class: 'input', id: 'r-tk' }, ...TARGETS.map((k) => h('option', { value: k, selected: p?.targetKind === k }, k === 'other' ? t('report.target.other') : t(`kind.${k === 'domain' ? 'link' : k}`)))));
  const val = /** @type {HTMLInputElement} */ (h('input', { class: 'input pii', id: 'r-val', autocomplete: 'off', value: p?.value || '' }));
  const valField = h('div', { class: 'field' }, h('label', { for: 'r-val' }, t('report.targetValue')), val);
  const desc = /** @type {HTMLTextAreaElement} */ (h('textarea', { class: 'input', id: 'r-desc', rows: '4', maxlength: '500', placeholder: t('report.description.ph') }));
  const ev = /** @type {HTMLInputElement} */ (h('input', { class: 'input', id: 'r-ev', maxlength: '300', placeholder: t('report.evidence.ph') }));
  const consent = /** @type {HTMLInputElement} */ (h('input', { type: 'checkbox', id: 'r-ok', class: 'switch' }));
  const sync = () => { valField.hidden = tk.value === 'other'; };
  tk.addEventListener('change', sync); sync();
  const form = h('form', { class: 'glass card stack', novalidate: true },
    h('p', { class: 'muted' }, t('report.d')),
    h('div', { class: 'field' }, h('label', { for: 'r-inc' }, t('report.incident')), inc),
    h('div', { class: 'field' }, h('label', { for: 'r-tk' }, t('report.target')), tk), valField,
    h('div', { class: 'field' }, h('label', { for: 'r-desc' }, t('report.description')), desc),
    h('div', { class: 'field' }, h('label', { for: 'r-ev' }, `${t('report.evidence')}`), ev),
    h('label', { class: 'setting', for: 'r-ok' }, h('div', null, h('span', { class: 'small' }, t('report.privacy'))), consent),
    err, h('button', { class: 'btn btn-primary btn-block', type: 'submit' }, ico('flag'), t('report.send')));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    err.textContent = '';
    const k = await keyOf(tk.value, val.value.trim());
    if (!k) { err.textContent = t('state.invalid'); val.setAttribute('aria-invalid', 'true'); val.focus(); return; }
    if (desc.value.trim().length < 10) { err.textContent = t('common.required'); desc.setAttribute('aria-invalid', 'true'); desc.focus(); return; }
    if (!consent.checked) { err.textContent = t('report.privacy'); consent.focus(); return; }
    try {
      await api.submitReport({ incident: inc.value, targetKind: tk.value, targetKey: k.key, targetDisplay: k.display, description: desc.value.trim(), evidence: ev.value.trim(), consent: true });
      toast(t('report.sent'));
      location.hash = api.signedIn() ? '#/profile' : '#/alerts';
    } catch (x) {
      const code = /** @type {any} */ (x).code;
      err.textContent = code === 'report_duplicate' ? t('report.duplicate') : t('state.error', { msg: code });
    }
  });
  /** Inline appeal form for a rejected report (MVP-022). @param {any} r */
  const appealBox = (r) => {
    if (!r.canAppeal) return null;
    const box = h('details', { class: 'stack' });
    const txt = /** @type {HTMLTextAreaElement} */ (h('textarea', { class: 'input', rows: '3', maxlength: '500', 'aria-label': t('report.appeal'), placeholder: t('report.appeal.ph') }));
    const e2 = h('p', { class: 'field-error', role: 'alert' });
    const send = h('button', { class: 'btn btn-sm', type: 'button' }, t('report.appeal.send'));
    send.addEventListener('click', async () => {
      e2.textContent = '';
      if (txt.value.trim().length < 10) { e2.textContent = t('common.required'); txt.focus(); return; }
      try { await api.appealReport(r.id, txt.value.trim()); toast(t('report.appeal.sent')); drawMine(); } catch (x) { e2.textContent = t('state.error', { msg: /** @type {any} */ (x).code }); }
    });
    box.append(h('summary', null, t('report.appeal')), txt, e2, send);
    return box;
  };
  const mine = h('div', { class: 'stack' });
  const drawMine = () => api.myReports().then((list) => mine.replaceChildren(h('h2', null, t('profile.reports')), list.length ? h('ul', { class: 'list' }, ...list.map((/** @type {any} */ r) => h('li', { class: 'item' },
    h('div', { class: 'item-main' }, h('strong', null, t(`inc.${r.incident}`)), h('span', { class: 'pii' }, [r.targetDisplay, when(r.createdAt)].filter(Boolean).join(' · ')), appealBox(r)),
    h('span', { class: `chip lv lv-${r.status === 'approved' ? 'low' : ['rejected', 'expired'].includes(r.status) ? 'unknown' : 'caution'}` }, t(`report.status.${r.status}`))))) : h('p', { class: 'muted' }, t('report.mine.empty')))).catch(() => {});
  if (api.signedIn()) drawMine();
  return h('section', { class: 'view', 'aria-labelledby': 'r-h' }, h('div', { class: 'view-head' }, h('h1', { id: 'r-h' }, t('report.title'))), h('div', { class: 'grid-2' }, form, mine), objectionForm());
}
