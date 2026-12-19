// @ts-check
/**
 * Stage 3 (part 2): owner objection form, B2B partners page, Simple mode result card + TTS.
 */
import * as api from '../api.js';
import { t, getLang } from '../i18n/index.js';
import { h, ico, toast } from '../ui.js';
import { analysePhone, analyseUsername, prepareCard } from '../../../../packages/risk/identifiers.js';
import { analyseLink } from '../../../../packages/risk/link.js';

/** @param {string} kind @param {string} v */
async function keyOf(kind, v) {
  if (kind === 'domain') { const l = analyseLink(v); return l.domain ? { key: l.domain, display: l.domain } : null; }
  if (kind === 'phone') { const p = analysePhone(v); return p.ok ? { key: /** @type {string} */ (p.e164), display: /** @type {string} */ (p.display) } : null; }
  if (kind === 'username') { const u = analyseUsername(v); return u.ok ? { key: u.name, display: '@' + u.name } : null; }
  if (kind === 'card') { const c = await prepareCard(v); return c.ok ? { key: c.card.hash, display: `${c.card.first4} •••• •••• ${c.card.last4}` } : null; }
  return null;
}

/** "My shop / card / number was reported by mistake" — goes into the moderator queue (MVP-022). */
export function objectionForm() {
  const err = h('p', { class: 'field-error', role: 'alert' });
  const kind = /** @type {HTMLSelectElement} */ (h('select', { class: 'input', id: 'ob-kind' }, ...['domain', 'card', 'phone', 'username'].map((k) => h('option', { value: k }, t(`kind.${k === 'domain' ? 'link' : k}`)))));
  const val = /** @type {HTMLInputElement} */ (h('input', { class: 'input pii', id: 'ob-val', autocomplete: 'off' }));
  const text = /** @type {HTMLTextAreaElement} */ (h('textarea', { class: 'input', id: 'ob-text', rows: '3', maxlength: '600', placeholder: t('obj.text.ph') }));
  const ok = /** @type {HTMLInputElement} */ (h('input', { type: 'checkbox', class: 'switch', id: 'ob-ok' }));
  const box = h('details', { class: 'glass card', 'data-objection': 'form' }, h('summary', null, h('strong', null, t('obj.title'))),
    h('div', { class: 'stack' }, h('p', { class: 'small muted' }, t('obj.d')),
      h('div', { class: 'field' }, h('label', { for: 'ob-kind' }, t('obj.kind')), kind),
      h('div', { class: 'field' }, h('label', { for: 'ob-val' }, t('obj.value')), val),
      h('div', { class: 'field' }, h('label', { for: 'ob-text' }, t('obj.text')), text),
      h('label', { class: 'setting', for: 'ob-ok' }, h('div', null, h('span', { class: 'small' }, t('obj.consent'))), ok), err,
      h('button', { class: 'btn', type: 'button', 'data-objection': 'send', onclick: async () => {
        err.textContent = '';
        const k = await keyOf(kind.value, val.value.trim());
        if (!k) { err.textContent = t('state.invalid'); return; }
        if (text.value.trim().length < 20) { err.textContent = t('obj.short'); return; }
        if (!ok.checked) { err.textContent = t('obj.consent'); return; }
        try {
          const r = await api.call('POST', '/api/reports/objection', { targetKind: kind.value, targetKey: k.key, targetDisplay: k.display, text: text.value.trim(), consent: true });
          box.replaceChildren(h('p', { class: 'banner', 'data-objection': 'sent' }, ico('check'), t('obj.sent', { n: r.objection.approvedReports })));
        } catch (x) { err.textContent = /** @type {any} */ (x).code === 'objection_open' ? t('obj.open') : t('state.error', { msg: /** @type {any} */ (x).code }); }
      } }, t('obj.send'))));
  return box;
}

