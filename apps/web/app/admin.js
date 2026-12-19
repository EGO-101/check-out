// @ts-check
/**
 * Admin panel. Separate page; every call is authorised on the server (role check + CSRF + audit).
 * Moderators see the report queue only. Administrators see everything.
 */
import * as api from './api.js';
import * as store from './store.js';
import { h, ico, toast, confirm } from './ui.js';
import { t, when, num, setLang } from './i18n/index.js';
import { prepareCard, analysePhone, analyseUsername } from '../../../packages/risk/identifiers.js';
import { analyseLink } from '../../../packages/risk/link.js';

const main = /** @type {HTMLElement} */ (document.getElementById('main'));
const p = store.prefs();
document.documentElement.dataset.palette = p.palette;
document.documentElement.dataset.theme = p.theme === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : p.theme;
setLang('uz');

const TABS = [
  ['stats', 'Statistika', 'admin'], ['reports', 'Shikoyatlar', 'moderator'], ['rules', 'Risk qoidalari', 'admin'], ['fixtures', 'Demo ma’lumotlar', 'admin'],
  ['alerts', 'Ogohlantirishlar', 'admin'], ['integrations', 'Integratsiyalar', 'admin'], ['ai', 'AI', 'admin'], ['paydisputes', 'Bitim nizolari', 'admin'], ['objections', 'E’tirozlar', 'moderator'], ['partners', 'Hamkorlar', 'admin'], ['users', 'Rollar', 'admin'], ['audit', 'Audit log', 'admin'], ['errors', 'Xatoliklar', 'admin'], ['monitoring', 'Monitoring', 'admin'],
];
let tab = location.hash.replace('#', '') || '';

/** @param {any} e */
const errBox = (e) => h('p', { class: 'banner err', role: 'alert' }, ico('alert'), `Xato: ${e?.message || e?.code || 'error'}`);
const table = (/** @type {string[]} */ head, /** @type {HTMLElement[]} */ rows) => h('div', { class: 'table-wrap glass' }, h('table', { class: 't' }, h('thead', null, h('tr', null, ...head.map((x) => h('th', { scope: 'col' }, x)))), h('tbody', null, ...rows)));

async function boot() {
  await api.init();
  const u = api.state.user;
  if (!u) { main.replaceChildren(h('div', { class: 'glass card stack' }, h('h1', null, 'Admin panel'), h('p', null, 'Kirish uchun avval ilovada hisobga kiring.'), h('a', { class: 'btn btn-primary', href: '/#/auth/signin' }, 'Kirish'))); return; }
  if (!api.isStaff()) { main.replaceChildren(h('div', { class: 'glass card stack' }, h('h1', null, 'Ruxsat yo‘q'), h('p', null, 'Bu bo‘lim faqat moderator va administratorlar uchun. Rol serverda tekshiriladi.'), h('a', { class: 'btn', href: '/' }, 'Ilovaga qaytish'))); return; }
  const role = u.role;
  const allowed = TABS.filter(([, , need]) => role === 'admin' || need === 'moderator');
  if (!allowed.some(([id]) => id === tab)) tab = allowed[0][0];
  const body = h('div', { class: 'stack' });
  const tabs = h('div', { class: 'admin-tabs', role: 'tablist', 'aria-label': 'Admin bo‘limlari' }, ...allowed.map(([id, label]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(id === tab), onclick: () => { tab = id; location.hash = id; boot(); } }, label)));
  main.replaceChildren(h('div', { class: 'view' }, h('div', { class: 'view-head' }, h('h1', null, 'Admin panel'), h('span', { class: 'chip lv lv-unknown' }, `${u.login} · ${t(`role.${role}`)}`)), tabs, body));
  body.replaceChildren(h('div', { class: 'skel' }));
  try { body.replaceChildren(await (/** @type {any} */ (VIEWS))[tab]()); } catch (e) { body.replaceChildren(errBox(e)); }
}

