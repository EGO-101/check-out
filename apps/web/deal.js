// @ts-check
// @ts-ignore — served absolute path (exists in dist/, see tools/build.mjs); the module itself is type-checked from packages/
import { h, icon, tashkent, money } from '/packages/ui/dom.js';
// @ts-ignore — served absolute path (exists in dist/, see tools/build.mjs); the module itself is type-checked from packages/
import { DEAL_STATE, REASON, ROLE } from '/packages/ui/strings.js';

/** Minimal API client: CSRF, idempotency keys, one request per action, stale replies dropped. */
const api = {
  csrf: '',
  seq: 0,
  async call(method, path, body) {
    const headers = { Accept: 'application/json' };
    if (method !== 'GET') {
      headers['Content-Type'] = 'application/json';
      headers['X-CSRF-Token'] = this.csrf;
      headers['Idempotency-Key'] = crypto.randomUUID().replace(/-/g, '');
    }
    let res;
    try {
      res = await fetch(path, { method, headers, body: method === 'GET' ? undefined : JSON.stringify(body || {}), credentials: 'same-origin' });
    } catch {
      throw Object.assign(new Error('Xizmatga ulanib bo‘lmadi. Lokal server ishlamayapti — bitim holati o‘zgarmadi.'), { code: 'offline', retryable: true });
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data.message || `Xato ${res.status}`), { code: data.code || String(res.status), status: res.status, retryable: !!data.retryable, correlationId: data.correlationId });
    return data;
  },
  async ensureSession() {
    const cur = await this.call('GET', '/api/demo/session');
    if (cur.session) { this.csrf = cur.csrfToken; return cur.session; }
    const s = await this.call('POST', '/api/demo/session');
    this.csrf = s.csrfToken; return s.session;
  },
};

const TURN = {
  offered: 'Navbat: ikki tomon shartlarni alohida tasdiqlaydi',
  hold_pending: 'Navbat: simulyator band tasdig‘i',
  held: 'Navbat: tizim (tekshiruvga o‘tish)',
  verifying: 'Navbat: sotuvchi egalikni (creator) xaridorga Telegram ilovasida o‘tkazadi',
  ownership_seen: 'Navbat: nizo oynasi tugashini kutish, so‘ng qayta o‘qish',
  refund_candidate: 'Navbat: nizo oynasi tugagach qayta tekshiruv',
  release_pending: 'Navbat: simulyator chiqim tasdig‘i',
  refund_pending: 'Navbat: simulyator qaytarish tasdig‘i',
  reconciling: 'Navbat: oldingi operatsiya kaliti bo‘yicha solishtirish',
  review: 'Navbat: demo operatori (sabab bilan)',
  disputed: 'Navbat: demo operatori (nizo)',
  released: 'Yakun: sinov chiqimi', refunded: 'Yakun: sinov qaytarishi', cancelled: 'Yakun: bekor qilingan',
};

