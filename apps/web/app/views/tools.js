// @ts-check
/**
 * Local protection tools (stage 3). Everything runs in this browser; files are never uploaded.
 *  #/receipt — fake receipt checker (OCR + comparison; never says "genuine", P06)
 *  #/apk     — APK permission inspector (ZIP + Android Binary XML) and QR decoder (BarcodeDetector, jsQR fallback)
 *  #/sos     — "I was scammed" offline wizard with a printable evidence report
 */
import { t, getLang } from '../i18n/index.js';
import { h, ico, toast, downloadJson } from '../ui.js';
import { validateFile, decodeImage, OcrRunner } from '../../../../packages/ocr/ocr.js';
import { parseReceipt, compareReceipt } from '../../../../packages/receipt/receipt.js';
import { analyseApk } from '../../../../packages/apk/apk.js';
import { analyseLink, OFFICIAL } from '../../../../packages/risk/link.js';
import { maskCards } from '../../../../packages/analysis/cards.js';
import { decodeQr } from '../qr.js';

/** @type {OcrRunner|null} */ let ocr = null;
const view = (/** @type {string} */ id, /** @type {string} */ title, /** @type {Node[]} */ ...body) =>
  h('section', { class: 'view', 'aria-labelledby': id }, h('div', { class: 'view-head' }, h('a', { class: 'icon-btn', href: '#/', 'aria-label': t('common.back') }, ico('back')), h('h1', { id }, title)), ...body);
const lvl = { contradiction: 'high', incomplete: 'caution', no_edit_signs: 'low' };

/** JPEG with an EXIF block? PNG/WebP → null (not applicable). @param {File} f */
async function hasExif(f) {
  const b = new Uint8Array(await f.slice(0, 65536).arrayBuffer());
  if (!(b[0] === 0xff && b[1] === 0xd8)) return null;
  for (let i = 2; i < b.length - 10; i++) if (b[i] === 0xff && b[i + 1] === 0xe1 && String.fromCharCode(...b.subarray(i + 4, i + 8)) === 'Exif') return true;
  return false;
}

