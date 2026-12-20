// @ts-check
/**
 * MVP-043/044 — Windows mini panel (runs in WebView2 at https://checkout.local, no network of its own).
 *
 * native → page: init {lang, theme, palette, ai, mode} · scan {captureId, png(base64), kind} · capture-error {code}
 *                ai-result {captureId, ok, ai?, code?} · mode {mode}
 * page → native: ready · result {captureId, level, score, stored:{image:false,text:false}}
 *                ai {captureId, body:{consent:true, request}} · error {captureId, code} · close
 *
 * The image lives only in this function's memory: decoded, OCR'd, then the canvas is zeroed and the
 * base64 string dropped. Nothing is written to storage. The same QuickScan contract as web/extension.
 */
import { h, ico, levelChip, signalItem } from '/app/ui.js';
import { t, setLang, getLang } from '/app/i18n/index.js';
import { OcrRunner, flagTokens } from '/packages/ocr/ocr.js';
import { prepareCanvas } from '/packages/ocr/preprocess.js';
import { quickScan } from '/packages/risk/quickscan.js';
import { buildSegments, residualSecrets } from '/packages/ai-contract/contract.js';
import { fuse } from '/packages/risk/fusion.js';

/** Desktop-only strings, in the three product languages. */
const D = {
  uz: {
    title: 'CHECK-OUT · Tezkor tekshiruv', quick: 'Tezkor skan', manual: 'Matn yozish', region: 'Ekran qismi',
    hint: 'Ctrl+Alt+S — faol oynani tekshirish. Ctrl+Alt+A — shu panel. Ctrl+Alt+R — ekran qismini tanlash.',
    reading: 'Rasmdagi matn o‘qilmoqda… {p}%', ocrText: 'O‘qilgan matn (tekshiring, kerak bo‘lsa tuzating)', recheck: 'Qayta tekshirish',
    check: 'Tekshirish', placeholder: 'Xabar, havola, karta yoki telefonni shu yerga yozing yoki qo‘ying',
    flags: 'Aniq tekshiring: raqamlar, havolalar va noaniq so‘zlar', disposed: 'Skrinshot xotiradan o‘chirildi. Hech narsa saqlanmadi.',
    'err.blank_or_protected': 'Bu oyna himoyalangan yoki bo‘sh ko‘rinadi — tasvir olinmadi. Matnni qo‘lda yozing.',
    'err.target_gone': 'Oyna yopildi yoki almashdi — skan to‘xtatildi.', 'err.target_minimized': 'Oyna yig‘ilgan — avval uni oching.',
    'err.target_changed': 'Oyna boshqa ilovaga almashdi — skan to‘xtatildi.', 'err.own_window': 'Avval tekshiriladigan ilova oynasini tanlang.',
    'err.timeout': 'Tasvir kelmadi. Qayta urinib ko‘ring.', 'err.unsupported': 'Bu Windows’da ekran tasviri qo‘llanmaydi. Matnni qo‘lda yozing.',
    'err.cancelled': 'Skan bekor qilindi.', 'err.session_locked': 'Ekran qulflandi — skan to‘xtatildi.', 'err.failed': 'Tasvir olinmadi. Matnni qo‘lda yozing.',
    'err.ocr_unavailable': 'OCR yuklanmadi. Matnni qo‘lda yozing.', 'err.ocr_failed': 'Matn o‘qilmadi. Matnni qo‘lda yozing.', 'err.ocr_timeout': 'OCR juda uzoq davom etdi.',
    empty: 'Rasmda matn topilmadi.', speak: 'Natijani ovoz bilan o‘qish', aiOff: 'AI ulanmagan: natija faqat shu kompyuterdagi qoidalar asosida.',
  },
  ru: {
    title: 'CHECK-OUT · Быстрая проверка', quick: 'Быстрый скан', manual: 'Ввести текст', region: 'Часть экрана',
    hint: 'Ctrl+Alt+S — проверить активное окно. Ctrl+Alt+A — эта панель. Ctrl+Alt+R — выбрать часть экрана.',
    reading: 'Распознаём текст на изображении… {p}%', ocrText: 'Распознанный текст (проверьте и при необходимости исправьте)', recheck: 'Проверить снова',
    check: 'Проверить', placeholder: 'Вставьте сюда сообщение, ссылку, карту или телефон',
    flags: 'Проверьте внимательно: числа, ссылки и неуверенные слова', disposed: 'Скриншот удалён из памяти. Ничего не сохранено.',
    'err.blank_or_protected': 'Окно защищено или пустое — снимок не сделан. Введите текст вручную.',
    'err.target_gone': 'Окно закрыто или сменилось — скан остановлен.', 'err.target_minimized': 'Окно свёрнуто — сначала откройте его.',
    'err.target_changed': 'Окно сменилось на другое приложение — скан остановлен.', 'err.own_window': 'Сначала выберите окно приложения для проверки.',
    'err.timeout': 'Снимок не получен. Попробуйте ещё раз.', 'err.unsupported': 'Снимок экрана не поддерживается этой Windows. Введите текст вручную.',
    'err.cancelled': 'Скан отменён.', 'err.session_locked': 'Экран заблокирован — скан остановлен.', 'err.failed': 'Снимок не получен. Введите текст вручную.',
    'err.ocr_unavailable': 'OCR не загрузился. Введите текст вручную.', 'err.ocr_failed': 'Текст не распознан. Введите его вручную.', 'err.ocr_timeout': 'OCR длился слишком долго.',
    empty: 'На изображении нет текста.', speak: 'Озвучить результат', aiOff: 'AI не подключён: результат только по правилам на этом компьютере.',
  },
  en: {
    title: 'CHECK-OUT · Quick check', quick: 'Quick scan', manual: 'Type text', region: 'Screen area',
    hint: 'Ctrl+Alt+S — check the active window. Ctrl+Alt+A — this panel. Ctrl+Alt+R — pick a screen area.',
    reading: 'Reading the text in the image… {p}%', ocrText: 'Recognised text (check it and correct if needed)', recheck: 'Check again',
    check: 'Check', placeholder: 'Paste a message, link, card or phone number here',
    flags: 'Check carefully: numbers, links and uncertain words', disposed: 'The screenshot was removed from memory. Nothing was saved.',
    'err.blank_or_protected': 'This window is protected or blank — no image was taken. Type the text instead.',
    'err.target_gone': 'The window closed or changed — scan stopped.', 'err.target_minimized': 'The window is minimised — open it first.',
    'err.target_changed': 'The window switched to another app — scan stopped.', 'err.own_window': 'Select the app window you want to check first.',
    'err.timeout': 'No image arrived. Try again.', 'err.unsupported': 'Screen capture is not supported on this Windows. Type the text instead.',
    'err.cancelled': 'Scan cancelled.', 'err.session_locked': 'The screen was locked — scan stopped.', 'err.failed': 'No image was taken. Type the text instead.',
    'err.ocr_unavailable': 'OCR did not load. Type the text instead.', 'err.ocr_failed': 'No text was recognised. Type it instead.', 'err.ocr_timeout': 'OCR took too long.',
    empty: 'No text found in the image.', speak: 'Read the result aloud', aiOff: 'AI is not connected: the result uses on-device rules only.',
  },
};
/** @param {string} k @param {Record<string, string|number>} [p] */
const d = (k, p) => {
  const s = /** @type {any} */ (D)[getLang()]?.[k] ?? /** @type {any} */ (D.uz)[k] ?? k;
  return p ? String(s).replace(/\{(\w+)\}/g, (_, x) => String(p[x] ?? '')) : String(s);
};

