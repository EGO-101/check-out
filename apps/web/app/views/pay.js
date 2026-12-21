// @ts-check
/**
 * CHECK-OUT Pay v1 — Xavfsiz bitim (MVP-038). Sandbox only: the money state shown here always comes
 * from the server, which only believes the payment provider (signed event or status lookup).
 * Flow: offer → one-time link → second account joins → both agree on termsHash → sandbox bank
 * handoff → seller delivers → buyer confirms with password → release; or dispute / cancel.
 */
import * as api from '../api.js';
import { t, when, num } from '../i18n/index.js';
import { h, ico, toast } from '../ui.js';

const TERMINAL = ['RELEASED', 'REFUNDED', 'HOLD_CANCELLED', 'CANCELLED'];
const STEPS = ['offer', 'join', 'agree', 'hold', 'deliver', 'confirm', 'done'];
/** step index reached for a status */
const STEP_OF = { OFFERED: 1, AGREED: 3, HOLD_PENDING: 3, HELD: 4, DELIVERY_PENDING: 4, INSPECTION: 5, DISPUTED: 5, REVIEW: 3, RELEASE_PENDING: 6, REFUND_PENDING: 6, RECONCILING: 6, RELEASED: 7, REFUNDED: 7, HOLD_CANCELLED: 7, CANCELLED: 7 };
const som = (/** @type {number} */ minor) => `${num(Math.round(minor / 100))} so‘m`;
const sandbox = () => h('span', { class: 'demo-tag', title: t('pay.sandbox.d') }, 'SANDBOX');
const back = (/** @type {string} */ href) => h('a', { class: 'icon-btn', href, 'aria-label': t('common.back') }, ico('back'));
const need = () => h('section', { class: 'view' },
  h('div', { class: 'view-head' }, h('h1', null, t('pay.title')), sandbox()),
  h('div', { class: 'glass card pay-welcome stack' },
    h('span', { class: 'pay-symbol' }, ico('shield')), h('h2', null, t('pay.intro.title')), h('p', { class: 'muted' }, t('pay.intro')),
    h('div', { class: 'grid-2 pay-benefits' }, ...['agree', 'hold', 'confirm', 'deliver'].map((step) => h('div', { class: 'tip' }, ico('check'), t(`pay.step.${step}`)))),
    h('p', { class: 'banner' }, ico('info'), t('pay.sandbox.d')), h('p', null, t('pay.signin')),
    h('div', { class: 'row' }, h('a', { class: 'btn btn-primary', href: '#/auth/signin' }, t('profile.signin')), h('a', { class: 'btn', href: '#/auth/signup' }, t('profile.signup')))));
const errText = (/** @type {any} */ x) => (x?.status === 403 && x?.code === 'pay_sandbox_only' ? t('pay.closed') : t(`pay.err.${x?.code}`) !== `pay.err.${x?.code}` ? t(`pay.err.${x?.code}`) : (x?.message || x?.code || 'error'));

/** #/pay, #/pay/new, #/pay/join/<token>, #/pay/<id> @param {string} arg @param {string} [arg2] */
export async function renderPay(arg = '', arg2 = '') {
  if (!api.signedIn()) return need();
  if (arg === 'new') return renderNew();
  if (arg === 'join') return renderJoin(arg2);
  if (/^P-[0-9a-f]{12}$/.test(arg)) return renderDeal(arg);
  return renderList();
}