// ---------------------------------------------------------------- receipt
export async function renderReceipt() {
  const out = h('div', { class: 'stack', 'aria-live': 'polite' });
  const file = /** @type {HTMLInputElement} */ (h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', class: 'sr-only', id: 'rc-file' }));
  const amount = /** @type {HTMLInputElement} */ (h('input', { class: 'input', id: 'rc-amount', inputmode: 'numeric', placeholder: '300 000' }));
  const last4 = /** @type {HTMLInputElement} */ (h('input', { class: 'input', id: 'rc-last4', inputmode: 'numeric', maxlength: '4', placeholder: '1116' }));
  const text = /** @type {HTMLTextAreaElement} */ (h('textarea', { class: 'input', id: 'rc-text', rows: '6', placeholder: t('rcpt.text.ph') }));
  let exif = /** @type {boolean|null} */ (null);
  const check = () => {
    const p = parseReceipt(text.value);
    const today = new Date().toISOString().slice(0, 10);
    const r = compareReceipt(p, { amountSom: Number(amount.value.replace(/\D/g, '')) || undefined, last4: last4.value.trim() || undefined, today }, { exif });
    out.replaceChildren(
      h('p', { class: `banner lv lv-${lvl[r.verdict]}`, 'data-receipt': r.verdict }, ico(r.verdict === 'contradiction' ? 'x' : 'alert'), h('strong', null, t(`rcpt.v.${r.verdict}`))),
      h('dl', { class: 'kv glass card' },
        h('dt', null, t('rcpt.k.amount')), h('dd', null, p.amountMinor !== null ? `${Math.round(p.amountMinor / 100).toLocaleString('ru-RU')} so‘m` : '—'),
        h('dt', null, t('rcpt.k.date')), h('dd', null, [p.date, p.time].filter(Boolean).join(' ') || '—'),
        h('dt', null, t('rcpt.k.txn')), h('dd', { class: 'pii' }, p.txnId || '—'),
        h('dt', null, t('rcpt.k.card')), h('dd', { class: 'pii' }, p.last4 ? `•••• ${p.last4}` : '—'),
        h('dt', null, t('rcpt.k.provider')), h('dd', null, p.provider || '—')),
      h('ul', { class: 'signals' }, ...r.findings.map((f) => h('li', { class: `signal sev-${f.sev === 'contradiction' ? 'high' : f.sev === 'warning' ? 'medium' : 'info'}` }, h('span', { class: 'dot', 'aria-hidden': 'true' }), h('strong', null, t(`rcpt.f.${f.id}`, /** @type {any} */ (f.params || {})))))));
  };
  file.addEventListener('change', async () => {
    const f = file.files?.[0]; if (!f) return;
    const v = await validateFile(f);
    if (!v.ok) { out.replaceChildren(h('p', { class: 'banner err' }, ico('alert'), /** @type {any} */ (v).message)); return; }
    exif = await hasExif(f);
    const d = await decodeImage(f);
    if (!d.ok) { out.replaceChildren(h('p', { class: 'banner err' }, ico('alert'), d.message)); return; }
    const bmp = /** @type {ImageBitmap} */ (d.bitmap);
    const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
    /** @type {CanvasRenderingContext2D} */ (c.getContext('2d')).drawImage(bmp, 0, 0); bmp.close();
    out.replaceChildren(h('p', { class: 'muted' }, t('stage.ocr')));
    ocr = ocr || new OcrRunner({ assetBase: '/vendor' });
    if (!ocr.available) { out.replaceChildren(h('p', { class: 'banner warn' }, ico('alert'), t('scan.shot.noocr'))); return; }
    const r = await ocr.recognize(c);
    if (r.stale) return;
    text.value = r.text || '';
    out.replaceChildren(h('p', { class: 'small muted' }, t('rcpt.edit')));
  });
  return view('rc-h', t('rcpt.title'),
    h('p', { class: 'banner' }, ico('info'), t('rcpt.d')),
    h('div', { class: 'glass card stack' }, file,
      h('label', { class: 'dropzone', for: 'rc-file' }, ico('image'), h('strong', null, t('rcpt.pick')), h('span', { class: 'small muted' }, t('rcpt.local'))),
      h('div', { class: 'field' }, h('label', { for: 'rc-text' }, t('rcpt.text')), text),
      h('div', { class: 'grid-2' }, h('div', { class: 'field' }, h('label', { for: 'rc-amount' }, t('rcpt.amount')), amount), h('div', { class: 'field' }, h('label', { for: 'rc-last4' }, t('rcpt.last4')), last4)),
      h('button', { class: 'btn btn-primary btn-block', type: 'button', 'data-receipt-check': '1', onclick: check }, ico('scan'), t('rcpt.check'))),
    out);
}

// ---------------------------------------------------------------- APK + QR
export async function renderApk() {
  const apkOut = h('div', { class: 'stack', 'aria-live': 'polite' });
  const qrOut = h('div', { class: 'stack', 'aria-live': 'polite' });
  const apk = /** @type {HTMLInputElement} */ (h('input', { type: 'file', accept: '.apk,application/vnd.android.package-archive', class: 'sr-only', id: 'apk-file' }));
  const qr = /** @type {HTMLInputElement} */ (h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', class: 'sr-only', id: 'qr-file' }));
  apk.addEventListener('change', async () => {
    const f = apk.files?.[0]; if (!f) return;
    if (f.size > 200 * 1024 * 1024) { apkOut.replaceChildren(h('p', { class: 'banner err' }, ico('alert'), t('apk.big'))); return; }
    apkOut.replaceChildren(h('p', { class: 'muted' }, t('state.loading')));
    const r = await analyseApk(new Uint8Array(await f.arrayBuffer()));
    if (!r.ok) { const code = /** @type {any} */ (r).code; apkOut.replaceChildren(h('p', { class: 'banner err', 'data-apk': 'error' }, ico('alert'), t(`apk.err.${code}`) !== `apk.err.${code}` ? t(`apk.err.${code}`) : t('apk.err.parse_failed'))); return; }
    apkOut.replaceChildren(
      h('p', { class: `banner lv lv-${r.level}`, 'data-apk': r.level }, ico(r.level === 'high' ? 'x' : 'alert'), h('strong', null, t(`apk.v.${r.level}`))),
      h('p', { class: 'small' }, t('apk.pkg', { p: r.packageName || '—', n: r.permissions.length })),
      r.dangerous.length ? h('ul', { class: 'signals' }, ...r.dangerous.map((d) => h('li', { class: `signal sev-${d.sev}` }, h('span', { class: 'dot', 'aria-hidden': 'true' }), h('strong', null, d.name.replace('android.permission.', '')), h('p', null, t(`apk.p.${d.name.replace('android.permission.', '')}`))))) : h('p', { class: 'muted' }, t('apk.none')),
      h('p', { class: 'small muted' }, t('apk.note')));
  });
  qr.addEventListener('change', async () => {
    const f = qr.files?.[0]; if (!f) return;
    qr.value = '';
    try {
      let found;
      try { found = await decodeQr(f); } catch (e) {
        if (/jsqr_/.test(String(/** @type {any} */ (e)?.message))) { qrOut.replaceChildren(h('p', { class: 'banner warn', 'data-qr': 'unsupported' }, ico('alert'), t('qr.unsupported'))); return; }
        throw e;
      }
      if (!found) { qrOut.replaceChildren(h('p', { class: 'banner warn', 'data-qr': 'none' }, ico('alert'), t('qr.none'))); return; }
      const raw = found.value;
      qrOut.dataset.qrEngine = found.engine;
      const link = /^(?:https?:\/\/|www\.)|^[a-z0-9.-]+\.[a-z]{2,}(?:\/|$)/i.test(raw) ? analyseLink(raw) : null;
      // never opened: the decoded address is only analysed and offered to the full link check
      qrOut.replaceChildren(h('p', { class: 'small' }, t('qr.decoded')), h('p', { class: 'original pii', 'data-qr': 'value' }, raw.slice(0, 300)),
        link ? h('p', { class: `banner lv lv-${link.signals.some((s) => s.sev === 'high') ? 'high' : link.signals.some((s) => s.sev === 'medium') ? 'caution' : 'low'}` }, ico('link'), t('qr.link', { d: link.domain || '—' })) : null,
        link ? h('a', { class: 'btn', href: '#/scan/link', onclick: () => { navigator.clipboard?.writeText(raw).then(() => toast(t('result.copied'))).catch(() => {}); } }, ico('scan'), t('qr.check')) : h('p', { class: 'muted' }, t('qr.notLink')));
    } catch { qrOut.replaceChildren(h('p', { class: 'banner err' }, ico('alert'), t('qr.none'))); }
  });
  return view('apk-h', t('apk.title'),
    h('p', { class: 'banner' }, ico('info'), t('apk.d')),
    h('div', { class: 'grid-2' },
      h('div', { class: 'glass card stack' }, h('h2', null, 'APK'), apk, h('label', { class: 'dropzone', for: 'apk-file' }, ico('download'), h('strong', null, t('apk.pick')), h('span', { class: 'small muted' }, t('rcpt.local'))), apkOut),
      h('div', { class: 'glass card stack' }, h('h2', null, 'QR'), qr, h('label', { class: 'dropzone', for: 'qr-file' }, ico('image'), h('strong', null, t('qr.pick')), h('span', { class: 'small muted' }, t('qr.never'))), qrOut)));
}

// ---------------------------------------------------------------- SOS
const BANKS = Object.entries(OFFICIAL).filter(([k]) => ['payme', 'click', 'uzum', 'kapitalbank', 'hamkorbank', 'agrobank', 'nbu', 'ipakyuli', 'tbc', 'anorbank', 'aloqabank', 'sqb', 'alif', 'paynet'].includes(k));
export async function renderSos() {
  const started = Date.now();
  const timer = h('strong', { class: 'num', 'data-sos': 'timer' }, '00:00');
  const tick = setInterval(() => {
    if (!timer.isConnected) { clearInterval(tick); return; }
    const s = Math.floor((Date.now() - started) / 1000);
    timer.textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }, 1000);
  const bank = /** @type {HTMLSelectElement} */ (h('select', { class: 'input', id: 'sos-bank' }, h('option', { value: '' }, '—'), ...BANKS.map(([k, d]) => h('option', { value: k }, `${k} · ${d[0]}`))));
  const field = (/** @type {string} */ id, /** @type {string} */ label, /** @type {string} */ tag = 'input', /** @type {Record<string,string>} */ a = {}) => {
    const el = /** @type {any} */ (h(tag, { class: 'input', id, ...a }));
    return { el, row: h('div', { class: 'field' }, h('label', { for: id }, label), el) };
  };
  const what = field('sos-what', t('sos.f.what'), 'textarea', { rows: '3', maxlength: '1000' });
  const when = field('sos-when', t('sos.f.when'), 'input', { type: 'datetime-local' });
  const amount = field('sos-amount', t('sos.f.amount'), 'input', { inputmode: 'numeric' });
  const card = field('sos-card', t('sos.f.card'));
  const link = field('sos-link', t('sos.f.link'));
  const phone = field('sos-phone', t('sos.f.phone'));
  const shots = /** @type {HTMLInputElement} */ (h('input', { type: 'file', accept: 'image/*', multiple: true, id: 'sos-shots', class: 'input' }));
  const steps = ['block', 'call_bank', 'police', 'evidence', 'no_more'].map((k, i) => h('li', null, h('label', { class: 'setting' }, h('div', null, h('strong', null, `${i + 1}. ${t(`sos.s.${k}`)}`), h('span', { class: 'small muted' }, t(`sos.s.${k}.d`))), h('input', { type: 'checkbox', class: 'switch', 'aria-label': t(`sos.s.${k}`) }))));
  const data = () => ({
    createdAt: new Date().toISOString(), bank: bank.value, what: maskCards(what.el.value), when: when.el.value, amountSom: amount.el.value,
    // only the masked shape of a card number is ever written into the report
    sellerCard: card.el.value ? maskCards(card.el.value) : '', link: link.el.value, phone: phone.el.value, screenshots: [...(shots.files || [])].map((f) => f.name),
  });
  const report = async () => {
    const d = data();
    const imgs = await Promise.all([...(shots.files || [])].slice(0, 6).map((f) => new Promise((res) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.readAsDataURL(f); })));
    const esc = (/** @type {string} */ s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] || c);
    const html = `<!doctype html><html lang="${getLang()}"><meta charset="utf-8"><title>${esc(t('sos.rep.title'))}</title>
<h1>${esc(t('sos.rep.title'))}</h1><p>${esc(t('sos.rep.d'))}</p><table>
<tr><td>${esc(t('sos.rep.created'))}</td><td>${esc(d.createdAt)}</td></tr><tr><td>${esc(t('sos.f.when'))}</td><td>${esc(d.when)}</td></tr>
<tr><td>${esc(t('sos.f.bank'))}</td><td>${esc(d.bank)}</td></tr><tr><td>${esc(t('sos.f.amount'))}</td><td>${esc(d.amountSom)}</td></tr>
<tr><td>${esc(t('sos.f.card'))}</td><td>${esc(d.sellerCard)}</td></tr><tr><td>${esc(t('sos.f.link'))}</td><td>${esc(d.link)}</td></tr>
<tr><td>${esc(t('sos.f.phone'))}</td><td>${esc(d.phone)}</td></tr><tr><td>${esc(t('sos.f.what'))}</td><td>${esc(d.what)}</td></tr></table>
<h2>${esc(t('sos.rep.shots'))}</h2>${imgs.map((src) => `<img src="${esc(/** @type {string} */ (src))}" alt="">`).join('')}
<p><small>CHECK-OUT · ${esc(t('sos.rep.local'))}</small></p></html>`;
    // a blob page: no document.write, same origin so we can ask it to print
    const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
    const w = window.open(url, '_blank');
    if (!w) { toast(t('sos.popup')); return; }
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    // print from here: the report window inherits this page's CSP, so it carries no script of its own
    w.addEventListener('load', () => { try { w.focus(); w.print(); } catch { /* user can print manually */ } });
  };
  return view('sos-h', t('sos.title'),
    h('p', { class: 'banner err' }, ico('alert'), t('sos.urgent'), ' ', timer),
    h('div', { class: 'glass card stack' }, h('div', { class: 'field' }, h('label', { for: 'sos-bank' }, t('sos.f.bank')), bank), h('ol', { class: 'list' }, ...steps)),
    h('div', { class: 'glass card stack' }, h('h2', null, t('sos.ev')), h('p', { class: 'small muted' }, t('sos.ev.d')), what.row, h('div', { class: 'grid-2' }, when.row, amount.row), card.row, link.row, phone.row,
      h('div', { class: 'field' }, h('label', { for: 'sos-shots' }, t('sos.f.shots')), shots),
      h('div', { class: 'row' },
        h('button', { class: 'btn btn-primary', type: 'button', 'data-sos': 'print', onclick: report }, ico('download'), t('sos.print')),
        h('button', { class: 'btn', type: 'button', 'data-sos': 'json', onclick: () => downloadJson(`checkout-sos-${new Date().toISOString().slice(0, 10)}.json`, data()) }, t('sos.json')))),
    h('p', { class: 'small muted' }, t('sos.local')));
}