const wv = /** @type {any} */ (globalThis).chrome?.webview;
/** @param {any} m */
const post = (m) => wv?.postMessage(m);
const app = /** @type {HTMLElement} */ (document.getElementById('app'));
const ocr = new OcrRunner({ assetBase: '/vendor' });
const state = { ai: false, speak: false, captureId: '', mode: 'quick' };
/** @type {Map<string, (m:any)=>void>} */
const aiWaiters = new Map();

function header() {
  return h('header', null, h('img', { class: 'brand-mark', src: '/favicon.svg', alt: '' }), h('strong', null, d('title')),
    h('button', { class: 'btn btn-ghost btn-sm', type: 'button', 'aria-label': t('common.close'), onclick: () => post({ type: 'close' }) }, ico('x')));
}

function tabs() {
  /** @param {string} id @param {string} label @param {()=>void} go */
  const b = (id, label, go) => h('button', { class: 'btn btn-sm', type: 'button', 'aria-pressed': String(state.mode === id), onclick: go }, label);
  return h('div', { class: 'tabs', role: 'toolbar' },
    b('quick', d('quick'), () => post({ type: 'ready', want: 'scan' })),
    b('region', d('region'), () => post({ type: 'ready', want: 'region' })),
    b('manual', d('manual'), () => manual()));
}

/** @param {...any} body */
function screen(...body) {
  app.replaceChildren(header(), tabs(), ...body);
}

function idle() {
  state.mode = 'quick';
  screen(h('p', { class: 'note' }, d('hint')), state.ai ? '' : h('p', { class: 'note' }, ico('lock'), ' ', d('aiOff')));
}