/** @param {HTMLElement} main */
export async function renderDeal(main) {
  const page = h('div', { class: 'page' });
  main.replaceChildren(page);
  const live = h('div', { class: 'sr-only', 'aria-live': 'polite', role: 'status' });
  let busy = false;
  let viewSeq = 0;
  /** @type {any} */ let session = null;
  /** @type {any} */ let deal = null;
  let error = '';

  async function act(fn, okMsg) {
    if (busy) return; // double click → one action
    busy = true; draw();
    try { await fn(); error = ''; if (okMsg) say(okMsg); } catch (e) { error = /** @type {any} */ (e).message; say(error); }
    busy = false;
    await refresh();
  }
  function say(m) { live.textContent = ''; setTimeout(() => { live.textContent = m; }, 30); }

  async function refresh() {
    const my = ++viewSeq;
    try {
      const s = await api.ensureSession();
      let d = null;
      const current = s.deals.find((/** @type {any} */ x) => !['cancelled'].includes(x.state)) || s.deals[0];
      if (current) d = await api.call('GET', `/api/deals/${current.id}`);
      if (my !== viewSeq) return; // stale reply dropped
      session = s; deal = d;
    } catch (e) {
      if (my !== viewSeq) return;
      error = /** @type {any} */ (e).message;
    }
    draw();
  }

  function draw() {
    const focusedId = document.activeElement?.id;
    const parts = [
      h('a', { href: '#/', class: 'btn btn-ghost self-start' }, icon('back'), 'Tekshiruvga qaytish'),
      h('h1', { tabindex: '-1', id: 'deal-h' }, 'Sinov bitimi'),
      h('p', { class: 'sim-banner' }, 'Simulyatsiya. Haqiqiy pul, karta, bank va Telegram ishlatilmaydi. Har bir tugma faqat sun’iy adapter kuzatuvini o‘zgartiradi — bitim holatini server o‘zi hal qiladi.'),
      live,
    ];
    if (error) parts.push(h('p', { class: 'msg', role: 'alert' }, error, ' ', h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => { error = ''; void refresh(); } }, 'Qayta urinish')));
    if (!session) { parts.push(h('p', null, error ? '' : 'Demo sessiyasi ochilmoqda…')); page.replaceChildren(...parts); return; }
    parts.push(roleBar());
    parts.push(deal ? dealView() : offerForm());
    page.replaceChildren(...parts);
    if (focusedId) /** @type {HTMLElement|null} */ (document.getElementById(focusedId))?.focus();
  }

  function roleBar() {
    const seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Demo roli' }, ...['seller', 'buyer', 'operator'].map((r) =>
      h('button', { id: `role-${r}`, type: 'button', 'aria-pressed': String(session.activeRole === r), disabled: busy, onclick: () => act(() => api.call('POST', '/api/demo/role', { role: r }), `Demo roli: ${ROLE[r]}`) }, ROLE[r])));
    return h('div', { class: 'bar' },
      h('span', null, 'Siz hozir: ', h('strong', null, ROLE[session.activeRole]), ' (demo roli)'), seg,
      h('span', { class: 'num' }, icon('clock'), ' Simulyator soati: ', h('time', null, tashkent(session.simNow))),
      h('span', { class: 'hint wrap' }, `Sotuvchi ID ${session.parties.seller} · Xaridor ID ${session.parties.buyer} (sun’iy)`),
      h('button', { id: 'reset', class: 'btn btn-secondary w-auto', type: 'button', disabled: busy, onclick: () => act(() => api.call('POST', '/api/demo/reset'), 'Demo qayta boshlandi') }, 'Qayta boshlash'),
    );
  }

  function offerForm() {
    const amount = /** @type {HTMLInputElement} */ (h('input', { id: 'amount', type: 'text', inputmode: 'numeric', value: '450 000' }));
    const payer = /** @type {HTMLSelectElement} */ (h('select', { id: 'payer' }, h('option', { value: 'buyer' }, 'Xaridor'), h('option', { value: 'seller' }, 'Sotuvchi')));
    const isSeller = session.activeRole === 'seller';
    return h('section', { class: 'card', 'aria-labelledby': 'offer-h' },
      h('h2', { id: 'offer-h' }, 'Taklif yaratish'),
      h('p', null, 'Kanal: CHECK-OUT demo kanali (sun’iy, ID ', h('span', { class: 'wrap' }, session.channel.id), '). Xaridor va sotuvchi ID larini server sessiyadan oladi.'),
      h('label', { for: 'amount' }, 'Narx (so‘m, butun son)'), amount,
      h('p', { class: 'hint' }, 'Demo komissiyasi: 0 so‘m. Valyuta: faqat UZS.'),
      h('label', { for: 'payer' }, 'Komissiyani kim to‘laydi'), payer,
      !isSeller ? h('p', { class: 'msg' }, 'Taklifni faqat sotuvchi yaratadi. Yuqoridan “Sotuvchi” rolini tanlang.') : null,
      h('button', { id: 'create', class: 'btn btn-primary', type: 'button', disabled: busy || !isSeller, onclick: () => act(() => api.call('POST', '/api/deals', { channelKey: 'checkout_demo_sample', amount: amount.value, feePayer: payer.value }), 'Taklif yaratildi') }, 'Taklif yuborish'),
      guide(null),
    );
  }

  function left(iso) {
    const ms = Date.parse(iso) - Date.parse(deal.simNow);
    if (ms <= 0) return 'tugagan';
    const m = Math.floor(ms / 60000), s = Math.floor((ms % 60000) / 1000);
    return `${m} daq ${s} s qoldi`;
  }

  function dealView() {
    const d = deal;
    const st = DEAL_STATE[/** @type {'offered'} */ (d.state)] || { label: d.state, tone: 'neutral' };
    const lastReason = d.timeline.length ? d.timeline[d.timeline.length - 1].reasonCode : d.reasonCode;
    const can = (a) => d.allowedActions.includes(a) && !busy;
    const isFinal = ['released', 'refunded', 'cancelled'].includes(d.state);
    const statusCard = h('section', { class: 'card', 'aria-labelledby': 'st-h' },
      h('h2', { id: 'st-h' }, 'Holat'),
      h('div', { class: `state tone-${st.tone}`, role: 'status' }, icon(st.tone === 'stop' ? 'stop' : st.tone === 'done' ? 'check' : st.tone === 'caution' ? 'clock' : 'info'),
        h('div', null, h('strong', null, st.label), h('p', null, REASON[/** @type {'offer_created'} */ (lastReason)] || lastReason || ''), h('p', { class: 'turn' }, TURN[/** @type {'offered'} */ (d.state)] || ''))),
      d.disputes.some((/** @type {any} */ x) => !x.resolvedAt) ? h('p', { class: 'msg' }, 'Ochiq nizo bor: chiqim ham, qaytarish ham avtomatik bajarilmaydi.') : null,
      h('h3', null, 'Hamkor simulyatoriga yetib borgan amallar'),
      h('div', { class: 'counts' },
        h('div', { class: 'count' }, h('b', null, String(d.partnerEffects.hold)), 'band'),
        h('div', { class: 'count' }, h('b', null, String(d.partnerEffects.release)), 'chiqim'),
        h('div', { class: 'count' }, h('b', null, String(d.partnerEffects.refund)), 'qaytarish')),
      actions(can, isFinal),
    );
    const terms = h('section', { class: 'card', 'aria-labelledby': 'terms-h' },
      h('h2', { id: 'terms-h' }, 'Shartlar (ikkala tomon bir xil ko‘radi)'),
      h('dl', { class: 'facts' },
        h('dt', null, 'Kanal'), h('dd', { class: 'wrap' }, `${d.channel.displayName} · ID ${d.channel.id}`),
        h('dt', null, 'Sotuvchi ID'), h('dd', { class: 'wrap' }, d.parties.sellerId),
        h('dt', null, 'Xaridor ID'), h('dd', { class: 'wrap' }, d.parties.buyerId),
        h('dt', null, 'Narx'), h('dd', { class: 'money' }, `${money(d.money.amountMinor)} (${d.money.currency})`),
        h('dt', null, 'Komissiya'), h('dd', { class: 'money' }, `${money(d.money.feeMinor)} · to‘laydi: ${d.money.feePayer === 'buyer' ? 'xaridor' : 'sotuvchi'}`),
        h('dt', null, 'Xaridor to‘laydi'), h('dd', { class: 'money' }, money(d.money.buyerPays)),
        h('dt', null, 'Sotuvchiga sof'), h('dd', { class: 'money' }, money(d.money.sellerNet)),
        h('dt', null, 'Qaytarish sharti'), h('dd', null, `Transfer muddatigacha egalik o‘tmasa va nizo yo‘q bo‘lsa: xaridorga ${money(d.money.refundToBuyer)}`),
        h('dt', null, 'Transfer muddati'), h('dd', null, `${tashkent(d.deadlines.transferBy)} · ${left(d.deadlines.transferBy)}`),
        h('dt', null, 'Nizo oynasi'), h('dd', null, `${tashkent(d.deadlines.disputeUntil)} gacha · ${left(d.deadlines.disputeUntil)}`),
        h('dt', null, 'Band (minimal)'), h('dd', null, `${tashkent(d.deadlines.holdUntil)} gacha${d.hold ? ` · amalda ${tashkent(d.hold.expiresAt)} (${d.hold.status})` : ''}`),
        h('dt', null, 'Egalik (oxirgi o‘qish)'), h('dd', null, d.lastObservation ? `${d.lastObservation.creator === 'buyer' ? 'Creator: xaridor' : d.lastObservation.creator === 'seller' ? 'Creator: sotuvchi' : d.lastObservation.creator === 'other' ? 'Creator: boshqa shaxs' : 'Noma’lum'}${d.lastObservation.buyerStatus === 'administrator' ? ' · xaridor faqat administrator' : ''}${d.lastObservation.error ? ` · xato: ${d.lastObservation.error}` : ''} · ${tashkent(d.lastObservation.at)}` : '—'),
        h('dt', null, 'Shartlar hashi'), h('dd', { class: 'wrap' }, h('code', null, d.termsHash.slice(0, 16) + '…')),
        h('dt', null, 'Rozilik'), h('dd', null, d.consents.length ? d.consents.map((/** @type {any} */ c) => `${ROLE[c.role]} ${tashkent(c.at)}`).join(' · ') : 'hali yo‘q'),
      ),
    );
    const tl = h('section', { class: 'card', 'aria-labelledby': 'tl-h' },
      h('h2', { id: 'tl-h' }, 'Jurnal (server auditi)'),
      h('ol', { class: 'timeline' }, ...d.timeline.map((/** @type {any} */ t) => h('li', null,
        h('span', { class: 'meta' }, `${tashkent(t.at)} · ${ROLE[t.actorRole] || t.actorRole} · ${t.fromState || '—'} → ${t.toState || '—'}`),
        REASON[t.reasonCode] || t.reasonCode))),
      d.checks.length ? h('div', null, h('h3', null, 'Alohida tekshiruv yozuvlari'), h('ul', null, ...d.checks.map((/** @type {any} */ c) => h('li', { class: 'wrap' }, `${c.kind}: ${c.detail}`)))) : null,
      d.disputes.length ? h('div', null, h('h3', null, 'Nizolar'), h('ul', null, ...d.disputes.map((/** @type {any} */ x) => h('li', { class: 'wrap' }, `${x.id} · ${x.reasonCode} · ${x.phase} · ochdi: ${ROLE[x.openedBy]} · ${x.resolvedAt ? `qaror: ${x.resolution} (“${x.resolutionReason}”)` : 'ochiq'}`)))) : null,
    );
    return h('div', { class: 'stack' }, h('div', { class: 'grid2' }, h('div', { class: 'stack' }, statusCard, guide(d)), h('div', { class: 'stack' }, terms, tl)));
  }

  function actions(can, isFinal) {
    const d = deal;
    const out = h('div', { class: 'stack' });
    if (can('accept')) out.append(h('button', { id: 'accept', class: 'btn btn-primary', type: 'button', onclick: () => act(() => api.call('POST', `/api/deals/${d.id}/accept`, { termsHash: d.termsHash, expectedVersion: d.version }), 'Rozilik saqlandi') }, `${ROLE[session.activeRole]} sifatida shartlarga rozilik berish`));
    if (can('recheck')) out.append(h('button', { id: 'recheck', class: 'btn btn-secondary', type: 'button', onclick: () => act(() => api.call('POST', `/api/deals/${d.id}/recheck`), 'Qayta tekshirildi') }, 'Egalikni qayta tekshirish'));
    if (can('revise')) {
      const inp = /** @type {HTMLInputElement} */ (h('input', { id: 'rev-amount', type: 'text', inputmode: 'numeric', value: '500 000' }));
      out.append(h('details', null, h('summary', null, 'Narxni o‘zgartirish (yangi taklif)'), h('label', { for: 'rev-amount' }, 'Yangi narx'), inp,
        h('button', { id: 'revise', class: 'btn btn-secondary', type: 'button', onclick: () => act(() => api.call('POST', `/api/deals/${d.id}/revise`, { amount: inp.value }), 'Yangi taklif yaratildi; eski rozilik o‘tmaydi') }, 'Yangi taklif yuborish')));
    }
    if (can('cancel')) out.append(h('button', { id: 'cancel', class: 'btn btn-ghost', type: 'button', onclick: () => act(() => api.call('POST', `/api/deals/${d.id}/cancel`), 'Bekor qilindi') }, 'Bandgacha bekor qilish'));
    if (can('dispute')) {
      const sel = /** @type {HTMLSelectElement} */ (h('select', { id: 'disp-reason' }, h('option', { value: 'not_transferred' }, 'Egalik o‘tkazilmadi'), h('option', { value: 'wrong_channel' }, 'Boshqa kanal'), h('option', { value: 'terms_broken' }, 'Shartlar buzildi'), h('option', { value: 'other' }, 'Boshqa sabab')));
      out.append(h('details', null, h('summary', null, 'Nizo ochish'), h('label', { for: 'disp-reason' }, 'Sabab'), sel,
        h('button', { id: 'dispute', class: 'btn btn-secondary', type: 'button', onclick: () => act(() => api.call('POST', `/api/deals/${d.id}/disputes`, { reasonCode: sel.value }), 'Nizo saqlandi') }, 'E’tiroz bildirish')));
    }
    if (can('resolve')) {
      const open = d.disputes.find((/** @type {any} */ x) => !x.resolvedAt);
      const dec = /** @type {HTMLSelectElement} */ (h('select', { id: 'op-dec' }, h('option', { value: 'recheck' }, 'Qayta tekshiruvga qaytarish'), h('option', { value: 'cancel' }, 'Bekor qilish (band yo‘q bo‘lsa)'), h('option', { value: 'note' }, 'Faqat qayd')));
      const why = /** @type {HTMLTextAreaElement} */ (h('textarea', { id: 'op-reason', rows: '2', placeholder: 'Qaror sababi (majburiy)' }));
      out.append(h('fieldset', null, h('legend', null, 'Demo operatori qarori'), h('label', { for: 'op-dec' }, 'Qaror'), dec, h('label', { for: 'op-reason' }, 'Sabab'), why,
        h('button', { id: 'resolve', class: 'btn btn-primary', type: 'button', onclick: () => act(() => api.call('POST', open ? `/api/disputes/${open.id}/resolve` : `/api/operator/deals/${d.id}/review`, { decision: dec.value, reason: why.value }), 'Operator qarori saqlandi') }, 'Qarorni saqlash')));
    }
    if (isFinal && !out.childNodes.length) out.append(h('p', null, 'Bitim yakunlangan. Oddiy hodisalar yakunni o‘zgartirmaydi.'));
    if (!out.childNodes.length) out.append(h('p', { class: 'hint' }, `${ROLE[session.activeRole]} uchun hozir amal yo‘q. Boshqa rolni tanlang yoki simulyator qadamini bajaring.`));
    return out;
  }

  /** Guided demo: three endings. Buttons are labelled “Simulyator”. */
  function guide(d) {
    const sc = (key, label, id) => h('button', { id, class: 'btn btn-secondary', type: 'button', disabled: busy, onclick: () => act(() => api.call('POST', `/api/demo/scenarios/${key}`), `Simulyator: ${label}`) }, `Simulyator: ${label}`);
    const step = (n, text, ...btns) => h('li', null, h('span', { class: 'badge' }, String(n)), h('span', null, text), ...btns);
    return h('section', { class: 'card', 'aria-labelledby': 'guide-h' },
      h('h2', { id: 'guide-h' }, 'Namoyish yo‘llari'),
      h('details', { open: true }, h('summary', null, '1-yo‘l · chiqim (admin ≠ ega)'),
        h('ol', { class: 'steps' },
          step(1, 'Sotuvchi taklif yaratadi, sotuvchi va xaridor alohida rozi bo‘ladi (rolni almashtiring).'),
          step(2, 'Sotuvchi xaridorni faqat administrator qiladi:', sc('tg:buyer_admin', 'xaridor administrator', 'sc-admin')),
          step(3, 'Natija: kutish, chiqim 0. Keyin sotuvchi egalikni o‘tkazadi:', sc('tg:transfer_to_buyer', 'egalik xaridorga', 'sc-transfer')),
          step(4, 'Nizo oynasi hali ochiq — kutish. Soatni suring:', sc('clock:+10m', 'soat +10 daqiqa', 'sc-10m'), sc('clock:+5m', 'soat +5 daqiqa', 'sc-5m')),
          step(5, 'Yangi o‘qish va faol band → bitta sinov chiqimi → released.'))),
      h('details', null, h('summary', null, '2-yo‘l · qaytarish (transfer bo‘lmadi)'),
        h('ol', { class: 'steps' },
          step(1, '“Qayta boshlash”, taklif, ikki rozilik.'),
          step(2, 'Transfer muddatigacha kuzatuvlar (sotuvchi ega qoladi):', sc('clock:+5m', 'soat +5 daqiqa', 'sc2-5m'), sc('clock:+10m', 'soat +10 daqiqa', 'sc2-10m')),
          step(3, 'Uzluksiz tarix → qaytarishga nomzod → nizo oynasidan so‘ng bitta sinov qaytarishi → refunded.'))),
      h('details', null, h('summary', null, '3-yo‘l · nizo va uzilish'),
        h('ol', { class: 'steps' },
          step(1, 'Egalik o‘tgach, nizo oynasida xaridor yoki sotuvchi “Nizo ochish” ni bosadi → chiqim ham, qaytarish ham 0.'),
          step(2, 'Operator sabab bilan qaror beradi (oddiy tomon qaror bera olmaydi).'),
          step(3, 'Javob yo‘qolishi:', sc('pay:release_lost_response', 'keyingi chiqim javobi yo‘qoladi', 'sc-lost'), sc('sys:worker_restart', 'worker qayta ishga tushdi', 'sc-restart')))),
      h('details', null, h('summary', null, 'Boshqa nosozliklar (T19–T30)'),
        h('div', { class: 'row' },
          sc('tg:bot_removed', 'bot vakolati yo‘qoldi', 'sc-bot-off'), sc('tg:bot_restored', 'bot tiklandi', 'sc-bot-on'),
          sc('tg:third_party_creator', 'boshqa ID creator', 'sc-third'), sc('tg:timeout_next', 'Telegram timeout', 'sc-timeout'),
          sc('tg:rename_channel', 'kanal nomi o‘zgardi', 'sc-rename'), sc('tg:channel_id_changed', 'kanal ID o‘zgardi', 'sc-idchg'),
          sc('tg:seller_not_creator', 'sotuvchi creator emas', 'sc-notcreator'), sc('tg:personal_account', 'shaxsiy akkaunt', 'sc-personal'),
          sc('pay:hold_amount_mismatch', 'band summasi noto‘g‘ri', 'sc-hold-amt'), sc('pay:hold_short', 'band qisqa', 'sc-hold-short'),
          sc('pay:hold_bad_signature', 'imzo noto‘g‘ri', 'sc-hold-sig'),
          sc('pay:duplicate_last_event', 'oxirgi hodisa takrori', 'sc-dup'), sc('pay:same_result_new_event', 'yangi eventId, ayni natija', 'sc-dup2'),
          sc('pay:late_contrary_event', 'kechikkan zid hodisa', 'sc-late'), sc('clock:+1s', 'soat +1 soniya', 'sc-1s'), sc('clock:+1m', 'soat +1 daqiqa', 'sc-1m'))),
    );
  }

  draw();
  await refresh();
  /** @type {HTMLElement|null} */ (document.getElementById('deal-h'))?.focus();
}