/** #/partners — Checkout Shield for banks and marketplaces. */
export async function renderPartners() {
  const demoIn = /** @type {HTMLInputElement} */ (h('input', { class: 'input', id: 'pw-in', value: 'http://paymee.uz/login' }));
  const demoOut = h('p', { class: 'small', 'aria-live': 'polite' });
  const widget = h('div', { class: 'glass card stack', 'data-partner': 'widget' }, h('h3', null, ico('shield'), ' Checkout Shield'), h('p', { class: 'small muted' }, t('part.widget.d')),
    h('div', { class: 'field' }, h('label', { for: 'pw-in' }, t('part.widget.in')), demoIn),
    h('button', { class: 'btn btn-sm', type: 'button', 'data-partner': 'try', onclick: async () => {
      try { const r = await api.call('POST', '/api/scan', { kind: 'link', input: demoIn.value.trim() }); demoOut.textContent = `${t(`level.${r.result.level}`)} · ${r.result.signals.length} ${t('part.widget.signals')}`; demoOut.className = `small lv lv-${r.result.level}`; } catch (x) { demoOut.textContent = t('state.error', { msg: /** @type {any} */ (x).code }); }
    } }, t('part.widget.try')), demoOut);
  const code = h('pre', { class: 'original small', 'data-partner': 'api' }, `POST /api/scan
Content-Type: application/json

{ "kind": "link", "input": "http://paymee.uz/login" }

→ 200 { "result": { "level": "high", "score": 100,
          "signals": [{ "id": "link_lookalike", "sev": "high", "source": "rules" }] } }`);
  const err = h('p', { class: 'field-error', role: 'alert' });
  const f = (/** @type {string} */ id, /** @type {string} */ label, /** @type {string} */ tag = 'input') => { const el = /** @type {any} */ (h(tag, { class: 'input', id })); return { el, row: h('div', { class: 'field' }, h('label', { for: id }, label), el) }; };
  const org = f('pr-org', t('part.f.org')), name = f('pr-name', t('part.f.name')), contact = f('pr-contact', t('part.f.contact')), msg = f('pr-msg', t('part.f.msg'), 'textarea');
  const kind = /** @type {HTMLSelectElement} */ (h('select', { class: 'input', id: 'pr-kind' }, ...['bank', 'marketplace', 'telecom', 'government', 'other'].map((k) => h('option', { value: k }, t(`part.k.${k}`)))));
  const onprem = /** @type {HTMLInputElement} */ (h('input', { type: 'checkbox', class: 'switch', id: 'pr-onprem' }));
  const ok = /** @type {HTMLInputElement} */ (h('input', { type: 'checkbox', class: 'switch', id: 'pr-ok' }));
  const form = h('div', { class: 'glass card stack' }, h('h2', null, t('part.form')), org.row, h('div', { class: 'field' }, h('label', { for: 'pr-kind' }, t('part.f.kind')), kind), name.row, contact.row, msg.row,
    h('label', { class: 'setting', for: 'pr-onprem' }, h('div', null, h('strong', null, t('part.f.onprem')), h('span', { class: 'small muted' }, t('part.f.onprem.d'))), onprem),
    h('label', { class: 'setting', for: 'pr-ok' }, h('div', null, h('span', { class: 'small' }, t('part.f.consent'))), ok), err,
    h('button', { class: 'btn btn-primary', type: 'button', 'data-partner': 'send', onclick: async () => {
      err.textContent = '';
      if (!ok.checked) { err.textContent = t('part.f.consent'); return; }
      try {
        await api.call('POST', '/api/partners/request', { org: org.el.value, kind: kind.value, name: name.el.value, contact: contact.el.value, message: msg.el.value, onPremise: onprem.checked, consent: true });
        form.replaceChildren(h('p', { class: 'banner', 'data-partner': 'sent' }, ico('check'), t('part.sent')));
      } catch (x) { err.textContent = t(`part.err.${/** @type {any} */ (x).code}`) !== `part.err.${/** @type {any} */ (x).code}` ? t(`part.err.${/** @type {any} */ (x).code}`) : t('state.error', { msg: /** @type {any} */ (x).code }); }
    } }, t('part.send')));
  return h('section', { class: 'view', 'aria-labelledby': 'pt-h' },
    h('div', { class: 'view-head' }, h('a', { class: 'icon-btn', href: '#/profile', 'aria-label': t('common.back') }, ico('back')), h('h1', { id: 'pt-h' }, t('part.title'))),
    h('p', { class: 'muted' }, t('part.d')),
    h('div', { class: 'grid-2' }, widget, h('div', { class: 'glass card stack' }, h('h3', null, 'REST API'), h('p', { class: 'small muted' }, t('part.api.d')), code,
      h('ul', { class: 'list' }, ...['p1', 'p2', 'p3'].map((k) => h('li', { class: 'item' }, ico('check'), h('span', null, t(`part.${k}`))))))),
    form);
}

// ---------------------------------------------------------------- Simple mode + TTS
/**
 * TtsProvider: Web Speech API (uz → ru voice) or plain text. A future own TTS server plugs in here.
 * Only fixed card texts are spoken — never card numbers, codes or other values from the message.
 */
export const tts = {
  available: () => typeof speechSynthesis !== 'undefined',
  /** @param {string} text */
  speak(text) {
    if (!this.available()) return false;
    const voices = speechSynthesis.getVoices();
    const want = getLang() === 'en' ? ['en'] : getLang() === 'ru' ? ['ru'] : ['uz', 'ru'];
    const voice = want.map((l) => voices.find((v) => v.lang.toLowerCase().startsWith(l))).find(Boolean);
    const u = new SpeechSynthesisUtterance(text);
    if (voice) { u.voice = voice; u.lang = voice.lang; }
    speechSynthesis.cancel(); speechSynthesis.speak(u);
    return true;
  },
};

/** One big plain-language card instead of scores (A30). @param {string} level */
export function simpleCard(level) {
  const kind = level === 'high' ? 'stop' : level === 'low' ? 'ok' : 'ask';
  const say = t(`simple.${kind}`) + '. ' + t(`simple.${kind}.d`);
  return h('section', { class: `simple-card lv lv-${level === 'low' ? 'low' : level === 'high' ? 'high' : 'caution'}`, 'data-simple': kind },
    h('h2', null, t(`simple.${kind}`)), h('p', null, t(`simple.${kind}.d`)),
    h('button', { class: 'btn btn-block', type: 'button', 'data-simple': 'speak', onclick: () => { if (!tts.speak(say)) toast(t('simple.noTts')); } }, ico('message'), t('simple.read')));
}