function manual(text = '') {
  state.mode = 'manual'; state.captureId = '';
  const ta = h('textarea', { 'aria-label': d('placeholder'), placeholder: d('placeholder') }, text);
  screen(ta, h('button', { class: 'btn btn-primary', type: 'button', onclick: () => analyse(String(/** @type {any} */ (ta).value), 'paste', '') }, d('check')));
  /** @type {any} */ (ta).focus();
}

/** @param {string} code */
function failure(code) {
  state.mode = 'quick';
  screen(h('p', { class: 'banner warn', role: 'alert' }, ico('alert'), ' ', d(`err.${code}`)),
    h('button', { class: 'btn', type: 'button', onclick: () => manual() }, d('manual')));
}

/** @param {{captureId:string, png:string, kind:string}} m */
async function scan(m) {
  state.captureId = m.captureId; state.mode = m.kind === 'region' ? 'region' : 'quick';
  const bar = h('span'); const label = h('p', { class: 'note' }, d('reading', { p: 0 }));
  screen(label, h('div', { class: 'progress', role: 'progressbar', 'aria-label': d('reading', { p: '' }) }, bar));
  let canvas = /** @type {HTMLCanvasElement|null} */ (null);
  let res;
  try {
    const bytes = Uint8Array.from(atob(m.png), (c) => c.charCodeAt(0));
    m.png = '';
    const bmp = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    bytes.fill(0);
    const src = document.createElement('canvas'); src.width = bmp.width; src.height = bmp.height;
    /** @type {CanvasRenderingContext2D} */ (src.getContext('2d')).drawImage(bmp, 0, 0); bmp.close();
    canvas = prepareCanvas(src, {});
    src.width = 0; src.height = 0;
    res = await ocr.recognize(canvas, { onProgress: (p) => { const n = Math.round(p * 100); bar.style.width = `${n}%`; label.textContent = d('reading', { p: n }); } });
  } catch { res = { stale: false, error: 'ocr_failed' }; } finally {
    // MVP-041 lifecycle: the pixels are gone before any result is shown
    if (canvas) { canvas.width = 0; canvas.height = 0; }
  }
  if (res.stale || m.captureId !== state.captureId) return;
  if (res.error) { post({ type: 'error', captureId: m.captureId, code: res.error }); failure(res.error); return; }
  const text = String(res.text || '').trim();
  if (!text) { post({ type: 'error', captureId: m.captureId, code: 'empty' }); screen(h('p', { class: 'banner warn' }, d('empty')), h('button', { class: 'btn', type: 'button', onclick: () => manual() }, d('manual'))); return; }
  await analyse(text, 'ocr', m.captureId, flagTokens(text, res.words || []));
}

/**
 * @param {string} text @param {'ocr'|'paste'} source @param {string} captureId
 * @param {{token:string, why:string}[]} [flags]
 */
async function analyse(text, source, captureId, flags = []) {
  if (!text.trim()) return;
  const r = await quickScan({ text, source }, { surface: 'windows' });
  if (captureId) post({ type: 'result', captureId, level: r.level, score: r.score, stored: r.quickscan.stored });
  const ta = h('textarea', { 'aria-label': d('ocrText') }, text);
  const aiBox = h('section', { class: 'section' });
  screen(
    h('div', { class: 'lvl' }, levelChip(r.level), h('span', { class: 'note' }, `${r.score}/100`)),
    h('ul', { class: 'signals' }, ...r.signals.slice(0, 6).map((/** @type {any} */ s, /** @type {number} */ i) => signalItem(s, i))),
    h('ol', { class: 'recs' }, ...r.recommendations.slice(0, 3).map((/** @type {string} */ k) => h('li', null, t(`rec.${k}`)))),
    source === 'ocr' && flags.length ? h('div', null, h('p', { class: 'note' }, d('flags')), h('div', { class: 'flags' }, ...flags.slice(0, 12).map((f) => h('span', null, f.token)))) : '',
    h('details', { open: source === 'ocr' && flags.length > 0 ? '' : null }, h('summary', null, d('ocrText')), ta,
      h('button', { class: 'btn btn-sm', type: 'button', onclick: () => analyse(String(/** @type {any} */ (ta).value), source, captureId) }, d('recheck'))),
    aiBox,
    source === 'ocr' ? h('p', { class: 'note' }, ico('lock'), ' ', d('disposed')) : '',
    h('label', { class: 'note' }, h('input', { type: 'checkbox', checked: state.speak ? '' : null, onchange: (/** @type {any} */ e) => { state.speak = e.target.checked; if (state.speak) speak(r); } }), ' ', d('speak')));
  aiSection(aiBox, r, text, captureId);
  if (state.speak) speak(r);
}