const VIEWS = {
  /** Owner objections ("reported by mistake"). Accepting reopens the approved reports (MVP-022 reopen). */
  async objections() {
    const box = h('div', { class: 'stack' });
    const draw = async () => {
      const list = (await api.call('GET', '/api/admin/objections')).objections;
      box.replaceChildren(list.length ? table(['Sana', 'Obyekt', 'E’tiroz', 'Tasdiqlangan shikoyatlar', 'Amal'], list.map((/** @type {any} */ o) => {
        const why = /** @type {HTMLInputElement} */ (h('input', { class: 'input', 'aria-label': 'Qaror sababi', placeholder: 'Qaror sababi' }));
        const act = async (/** @type {string} */ decision) => { try { const r = (await api.call('POST', `/api/admin/objections/${o.id}`, { decision, reason: why.value })).objection; toast(decision === 'accept' ? `Qabul qilindi, qayta ochildi: ${r.reopened}` : 'Rad etildi'); } catch (x) { toast(/** @type {any} */ (x).code); } draw(); };
        return h('tr', { 'data-objection-row': o.id }, h('td', null, when(o.createdAt)), h('td', null, `${o.targetKind}: ${o.targetDisplay}`), h('td', null, o.text), h('td', { class: 'num' }, String(o.approvedReports)),
          h('td', null, h('div', { class: 'stack' }, why, h('div', { class: 'row' }, h('button', { class: 'btn btn-sm', type: 'button', 'data-act': 'accept', onclick: () => act('accept') }, 'Qabul (qayta ko‘rish)'), h('button', { class: 'btn btn-sm btn-danger', type: 'button', 'data-act': 'dismiss', onclick: () => act('dismiss') }, 'Rad etish')))));
      })) : h('p', { class: 'muted' }, 'Ochiq e’tirozlar yo‘q.'));
    };
    await draw();
    return box;
  },
  async partners() {
    const list = (await api.call('GET', '/api/admin/partners')).requests;
    return list.length ? table(['Sana', 'Tashkilot', 'Turi', 'Aloqa', 'Xabar', 'On-premise'], list.map((/** @type {any} */ r) => h('tr', null, h('td', null, when(r.createdAt)), h('td', null, r.org), h('td', null, r.kind), h('td', { class: 'pii' }, `${r.name} · ${r.contact}`), h('td', { class: 'small' }, r.message), h('td', null, r.onPremise ? 'ha' : '—'))))
      : h('p', { class: 'muted' }, 'Hamkorlik arizalari yo‘q.');
  },
  /** MVP-037: CHECK-OUT Pay dispute queue. Two different administrators: one proposes, another approves or rejects. */
  async paydisputes() {
    const box = h('div', { class: 'stack' });
    const draw = async () => {
      let list;
      try { list = (await api.call('GET', '/api/admin/pay/v1/disputes')).disputes; } catch (e) { box.replaceChildren(errBox(e)); return; }
      const ERR = { dispute_conflict: 'Nizo holati o‘zgargan — ro‘yxat yangilandi.', needs_second_operator: 'Bu qarorni boshqa administrator tasdiqlashi yoki rad etishi kerak.', reason_required: 'Sabab yozing.', pay_sandbox_only: 'Bu muhitda Pay yopiq.' };
      const act = async (/** @type {string} */ url, /** @type {any} */ body, /** @type {string} */ ok) => {
        try { await api.call('POST', url, body); toast(ok); } catch (x) { toast(/** @type {any} */ (ERR)[/** @type {any} */ (x).code] || /** @type {any} */ (x).code); }
        draw();
      };
      const som = (/** @type {number} */ m) => `${num(Math.round(m / 100))} so‘m`;
      box.replaceChildren(
        h('p', { class: 'banner' }, ico('info'), 'Sandbox. Pul harakati faqat ikkinchi administrator tasdig‘idan keyin, hamkor (simulyator) orqali. Qaytarish faqat asl manbaga.'),
        list.length ? table(['Bitim', 'Summa', 'Sabab va dalil', 'Holat', 'Amal'], list.map((/** @type {any} */ d) => {
          const code = /** @type {HTMLSelectElement} */ (h('select', { class: 'input', 'aria-label': 'Sabab kodi' }, ...['not_delivered', 'not_as_described', 'buyer_no_response', 'seller_proved_delivery', 'other'].map((c) => h('option', { value: c }, c))));
          const why = /** @type {HTMLInputElement} */ (h('input', { class: 'input', 'aria-label': 'Rad etish sababi', placeholder: 'Rad etish sababi' }));
          return h('tr', { 'data-dispute': d.id },
            h('td', null, h('strong', null, d.title), h('p', { class: 'small muted' }, `${d.dealId} · ${d.dealStatus}`)),
            h('td', { class: 'num' }, som(d.amountMinor)),
            h('td', null, h('p', null, d.reason), d.evidence ? h('p', { class: 'small muted' }, d.evidence) : '', d.deliveryNote ? h('p', { class: 'small' }, `Topshirish: ${d.deliveryNote}`) : ''),
            h('td', null, d.status === 'proposed' ? `Taklif: ${d.proposal === 'release' ? 'sotuvchiga chiqarish' : 'xaridorga qaytarish'} (${d.reasonCode})` : 'Ochiq'),
            h('td', null, d.status === 'open'
              ? h('div', { class: 'stack' }, code, h('div', { class: 'row' },
                h('button', { class: 'btn btn-sm', type: 'button', 'data-act': 'propose-refund', onclick: () => act(`/api/admin/pay/v1/disputes/${d.id}/propose`, { decision: 'refund', reasonCode: code.value, expectedVersion: d.version }, 'Taklif yuborildi') }, 'Qaytarishni taklif qilish'),
                h('button', { class: 'btn btn-sm', type: 'button', 'data-act': 'propose-release', onclick: () => act(`/api/admin/pay/v1/disputes/${d.id}/propose`, { decision: 'release', reasonCode: code.value, expectedVersion: d.version }, 'Taklif yuborildi') }, 'Chiqarishni taklif qilish')))
              : h('div', { class: 'stack' }, h('button', { class: 'btn btn-sm btn-primary', type: 'button', 'data-act': 'approve', onclick: () => act(`/api/admin/pay/v1/disputes/${d.id}/approve`, { expectedVersion: d.version }, 'Tasdiqlandi') }, 'Tasdiqlash (2-operator)'),
                why, h('button', { class: 'btn btn-sm btn-danger', type: 'button', 'data-act': 'reject', onclick: () => act(`/api/admin/pay/v1/disputes/${d.id}/reject`, { reason: why.value, expectedVersion: d.version }, 'Taklif rad etildi') }, 'Rad etish'))));
        })) : h('p', { class: 'muted' }, 'Ochiq bitim nizolari yo‘q.'));
    };
    await draw();
    return box;
  },
  /** AI Gateway: status, kill switch, limits, rollback and 7-day metrics (MVP-023 API). No prompts or replies exist to show. */
  async ai() {
    const [{ config, status }, { metrics }, { prompts }] = await Promise.all([api.call('GET', '/api/admin/ai/config'), api.call('GET', '/api/admin/ai/metrics'), api.call('GET', '/api/admin/ai/prompts')]);
    const box = h('div', { class: 'stack' });
    const msg = h('p', { class: 'field-error', role: 'alert' });
    const fields = /** @type {const} */ ([['timeoutMs', 'Timeout (ms)', 1000, 30000], ['userDailyLimit', 'Hisob uchun kunlik limit', 0, 100000], ['anonDailyLimit', 'Anonim kunlik limit', 0, 100000], ['globalDailyLimit', 'Umumiy kunlik limit', 0, 100000]]);
    const inputs = Object.fromEntries(fields.map(([k, , min, max]) => [k, /** @type {HTMLInputElement} */ (h('input', { class: 'input', id: `ai-${k}`, type: 'number', min: String(min), max: String(max), step: '1', value: String(config[k]) }))]));
    const enabled = /** @type {HTMLInputElement} */ (h('input', { class: 'switch', type: 'checkbox', role: 'switch', id: 'ai-enabled', 'aria-label': 'AI yoqilgan', checked: !!config.enabled }));
    const save = async (/** @type {any} */ patch, /** @type {string} */ ok) => {
      msg.textContent = '';
      try { await api.call('PUT', '/api/admin/ai/config', patch); toast(ok); box.replaceChildren(await VIEWS.ai()); } catch (x) { msg.textContent = `Xato: ${/** @type {any} */ (x).code}`; }
    };
    const total = metrics.reduce((a, m) => a + m.count, 0);
    // MVP-012: prompt catalog — reviewer approves the exact text hash, then a version can be activated; rollback restores the previous one.
    const act = async (/** @type {string} */ url, /** @type {any} */ b, /** @type {string} */ ok) => { msg.textContent = ''; try { await api.call(url === 'config' ? 'PUT' : 'POST', url === 'config' ? '/api/admin/ai/config' : url, b); toast(ok); box.replaceChildren(await VIEWS.ai()); } catch (x) { msg.textContent = `Xato: ${/** @type {any} */ (x).code}`; } };
    const promptCard = h('section', { class: 'glass card stack', id: 'ai-prompts' }, h('h2', null, 'Prompt versiyalari'),
      table(['Versiya', 'Xesh', 'Holat', 'Izoh', ''], prompts.map((/** @type {any} */ p) => h('tr', null,
        h('td', null, p.version), h('td', null, h('code', null, p.hash)),
        h('td', null, h('span', { class: `chip lv lv-${p.active ? 'low' : p.approved ? 'caution' : 'unknown'}` }, p.active ? 'Faol' : p.approved ? 'Tasdiqlangan' : 'Tasdiq kutilmoqda')),
        h('td', { class: 'small' }, p.notes),
        h('td', null, p.active ? '' : p.approved
          ? h('div', { class: 'row' }, h('button', { class: 'btn btn-primary', type: 'button', onclick: () => act('config', { promptVersion: p.version }, `${p.version} faollashtirildi`) }, 'Faollashtirish'),
            p.review ? h('button', { class: 'btn', type: 'button', onclick: () => act(`/api/admin/ai/prompts/${p.version}/revoke`, {}, 'Tasdiq bekor qilindi') }, 'Tasdiqni bekor qilish') : '')
          : h('button', { class: 'btn', type: 'button', onclick: async () => { if (!(await confirm(`${p.version} matni (xesh ${p.hash}) ko‘rib chiqildi va adversarial to‘plamdan o‘tdimi?`, 'Tasdiqlash'))) return; act(`/api/admin/ai/prompts/${p.version}/approve`, { note: 'admin panel' }, 'Tasdiqlandi'); } }, 'Reviewer sifatida tasdiqlash'))))),
      h('p', { class: 'small muted' }, 'Prompt matni bu yerda ko‘rsatilmaydi; tasdiq aynan shu xeshga bog‘lanadi. Oldingi versiyaga qaytish — «Oldingi konfiguratsiyaga qaytarish».'));
    box.append(
      h('div', { class: 'grid-2' },
        h('section', { class: 'glass card stack' }, h('h2', null, 'Holat'),
          h('p', null, h('span', { class: `chip lv lv-${status.available ? 'low' : 'unknown'}` }, status.available ? 'Ishlayapti' : `Ishlamayapti: ${status.reason}`)),
          h('p', { class: 'small' }, `Rejim: ${status.mode}${status.mode === 'demo' ? ' (DEMO)' : ''} · provider: ${status.provider || '—'} · model: ${status.model || '—'} · prompt: ${status.promptVersion}`),
          h('label', { class: 'setting' }, h('div', null, h('strong', null, 'AI yoqilgan (kill switch)'), h('span', { class: 'small muted' }, 'O‘chirilsa, hech qanday so‘rov providerga ketmaydi; lokal natija ishlayveradi.')), enabled)),
        h('section', { class: 'glass card stack' }, h('h2', null, 'Limitlar'),
          ...fields.map(([k, label]) => h('div', { class: 'field' }, h('label', { for: `ai-${k}` }, label), inputs[k])), msg,
          h('div', { class: 'row' },
            h('button', { class: 'btn btn-primary', type: 'button', onclick: () => save(Object.fromEntries(fields.map(([k]) => [k, Number(inputs[k].value)])), 'Saqlandi') }, 'Saqlash'),
            h('button', { class: 'btn', type: 'button', onclick: async () => { if (!(await confirm('Oldingi konfiguratsiyaga qaytarilsinmi?', 'Qaytarish'))) return; try { await api.call('POST', '/api/admin/ai/config/rollback', {}); toast('Qaytarildi'); box.replaceChildren(await VIEWS.ai()); } catch (x) { msg.textContent = `Xato: ${/** @type {any} */ (x).code}`; } } }, 'Oldingi versiyaga qaytarish')))),
      promptCard,
      h('section', { class: 'glass card stack' }, h('h2', null, 'Oxirgi 7 kun'),
        total ? table(['Holat', 'Soni', 'O‘rtacha ms', 'Rad etilgan kuzatuv', 'Token (kirish/chiqish)'], metrics.map((/** @type {any} */ m) => h('tr', null, h('td', null, m.status), h('td', { class: 'num' }, num(m.count)), h('td', { class: 'num' }, num(m.avgMs)), h('td', { class: 'num' }, num(m.rejectedObservations)), h('td', { class: 'num' }, `${num(m.tokensIn)} / ${num(m.tokensOut)}`))))
          : h('p', { class: 'muted' }, 'Hali AI so‘rovlari yo‘q.'),
        h('p', { class: 'small muted' }, 'Faqat texnik metadata. So‘rov matni va AI javobi saqlanmaydi.')));
    enabled.addEventListener('change', () => save({ enabled: enabled.checked }, enabled.checked ? 'AI yoqildi' : 'AI o‘chirildi'));
    return box;
  },
  async stats() {
    const s = (await api.call('GET', '/api/admin/stats')).stats;
    const tile = (/** @type {string} */ l, /** @type {number} */ v, lv = 'unknown') => h('div', { class: `glass tile lv lv-${lv}` }, h('span', { class: 'num' }, num(v)), h('span', null, l));
    return h('div', { class: 'stack' },
      h('div', { class: 'stat-grid' }, tile('Foydalanuvchilar', s.users), tile('Tekshiruvlar (jami)', s.scans), tile('Tekshiruvlar (7 kun)', s.scans7d), tile('Yuqori xavf', s.byLevel.high, 'high'), tile('Ehtiyot', s.byLevel.caution, 'caution'), tile('Noma’lum', s.byLevel.unknown), tile('Shikoyat: moderatsiyada', s.reports.pending, 'caution'), tile('Shikoyat: qabul', s.reports.approved, 'low'), tile('Xarid sessiyalari', s.sessions), tile('Xatolar (24 soat)', s.errors24h, s.errors24h ? 'high' : 'low'), tile('Demo yozuvlar', s.fixtures)),
      h('div', { class: 'grid-2' },
        h('section', { class: 'glass card stack' }, h('h2', null, 'Eng ko‘p ishlagan qoidalar'), ...s.topRules.map((/** @type {any} */ r) => h('div', { class: 'hbar' }, h('span', null, t(`sig.${r.id}.t`, {})), h('i', null, h('b')), h('span', { class: 'num' }, String(r.n)))), s.topRules.length ? '' : h('p', { class: 'muted' }, 'Hali ma’lumot yo‘q.')),
        h('section', { class: 'glass card stack' }, h('h2', null, 'Rollar'), ...Object.entries(s.usersByRole).map(([k, v]) => h('p', null, `${t(`role.${k}`)}: ${v}`)))),
      h('p', { class: 'small muted' }, 'Statistika faqat tizimdagi haqiqiy yozuvlardan. Hech qanday “oldi olingan zarar” raqami hisoblanmaydi.'));
  },
  async reports() {
    const box = h('div', { class: 'stack' });
    const draw = async (/** @type {string} */ status) => {
      const list = (await api.call('GET', `/api/admin/reports?status=${status}`)).reports;
      // MVP-022: every decision carries the version the moderator saw; a parallel decision returns 409.
      const ERR = { report_conflict: 'Boshqa moderator allaqachon o‘zgartirdi — ro‘yxat yangilandi.', appeal_needs_other_moderator: 'Apellyatsiyani birinchi qaror bergan emas, boshqa moderator ko‘rishi kerak.', report_closed: 'Shikoyat yopilgan.', report_expired: 'Shikoyat muddati o‘tgan.', reason_required: 'Sabab yozing.' };
      const act = async (/** @type {any} */ r, /** @type {string} */ decision, /** @type {string} */ reason, /** @type {string} */ ok) => {
        try { await api.call('POST', `/api/admin/reports/${r.id}`, { decision, reason, expectedVersion: r.version }); toast(ok); } catch (x) { toast(/** @type {any} */ (ERR)[/** @type {any} */ (x).code] || /** @type {any} */ (x).code); }
        draw(status);
      };
      const FLAG = { burst: 'Bir kunda ko‘p shikoyat', evidence_reused: 'Dalil boshqa shikoyatda ham bor' };
      const open = (/** @type {string} */ s) => ['pending', 'review', 'appealed'].includes(s);
      box.replaceChildren(
        h('div', { class: 'seg' }, ...['pending', 'approved', 'rejected', 'expired'].map((s) => h('button', { type: 'button', 'aria-pressed': String(s === status), onclick: () => draw(s) }, t(`report.status.${s}`)))),
        list.length ? table(['Sana', 'Hodisa', 'Obyekt', 'Izoh', 'Amal'], list.map((/** @type {any} */ r) => h('tr', null,
          h('td', null, when(r.createdAt), h('p', { class: 'small muted' }, t(`report.status.${r.status}`))), h('td', null, t(`inc.${r.incident}`)), h('td', null, `${r.targetKind}: ${r.targetDisplay || '—'}`, r.sameTarget ? h('p', { class: 'small muted' }, `Shu obyektga yana: ${r.sameTarget}`) : ''),
          h('td', null, h('p', null, r.description), r.evidence ? h('p', { class: 'small muted' }, r.evidence) : '', r.appealText ? h('p', { class: 'small' }, `Apellyatsiya: ${r.appealText}`) : '', h('p', { class: 'small muted' }, r.fromAccount ? 'Hisobdan' : 'Anonim'),
            ...(r.flags || []).map((/** @type {string} */ f) => h('span', { class: 'chip lv lv-caution' }, /** @type {any} */ (FLAG)[f] || f))),
          h('td', null, open(r.status) ? h('div', { class: 'row' },
            h('button', { class: 'btn btn-sm', type: 'button', onclick: () => act(r, 'approved', '', 'Qabul qilindi') }, ico('check'), 'Qabul'),
            h('button', { class: 'btn btn-sm btn-danger', type: 'button', onclick: () => act(r, 'rejected', 'moderator', 'Rad etildi') }, ico('x'), 'Rad'))
            : r.status === 'approved' ? h('button', { class: 'btn btn-sm', type: 'button', onclick: () => { const why = window.prompt('E’tiroz sababi (majburiy):') || ''; if (why.trim()) act(r, 'reopen', why.trim(), 'Qayta ochildi'); } }, 'Qayta ochish')
            : t(`report.status.${r.status}`))))) : h('p', { class: 'muted' }, 'Ro‘yxat bo‘sh.'),
        h('p', { class: 'small muted' }, 'Qabul qilingan shikoyat foydalanuvchilarga faqat “tasdiqlanmagan hamjamiyat shikoyati” va soni sifatida ko‘rinadi. Matn va muallif ko‘rsatilmaydi.'));
    };
    await draw('pending');
    return box;
  },
  async rules() {
    const rules = (await api.call('GET', '/api/admin/rules')).rules;
    return h('div', { class: 'stack' }, h('p', { class: 'small muted' }, 'O‘zgarish darhol barcha yangi tekshiruvlarga ta’sir qiladi va audit logga yoziladi.'),
      table(['Guruh', 'Qoida', 'Daraja', 'Holat'], rules.map((/** @type {any} */ r) => {
        const sev = /** @type {HTMLSelectElement} */ (h('select', { class: 'input', 'aria-label': `${r.id} darajasi` }, ...['info', 'low', 'medium', 'high'].map((s) => h('option', { value: s, selected: s === r.sev }, s))));
        const on = /** @type {HTMLInputElement} */ (h('input', { class: 'switch', type: 'checkbox', role: 'switch', checked: r.enabled, 'aria-label': `${r.id} yoqilgan` }));
        const save = async () => { await api.call('PUT', `/api/admin/rules/${r.id}`, { enabled: on.checked, sev: sev.value }); toast(`${r.id} saqlandi`); };
        sev.addEventListener('change', save); on.addEventListener('change', save);
        return h('tr', null, h('td', null, r.group), h('td', null, h('strong', null, t(`sig.${r.id}.t`, {})), h('p', { class: 'small muted' }, `${r.id} · standart: ${r.defaultSev}`)), h('td', null, sev), h('td', null, on));
      })));
  },
  async fixtures() {
    const box = h('div', { class: 'stack' });
    const draw = (/** @type {any[]} */ list) => {
      const kind = /** @type {HTMLSelectElement} */ (h('select', { class: 'input', id: 'fx-kind' }, ...['domain', 'phone', 'username', 'card'].map((k) => h('option', { value: k }, k))));
      const val = /** @type {HTMLInputElement} */ (h('input', { class: 'input', id: 'fx-val', autocomplete: 'off' }));
      const form = h('form', { class: 'glass card inline-form' }, h('div', { class: 'field' }, h('label', { for: 'fx-kind' }, 'Turi'), kind), h('div', { class: 'field' }, h('label', { for: 'fx-val' }, 'Qiymat (karta raqami brauzerda xeshlanadi)'), val), h('button', { class: 'btn btn-primary', type: 'submit' }, ico('plus'), 'Qo‘shish'));
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        let key = '', display = '';
        const v = val.value.trim();
        if (kind.value === 'card') { const c = await prepareCard(v); if (!c.ok) return toast('Karta raqami noto‘g‘ri'); key = c.card.hash; display = `${c.card.first4} •••• •••• ${c.card.last4}`; }
        if (kind.value === 'domain') { const l = analyseLink(v); key = l.domain || ''; display = key; }
        if (kind.value === 'phone') { const ph = analysePhone(v); key = ph.e164 || ''; display = ph.display || ''; }
        if (kind.value === 'username') { const us = analyseUsername(v); key = us.name; display = '@' + us.name; }
        if (!key) return toast('Qiymat noto‘g‘ri');
        try { draw((await api.call('POST', '/api/admin/fixtures', { kind: kind.value, key, display, label: 'demo_custom' })).fixtures); toast('Qo‘shildi'); } catch (x) { toast(/** @type {any} */ (x).message); }
      });
      box.replaceChildren(h('p', { class: 'banner' }, h('span', { class: 'demo-tag' }, 'DEMO'), 'Bu yozuvlar sun’iy. Ular natijada har doim “Demo baza” deb belgilanadi.'), form,
        table(['Turi', 'Ko‘rinishi', 'Belgi', 'Qo‘shilgan', ''], list.map((f) => h('tr', null, h('td', null, f.kind), h('td', null, f.display), h('td', null, t(f.label)), h('td', null, when(f.createdAt)),
          h('td', null, h('button', { class: 'btn btn-sm btn-danger', type: 'button', onclick: async () => { if (await confirm(`${f.display} o‘chirilsinmi?`, 'O‘chirish')) draw((await api.call('DELETE', `/api/admin/fixtures/${f.id}`)).fixtures); } }, ico('trash')))))));
    };
    draw((await api.call('GET', '/api/admin/fixtures')).fixtures);
    return box;
  },
  async alerts() {
    const box = h('div', { class: 'stack' });
    const draw = (/** @type {any[]} */ list) => {
      const level = /** @type {HTMLSelectElement} */ (h('select', { class: 'input', id: 'al-l' }, ...['info', 'caution', 'high'].map((l) => h('option', { value: l }, l))));
      const title = /** @type {HTMLInputElement} */ (h('input', { class: 'input', id: 'al-t', maxlength: '100' }));
      const body = /** @type {HTMLTextAreaElement} */ (h('textarea', { class: 'input', id: 'al-b', rows: '3', maxlength: '600' }));
      const form = h('form', { class: 'glass card stack' }, h('h2', null, 'Yangi ogohlantirish'), h('div', { class: 'field' }, h('label', { for: 'al-l' }, 'Daraja'), level), h('div', { class: 'field' }, h('label', { for: 'al-t' }, 'Sarlavha'), title), h('div', { class: 'field' }, h('label', { for: 'al-b' }, 'Matn'), body), h('button', { class: 'btn btn-primary', type: 'submit' }, 'E’lon qilish'));
      form.addEventListener('submit', async (e) => { e.preventDefault(); try { draw((await api.call('POST', '/api/admin/alerts', { level: level.value, title: title.value, body: body.value })).alerts); toast('E’lon qilindi'); } catch (x) { toast(/** @type {any} */ (x).message); } });
      box.replaceChildren(form, table(['Daraja', 'Sarlavha', 'Sana', ''], list.map((a) => h('tr', null, h('td', null, a.level), h('td', null, t(a.title)), h('td', null, when(a.at)), h('td', null, h('button', { class: 'btn btn-sm', type: 'button', onclick: async () => draw((await api.call('DELETE', `/api/admin/alerts/${a.id}`)).alerts) }, 'Arxivlash'))))));
    };
    draw((await api.call('GET', '/api/alerts')).alerts);
    return box;
  },
  async integrations() {
    const list = (await api.call('GET', '/api/admin/integrations')).integrations;
    const NOTE = {
      integration_demo: 'Sun’iy demo yozuvlar. Hakaton va sinov uchun.',
      integration_community: 'Moderatsiyadan o‘tgan shikoyatlar soni (tasdiqlanmagan deb ko‘rsatiladi).',
      integration_web_risk: 'Tijorat litsenziyali URL reputatsiyasi. WEB_RISK_API_KEY serverda bo‘lishi shart; kalit hech qachon brauzerga berilmaydi.',
      integration_official: 'Bank / CERT-CBU / IIV registri. Faqat rasmiy kelishuv va tasdiqlangan API bilan. Hozir yoqib bo‘lmaydi.',
      integration_ai: 'Ixtiyoriy AI izohlari. AI_API_KEY serverda va ZDR shartnomasi kerak.',
    };
    return h('div', { class: 'stack' }, table(['Adapter', 'Turi', 'Sozlangan', 'Holat', 'Izoh'], list.map((/** @type {any} */ a) => {
      const on = /** @type {HTMLInputElement} */ (h('input', { class: 'switch', type: 'checkbox', role: 'switch', checked: a.enabled, disabled: a.kind === 'official' || !a.configured, 'aria-label': `${a.id} yoqilgan` }));
      on.addEventListener('change', async () => { try { await api.call('PUT', `/api/admin/integrations/${a.id}`, { enabled: on.checked }); toast('Saqlandi'); } catch (x) { on.checked = !on.checked; toast(/** @type {any} */ (x).message); } });
      return h('tr', null, h('td', null, h('strong', null, a.id)), h('td', null, a.kind), h('td', null, a.configured ? 'ha' : `yo‘q (${a.env})`), h('td', null, on), h('td', { class: 'small' }, /** @type {any} */ (NOTE)[a.note] || ''));
    })));
  },
  async users() {
    const list = (await api.call('GET', '/api/admin/users')).users;
    return table(['Login', 'Ism', 'Rol', 'Ro‘yxatdan'], list.map((/** @type {any} */ u) => {
      const sel = /** @type {HTMLSelectElement} */ (h('select', { class: 'input', 'aria-label': `${u.login} roli` }, ...['user', 'moderator', 'admin'].map((r) => h('option', { value: r, selected: r === u.role }, t(`role.${r}`)))));
      sel.addEventListener('change', async () => { try { await api.call('PUT', `/api/admin/users/${u.login}/role`, { role: sel.value }); toast('Rol o‘zgardi'); } catch (x) { sel.value = u.role; toast(/** @type {any} */ (x).message); } });
      return h('tr', null, h('td', null, u.login), h('td', null, u.name || '—'), h('td', null, sel), h('td', null, when(u.createdAt)));
    }));
  },
  async audit() {
    const list = (await api.call('GET', '/api/admin/audit')).audit;
    return list.length ? table(['Vaqt', 'Kim', 'Amal', 'Obyekt', 'Tafsilot'], list.map((/** @type {any} */ a) => h('tr', null, h('td', null, when(a.at)), h('td', null, a.actor), h('td', null, a.action), h('td', null, a.target), h('td', { class: 'small' }, a.detail)))) : h('p', { class: 'muted' }, 'Audit log bo‘sh.');
  },
  async monitoring() {
    const o = (await api.call('GET', '/api/admin/observability')).observability;
    const lvOf = (/** @type {string} */ l) => (l === 'critical' ? 'high' : 'caution');
    const tile = (/** @type {string} */ l, /** @type {string|number} */ v, lv = 'unknown') => h('div', { class: `glass tile lv lv-${lv}` }, h('span', { class: 'num' }, String(v)), h('span', null, l));
    const pct = (/** @type {number} */ a, /** @type {number} */ b) => (b ? `${a} / ${b} (${Math.round((a / b) * 100)}%)` : `${a} / —`);
    return h('div', { class: 'stack', id: 'monitoring' },
      h('section', { class: 'glass card stack', 'aria-live': 'polite' }, h('h2', null, 'Faol ogohlantirishlar'),
        o.alerts.active.length
          ? h('ul', { class: 'stack', id: 'alerts-active' }, ...o.alerts.active.map((/** @type {any} */ a) => h('li', { class: `chip lv lv-${lvOf(a.level)}` }, `${a.level === 'critical' ? 'Kritik' : 'Ogohlantirish'}: ${a.id} — ${a.value} (chegara ${a.threshold})`)))
          : h('p', { class: 'muted', id: 'alerts-active' }, 'Faol ogohlantirish yo‘q.')),
      h('div', { class: 'stat-grid' },
        tile(`So‘rovlar (${o.windowMin} daq.)`, o.http.requests), tile('Daqiqasiga', o.http.perMinute),
        tile('5xx', o.http.status['5xx'], o.http.status['5xx'] ? 'high' : 'low'), tile('4xx', o.http.status['4xx']),
        tile('p95, ms', o.http.p95, o.http.p95 > o.thresholds.p95Ms ? 'caution' : 'unknown'), tile('p99, ms', o.http.p99)),
      h('div', { class: 'grid-2' },
        h('section', { class: 'glass card stack' }, h('h2', null, 'AI byudjeti (24 soat)'),
          h('p', null, `So‘rovlar: ${pct(o.ai.requests, o.ai.globalDailyLimit)}`),
          h('p', null, `Tokenlar: ${pct(o.ai.tokens, o.ai.dailyTokenBudget)}`),
          h('p', { class: 'small muted' }, `So‘nggi ${o.windowMin} daq.: ${Object.entries(o.ai.window).map(([k, v]) => `${k} ${v}`).join(', ') || 'AI chaqiruvi yo‘q'}`)),
        h('section', { class: 'glass card stack' }, h('h2', null, 'Marshrutlar'),
          o.http.routes.length ? table(['Marshrut', 'So‘rov', '5xx', 'p95'], o.http.routes.map((/** @type {any} */ r) => h('tr', null, h('td', null, r.route), h('td', null, String(r.n)), h('td', null, String(r.s5)), h('td', null, String(r.p95))))) : h('p', { class: 'muted' }, 'Hali trafik yo‘q.'))),
      h('section', { class: 'glass card stack' }, h('h2', null, 'Ogohlantirishlar tarixi'),
        o.alerts.recent.length ? table(['Qoida', 'Daraja', 'Qiymat', 'Chegara', 'Ochildi', 'Yopildi'], o.alerts.recent.map((/** @type {any} */ a) => h('tr', null, h('td', null, a.rule), h('td', null, a.level), h('td', null, String(a.value)), h('td', null, String(a.threshold)), h('td', null, when(a.openedAt)), h('td', null, a.resolvedAt ? when(a.resolvedAt) : 'faol')))) : h('p', { class: 'muted' }, 'Hali ogohlantirish bo‘lmagan.')),
      h('p', { class: 'small muted' }, `Metrikalar xotirada (60 daq.), faqat marshrut shabloni va raqamlar: IP, foydalanuvchi va so‘rov tanasi yozilmaydi. Tashqi webhook: ${o.webhook ? 'ulangan' : 'yo‘q'}. Ishlash vaqti: ${Math.round(o.uptimeS / 60)} daq.`));
  },
  async errors() {
    const list = (await api.call('GET', '/api/admin/errors')).errors;
    return list.length ? table(['Vaqt', 'Marshrut', 'Kod', 'Status', 'Correlation ID'], list.map((/** @type {any} */ e) => h('tr', null, h('td', null, when(e.at)), h('td', null, e.route), h('td', null, e.code), h('td', null, String(e.status)), h('td', { class: 'small' }, e.correlationId)))) : h('p', { class: 'banner' }, ico('check'), 'Server xatolari qayd etilmagan.');
  },
};

addEventListener('hashchange', () => { const nt = location.hash.replace('#', ''); if (nt && nt !== tab) { tab = nt; boot(); } });
boot();