async function renderList() {
  const list = h('ul', { class: 'list', 'aria-busy': 'true' }, h('li', { class: 'skel' }));
  api.pay.list().then((deals) => {
    list.removeAttribute('aria-busy');
    list.replaceChildren(...(deals.length ? deals.map((/** @type {any} */ d) => h('li', null, h('a', { class: 'item', href: `#/pay/${d.id}` },
      ico('shield'), h('div', { class: 'item-main' }, h('strong', null, d.terms.title), h('span', null, `${som(d.terms.amountMinor)} · ${t(`pay.role.${d.myRole}`)}`)),
      h('span', { class: `chip lv lv-${chipLevel(d.status)}` }, t(`pay.st.${d.status}`))))) : [h('li', { class: 'empty' }, ico('shield'), h('p', null, t('pay.empty')))]));
  }).catch((x) => list.replaceChildren(h('li', { class: 'banner warn' }, ico('alert'), errText(x))));
  return h('section', { class: 'view', 'aria-labelledby': 'pay-h' },
    h('div', { class: 'view-head' }, h('h1', { id: 'pay-h' }, t('pay.title')), sandbox()),
    h('p', { class: 'banner' }, ico('info'), t('pay.sandbox.d')),
    h('div', { class: 'glass card stack' }, h('p', { class: 'muted' }, t('pay.intro')), h('a', { class: 'btn btn-primary', href: '#/pay/new', 'data-pay': 'new' }, ico('plus'), t('pay.new'))),
    h('h2', null, t('pay.mine')), list);
}

/** @param {string} s */
function chipLevel(s) { return ['RELEASED'].includes(s) ? 'low' : ['DISPUTED', 'REVIEW', 'RECONCILING'].includes(s) ? 'high' : TERMINAL.includes(s) ? 'unknown' : 'caution'; }

function renderNew() {
  const err = h('p', { class: 'field-error', role: 'alert' });
  const f = (/** @type {string} */ id, /** @type {string} */ label, /** @type {Record<string,string>} */ attrs) => {
    const el = /** @type {HTMLInputElement} */ (h('input', { class: 'input', id, ...attrs }));
    return { el, row: h('div', { class: 'field' }, h('label', { for: id }, label), el) };
  };
  const title = f('pd-title', t('pay.f.title'), { maxlength: '80', placeholder: t('pay.f.title.ph') });
  const amount = f('pd-amount', t('pay.f.amount'), { inputmode: 'numeric', placeholder: '300 000' });
  const crit = f('pd-crit', t('pay.f.criteria'), { maxlength: '300', placeholder: t('pay.f.criteria.ph') });
  const days = f('pd-days', t('pay.f.days'), { type: 'number', min: '1', max: '30', value: '3' });
  const insp = f('pd-insp', t('pay.f.inspect'), { type: 'number', min: '1', max: '14', value: '2' });
  const cat = /** @type {HTMLSelectElement} */ (h('select', { class: 'input', id: 'pd-cat' }, ...['goods', 'digital', 'service'].map((c) => h('option', { value: c }, t(`pay.cat.${c}`)))));
  const form = h('form', { class: 'glass card stack', novalidate: true },
    h('p', { class: 'muted' }, t('pay.new.d')), title.row, h('div', { class: 'field' }, h('label', { for: 'pd-cat' }, t('pay.f.category')), cat), amount.row, crit.row,
    h('div', { class: 'grid-2' }, days.row, insp.row), err, h('button', { class: 'btn btn-primary btn-block', type: 'submit' }, t('pay.create')));
  form.addEventListener('submit', async (e) => {
    e.preventDefault(); err.textContent = '';
    const somValue = Number(amount.el.value.replace(/[^\d]/g, ''));
    if (title.el.value.trim().length < 3 || !somValue) { err.textContent = t('common.required'); return; }
    try {
      const r = await api.pay.create({ title: title.el.value.trim(), category: cat.value, criteria: crit.el.value.trim(), amountMinor: somValue * 100, deliveryDays: Number(days.el.value), inspectionDays: Number(insp.el.value) });
      sessionStorage.setItem(`pay.invite.${r.deal.id}`, JSON.stringify(r.invite));
      location.hash = `#/pay/${r.deal.id}`;
    } catch (x) { err.textContent = errText(x); }
  });
  return h('section', { class: 'view', 'aria-labelledby': 'pn-h' }, h('div', { class: 'view-head' }, back('#/pay'), h('h1', { id: 'pn-h' }, t('pay.new')), sandbox()), form);
}