/** Level and first recommendation only — never codes, card numbers or other text from the chat. @param {any} r */
function speak(r) {
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(`${t(`level.${r.level}`)}. ${r.recommendations[0] ? t(`rec.${r.recommendations[0]}`) : ''}`);
    u.lang = getLang() === 'uz' ? 'uz-UZ' : getLang() === 'ru' ? 'ru-RU' : 'en-GB';
    speechSynthesis.speak(u);
  } catch { /* no voice installed */ }
}

/** MVP-044: consent preview of masked segments; the native shell re-checks and is the only one that talks to the server. */
function aiSection(/** @type {HTMLElement} */ box, /** @type {any} */ local, /** @type {string} */ text, /** @type {string} */ captureId) {
  if (!state.ai) { box.replaceChildren(h('p', { class: 'note' }, ico('lock'), ' ', d('aiOff'))); return; }
  const start = () => box.replaceChildren(h('p', { class: 'note' }, t('ai.local')), h('button', { class: 'btn', type: 'button', 'data-ai': 'start', onclick: preview }, t('ai.start')));
  function preview() {
    const { segments } = buildSegments(text);
    const left = segments.flatMap((sg) => residualSecrets(sg.text));
    const pre = h('ol', { class: 'ai-preview original' }, ...segments.map((sg) => h('li', null, sg.text)));
    if (left.length) { box.replaceChildren(pre, h('p', { class: 'banner err' }, ico('alert'), t('ai.secret', { k: [...new Set(left)].join(', ') }))); return; }
    const request = { schemaVersion: '1.0', language: getLang(), analysisKind: captureId ? 'screenshot' : 'message', segments,
      knownSignals: local.signals.filter((/** @type {any} */ x) => x.source === 'rules').map((/** @type {any} */ x) => ({ id: x.id, evidenceIds: [] })) };
    box.replaceChildren(h('p', { class: 'small' }, t('ai.preview')), pre, h('div', { class: 'row' },
      h('button', { class: 'btn btn-primary', type: 'button', 'data-ai': 'send', onclick: () => send(request) }, t('ai.send')),
      h('button', { class: 'btn btn-ghost', type: 'button', onclick: start }, t('ai.cancel'))));
  }
  /** @param {any} request */
  async function send(request) {
    box.replaceChildren(h('p', { class: 'note' }, t('ai.running')));
    const id = captureId || `manual-${crypto.randomUUID()}`;
    const reply = await new Promise((resolve) => {
      aiWaiters.set(id, resolve);
      post({ type: 'ai', captureId: id, body: { consent: true, request } });
      setTimeout(() => { if (aiWaiters.delete(id)) resolve({ ok: false, code: 'timeout' }); }, 30_000);
    });
    const ai = /** @type {any} */ (reply).ai;
    if (!(/** @type {any} */ (reply).ok) || !ai || ai.status !== 'ok') {
      box.replaceChildren(h('p', { class: 'banner warn' }, ico('alert'), ' ', t('ai.unavailable', { r: /** @type {any} */ (reply).code || ai?.reason || ai?.status || 'error' })));
      return;
    }
    const fused = fuse(local, ai.result);
    box.replaceChildren(h('p', { class: `lv lv-${fused.level}` }, h('strong', null, t('ai.fused', { l: t(`level.${fused.level}`) }))),
      h('ul', { class: 'signals' }, ...ai.result.observations.slice(0, 5).map((/** @type {any} */ ob) => h('li', { class: 'signal' }, h('strong', null, t(`aiobs.${ob.type}`))))));
  }
  start();
}

wv?.addEventListener('message', (/** @type {any} */ e) => {
  const m = e.data || {};
  if (m.type === 'init') {
    setLang(m.lang); state.ai = !!m.ai;
    document.documentElement.dataset.theme = m.theme === 'light' ? 'light' : 'dark';
    document.documentElement.dataset.palette = ['ruby', 'golden', 'cyber'].includes(m.palette) ? m.palette : 'cyber';
    if (m.mode === 'manual') manual(); else idle();
  } else if (m.type === 'scan' && typeof m.png === 'string') scan(m);
  else if (m.type === 'capture-error') failure(String(m.code || 'failed'));
  else if (m.type === 'mode' && m.mode === 'manual') manual();
  else if (m.type === 'ai-result') { const w = aiWaiters.get(m.captureId); if (w) { aiWaiters.delete(m.captureId); w(m); } }
});
idle();
post({ type: 'ready' });
