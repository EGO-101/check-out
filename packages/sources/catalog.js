// @ts-check
/**
 * Local, offline source catalogue (synthetic fixtures only). Nothing here is a
 * live reputation check. Profile existence never says anything about ownership.
 */

export const CATALOG = Object.freeze({
  source: 'CHECK-OUT lokal namuna katalogi',
  snapshotAt: '2026-12-16T09:00:00Z',
  demo: true,
  entries: Object.freeze([
    { type: 'telegram', key: 'checkout_demo_sample', title: 'CHECK-OUT demo kanali', channelId: '-1007001', subscribers: 1240 },
    { type: 'telegram', key: 'checkout_demo_second', title: 'CHECK-OUT ikkinchi demo', channelId: '-1007002', subscribers: 310 },
    { type: 'web', key: 'shop.example', title: 'Shop Example (sun’iy do‘kon)' },
  ]),
});

/** @typedef {'unchecked'|'sample_match'|'sample_mismatch'|'unknown'|'timeout'|'error'} SourceStatus */

/**
 * Pure lookup against the local catalogue.
 * @param {import('./parse.js').Candidate} c
 * @returns {{status:SourceStatus, ownership:'not_checked', entry?:object, compared?:string, note:string, observedAt?:string, sample:boolean}}
 */
export function lookupLocal(c) {
  const base = { ownership: /** @type {'not_checked'} */ ('not_checked'), sample: true };
  if (c.kind === 'rejected') return { ...base, status: 'error', note: rejectNote(c.reason) };
  if (c.kind === 'telegram_invite') return { ...base, status: 'unchecked', note: 'Shaxsiy taklif havolasi hech qayerga uzatilmaydi. Ochiq kanal nomini so‘rang.' };
  if (c.kind === 'telegram_unknown') return { ...base, status: 'unknown', note: 'Havola yo‘li kanal nomiga o‘xshamaydi.' };
  if (c.kind === 'handle') return { ...base, status: 'unknown', compared: c.display, note: '@nomning o‘zi sotuvchi yoki kanal egasi haqida dalil emas.' };
  if (c.kind === 'telegram_public') {
    const e = CATALOG.entries.find((x) => x.type === 'telegram' && x.key === c.name);
    if (e) return { ...base, status: 'sample_match', entry: e, compared: `t.me/${c.name}`, observedAt: CATALOG.snapshotAt, note: 'Kanal lokal namunada bor. Sotuvchining egaligi tekshirilmagan.' };
    return { ...base, status: 'unknown', compared: `t.me/${c.name}`, note: 'Lokal namunada yo‘q. Jonli tekshiruv bajarilmadi.' };
  }
  // web
  const host = c.host || '';
  const exact = CATALOG.entries.find((x) => x.type === 'web' && x.key === host);
  if (exact) return { ...base, status: 'sample_match', entry: exact, compared: host, observedAt: CATALOG.snapshotAt, note: 'Domen lokal namunaga to‘liq teng. Bu sayt egasi yoki sotuvchi tasdig‘i emas.' };
  const similar = CATALOG.entries.find((x) => x.type === 'web' && host !== x.key && (host.includes(x.key) || x.key.includes(host)));
  if (similar) return { ...base, status: 'sample_mismatch', compared: host, observedAt: CATALOG.snapshotAt, note: `“${host}” namunadagi “${similar.key}” bilan bir xil emas. O‘xshash nom alohida domen.` };
  return { ...base, status: 'unknown', compared: host, note: 'Lokal namunada yo‘q. Jonli reputatsiya tekshirilmadi.' };
}

function rejectNote(reason) {
  if (reason === 'credentials') return 'Havolada login/parol bor. Uni ishlatmang; oddiy domenni so‘rang.';
  if (reason === 'scheme') return 'Faqat http/https manzillar tekshiriladi.';
  return 'Manzilni o‘qib bo‘lmadi.';
}

/**
 * Async source adapter with a hard timeout. `simulate` exists only for demo/tests
 * (T07): it makes the local adapter fail or hang. Never performs network I/O.
 * @param {import('./parse.js').Candidate} c
 * @param {{timeoutMs?:number, simulate?:'timeout'|'error'|null, signal?:AbortSignal}} [opt]
 */
export function lookup(c, opt = {}) {
  const timeoutMs = opt.timeoutMs ?? 5000;
  return new Promise((resolve) => {
    let done = false;
    const finish = (/** @type {any} */ v) => { if (!done) { done = true; clearTimeout(t); resolve(v); } };
    const t = setTimeout(() => finish({ status: 'timeout', ownership: 'not_checked', sample: true, note: 'Manba javob bermadi.' }), timeoutMs);
    opt.signal?.addEventListener('abort', () => finish({ status: 'unchecked', ownership: 'not_checked', sample: true, note: 'Bekor qilindi.' }));
    if (opt.simulate === 'timeout') return; // let the timer fire
    if (opt.simulate === 'error') { setTimeout(() => finish({ status: 'error', ownership: 'not_checked', sample: true, note: 'Manbaga ulanishda xato.' }), 30); return; }
    setTimeout(() => finish(lookupLocal(c)), 60);
  });
}