/** @param {string} token */
async function renderJoin(token) {
  const box = h('div', { class: 'glass card stack' }, h('p', { class: 'muted' }, t('state.loading')));
  try {
    const d = await api.pay.join(token);
    location.replace(`#/pay/${d.id}`);
  } catch (x) { box.replaceChildren(h('p', { class: 'banner err' }, ico('alert'), errText(x)), h('a', { class: 'btn', href: '#/pay' }, t('pay.title'))); }
  return h('section', { class: 'view' }, h('div', { class: 'view-head' }, back('#/pay'), h('h1', null, t('pay.join')), sandbox()), box);
}

/** @param {string} id */
async function renderDeal(id) {
  const root = h('section', { class: 'view', 'aria-labelledby': 'pd-h' });
  const draw = async () => {
    let d;
    try { d = await api.pay.get(id); } catch (x) { root.replaceChildren(h('p', { class: 'banner err' }, ico('alert'), errText(x))); return; }
    root.replaceChildren(...dealView(d, draw));
  };
  await draw();
  return root;
}

/** @param {any} d @param {() => Promise<void>} redraw */
function dealView(d, redraw) {
  const msg = h('p', { class: 'field-error', role: 'alert' });
  const run = async (/** @type {() => Promise<any>} */ fn, /** @type {string} */ ok) => {
    msg.textContent = '';
    try { await fn(); if (ok) toast(t(ok)); await redraw(); } catch (x) { msg.textContent = errText(x); }
  };
  const step = STEP_OF[/** @type {keyof typeof STEP_OF} */ (d.status)] ?? 0;
  const head = h('div', { class: 'view-head' }, back('#/pay'), h('h1', { id: 'pd-h' }, d.terms.title), sandbox());
  const steps = h('ol', { class: 'steps', 'aria-label': t('pay.progress') }, ...STEPS.map((s, i) => h('li', { class: i < step ? 'ok' : i === step ? 'cur' : '', 'aria-current': i === step ? 'step' : null }, t(`pay.step.${s}`))));
  const status = h('div', { class: 'glass card stack', 'data-pay-status': d.status },
    h('p', null, h('span', { class: `chip lv lv-${chipLevel(d.status)}` }, t(`pay.st.${d.status}`)), ' ', h('strong', { class: 'num' }, som(d.terms.amountMinor)), ' · ', t(`pay.role.${d.myRole}`)),
    // P13: the money is not held yet — say it loudly, the seller must not hand anything over
    !d.held && !TERMINAL.includes(d.status) ? h('p', { class: 'banner warn', 'data-pay': 'not-held' }, ico('alert'), t('pay.notHeld')) : null,
    d.held ? h('p', { class: 'banner', 'data-pay': 'held' }, ico('lock'), t('pay.held')) : null,
    d.status === 'HOLD_PENDING' && sessionStorage.getItem(`pay.receipt.${d.id}`) ? h('p', { class: 'banner err', 'data-pay': 'receipt-refused', role: 'alert' }, ico('x'), t('pay.receiptNo')) : null,
    d.reviewReason && d.status === 'REVIEW' ? h('p', { class: 'banner err' }, ico('alert'), t('pay.review', { r: d.reviewReason })) : null,
    d.outcome ? h('p', { class: 'banner' }, ico('check'), t(`pay.outcome.${d.outcome}`)) : null);
  const terms = h('details', { class: 'glass card' }, h('summary', null, t('pay.terms')),
    h('dl', { class: 'kv' },
      h('dt', null, t('pay.f.category')), h('dd', null, t(`pay.cat.${d.terms.category}`)),
      h('dt', null, t('pay.f.criteria')), h('dd', null, d.terms.criteria || '—'),
      h('dt', null, t('pay.f.days')), h('dd', null, String(d.terms.deliveryDays)),
      h('dt', null, t('pay.f.inspect')), h('dd', null, String(d.terms.inspectionDays)),
      h('dt', null, t('pay.version')), h('dd', null, `v${d.terms.termsVersion} · ${d.termsHash.slice(0, 12)}…`),
      d.deliveryDeadline ? [h('dt', null, t('pay.deadline')), h('dd', null, when(d.deliveryDeadline))] : null,
      d.deliveryNote ? [h('dt', null, t('pay.deliveryNote')), h('dd', null, d.deliveryNote)] : null));

  const actions = h('div', { class: 'glass card stack' }, h('h2', null, t('pay.next')));
  const seller = d.myRole === 'seller', buyer = d.myRole === 'buyer';
  const add = (/** @type {Node|null} */ n) => { if (n) actions.append(n); };

  if (d.status === 'OFFERED' && seller && !d.buyerJoined) {
    const stored = sessionStorage.getItem(`pay.invite.${d.id}`);
    const box = h('div', { class: 'stack' });
    const show = (/** @type {any} */ inv) => {
      const url = `${location.origin}${inv.url}`;
      box.replaceChildren(h('p', null, t('pay.invite.d')), h('p', { class: 'original pii', 'data-pay': 'invite' }, url),
        h('p', { class: 'small muted' }, t('pay.invite.exp', { at: when(inv.expiresAt) })),
        h('button', { class: 'btn btn-sm', type: 'button', onclick: async () => { try { await navigator.clipboard.writeText(url); toast(t('result.copied')); } catch { /* blocked */ } } }, ico('copy'), t('result.copy')));
    };
    if (stored) show(JSON.parse(stored));
    else box.append(h('button', { class: 'btn', type: 'button', onclick: () => run(async () => { const inv = await api.pay.invite(d.id); sessionStorage.setItem(`pay.invite.${d.id}`, JSON.stringify(inv)); }, '') }, t('pay.invite.new')));
    add(box);
  }
  if (d.status === 'OFFERED' && d.buyerJoined) {
    const mine = d.consents[d.myRole];
    add(h('p', null, t('pay.agree.d', { v: d.terms.termsVersion })));
    add(h('p', { class: 'small' }, `${t('pay.role.seller')}: ${d.consents.seller ? '✓' : '…'} · ${t('pay.role.buyer')}: ${d.consents.buyer ? '✓' : '…'}`));
    if (!mine) add(h('button', { class: 'btn btn-primary', type: 'button', 'data-pay': 'accept', onclick: () => run(() => api.pay.act(d.id, 'accept', { termsHash: d.termsHash, expectedVersion: d.version }), 'pay.ok.accept') }, ico('check'), t('pay.accept')));
    else add(h('p', { class: 'muted' }, t('pay.waitOther')));
  }
  if (d.status === 'AGREED' && buyer) add(h('button', { class: 'btn btn-primary', type: 'button', 'data-pay': 'intent', onclick: () => run(async () => {
    const r = await api.pay.act(d.id, 'payment-intent');
    if (r.handoff) sessionStorage.setItem(`pay.handoff.${d.id}`, r.handoff);
  }, '') }, ico('lock'), t('pay.intent')));
  if (d.status === 'AGREED' && seller) add(h('p', { class: 'muted' }, t('pay.waitBuyerPay')));
  if (d.status === 'HOLD_PENDING' && buyer) {
    const handoff = sessionStorage.getItem(`pay.handoff.${d.id}`);
    add(h('p', null, t('pay.handoff.d')));
    if (handoff) add(h('button', { class: 'btn btn-primary', type: 'button', 'data-pay': 'bank', onclick: () => run(() => api.pay.bank(handoff), 'pay.ok.bank') }, ico('card'), t('pay.bank')));
    // P06: a receipt or "I paid" never changes the money state — only the provider does
    add(h('button', { class: 'btn btn-ghost', type: 'button', 'data-pay': 'fake-receipt', onclick: async () => { sessionStorage.setItem(`pay.receipt.${d.id}`, '1'); await redraw(); } }, t('pay.iPaid')));
  }
  if (d.status === 'DELIVERY_PENDING' && seller) {
    const note = /** @type {HTMLInputElement} */ (h('input', { class: 'input', id: 'pd-note', maxlength: '300', placeholder: t('pay.deliver.ph') }));
    add(h('div', { class: 'field' }, h('label', { for: 'pd-note' }, t('pay.deliver.label')), note));
    add(h('button', { class: 'btn btn-primary', type: 'button', 'data-pay': 'deliver', onclick: () => run(() => api.pay.act(d.id, 'delivery', { note: note.value.trim() }), 'pay.ok.deliver') }, ico('check'), t('pay.deliver')));
    add(h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => run(() => api.pay.act(d.id, 'cancel'), 'pay.ok.cancel') }, t('pay.cantDeliver')));
  }
  if (['DELIVERY_PENDING', 'INSPECTION'].includes(d.status) && buyer) {
    const pw = /** @type {HTMLInputElement} */ (h('input', { class: 'input', id: 'pd-pw', type: 'password', autocomplete: 'current-password' }));
    add(h('p', null, t(d.status === 'INSPECTION' ? 'pay.confirm.d' : 'pay.waitDelivery')));
    add(h('div', { class: 'field' }, h('label', { for: 'pd-pw' }, t('pay.confirm.pw')), pw));
    add(h('button', { class: 'btn btn-primary', type: 'button', 'data-pay': 'confirm', onclick: () => run(() => api.pay.act(d.id, 'confirm-receipt', { password: pw.value, expectedVersion: d.version }), 'pay.ok.confirm') }, ico('check'), t('pay.confirm')));
  }
  const canDispute = (buyer && ['DELIVERY_PENDING', 'INSPECTION'].includes(d.status)) || (seller && d.status === 'INSPECTION');
  if (canDispute) {
    const reason = /** @type {HTMLTextAreaElement} */ (h('textarea', { class: 'input', id: 'pd-dispute', rows: '3', maxlength: '500', placeholder: t('pay.dispute.ph') }));
    add(h('details', null, h('summary', null, t('pay.dispute')), h('div', { class: 'field' }, h('label', { for: 'pd-dispute' }, t('pay.dispute.label')), reason),
      h('button', { class: 'btn btn-danger', type: 'button', 'data-pay': 'dispute', onclick: () => run(() => api.pay.act(d.id, 'disputes', { reason: reason.value.trim() }), 'pay.ok.dispute') }, t('pay.dispute.send'))));
  }
  if (d.status === 'DISPUTED' && d.dispute) {
    add(h('p', null, t(`pay.dispute.st.${d.dispute.status}`, { p: d.dispute.proposal ? t(`pay.decision.${d.dispute.proposal}`) : '' })));
    if (d.dispute.status === 'proposed') {
      const txt = /** @type {HTMLTextAreaElement} */ (h('textarea', { class: 'input', id: 'pd-appeal', rows: '2', maxlength: '300', placeholder: t('pay.appeal.ph') }));
      add(h('details', null, h('summary', null, t('pay.appeal')), h('div', { class: 'field' }, h('label', { for: 'pd-appeal' }, t('pay.appeal.label')), txt),
        h('button', { class: 'btn', type: 'button', 'data-pay': 'appeal', onclick: () => run(() => api.pay.act(d.id, `disputes/${d.dispute.id}/appeal`, { text: txt.value.trim() }), 'pay.ok.appeal') }, t('pay.appeal.send'))));
    }
  }
  if (['OFFERED', 'AGREED'].includes(d.status)) add(h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => run(() => api.pay.act(d.id, 'cancel'), 'pay.ok.cancel') }, t('pay.cancel')));
  if (TERMINAL.includes(d.status) || ['RELEASE_PENDING', 'REFUND_PENDING', 'RECONCILING', 'REVIEW'].includes(d.status)) add(h('p', { class: 'muted' }, t(`pay.after.${TERMINAL.includes(d.status) ? 'final' : 'wait'}`)));
  add(msg);
  add(h('button', { class: 'btn btn-sm btn-ghost', type: 'button', 'data-pay': 'refresh', onclick: () => redraw() }, ico('history'), t('pay.refresh')));

  const events = h('details', { class: 'glass card' }, h('summary', null, t('pay.events')),
    h('ol', { class: 'timeline' }, ...d.events.map((/** @type {any} */ e) => h('li', null, h('strong', null, t(`pay.st.${e.to}`)), h('span', { class: 'small muted' }, ` · ${when(e.at)}`)))));
  return [head, steps, status, actions, terms, events];
}
