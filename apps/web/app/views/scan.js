// @ts-check
/** Smart Scanner: one input that detects its type, plus dedicated forms for every check. */
import * as api from '../api.js';
import * as store from '../store.js';
import { detect } from '../runner.js';
import { t } from '../i18n/index.js';
import { h, ico, sheet, KIND_ICON } from '../ui.js';
import { renderReveal } from './result.js';
import { validateFile, decodeImage, OcrRunner, flagTokens } from '../../../../packages/ocr/ocr.js';
import { assess, prepareCanvas } from '../../../../packages/ocr/preprocess.js';
import { findCandidates } from '../../../../packages/sources/parse.js';
import { findCards } from '../../../../packages/analysis/cards.js';

const KINDS = ['message', 'link', 'card', 'phone', 'username', 'screenshot', 'seller'];
/** @type {OcrRunner|null} */ let ocr = null;

/** Small field helper. @param {string} id @param {string} label @param {HTMLElement} control @param {string} [hint] */
function field(id, label, control, hint) {
  control.id = id;
  return h('div', { class: 'field' }, h('label', { for: id }, label), control, hint ? h('p', { class: 'hint', id: `${id}-hint` }, hint) : null);
}

/** Session picker: the active purchase session (if any) is preselected. */
async function sessionPicker() {
  let list = [];
  try { list = await api.sessions(); } catch { list = []; }
  const open = list.filter((/** @type {any} */ s) => s.status !== 'closed');
  if (!open.length) return { el: null, value: () => null };
  const active = store.activeSession();
  const sel = /** @type {HTMLSelectElement} */ (h('select', { class: 'input' }, h('option', { value: '' }, t('scan.noSession')),
    ...open.map((/** @type {any} */ s) => h('option', { value: s.id, selected: s.id === active }, t('scan.addToSession', { title: s.title })))));
  return { el: field('scan-session', t('home.session'), sel), value: () => sel.value || null };
}

/**
 * @param {string} [initialKind]
 */
export async function renderScan(initialKind = '') {
  let kind = KINDS.includes(initialKind) ? initialKind : '';
  const picker = await sessionPicker();
  const view = h('section', { class: 'view', 'aria-labelledby': 'scan-h' });
  const formBox = h('div', { class: 'stack' });
  const resultBox = h('div', { class: 'stack' });
  const kindsBar = h('div', { class: 'kinds', role: 'group', 'aria-label': t('scan.choose') });

  function drawKinds() {
    kindsBar.replaceChildren(
      h('button', { type: 'button', 'aria-pressed': String(!kind), onclick: () => { kind = ''; drawKinds(); drawForm(); } }, ico('sparkle'), t('scan.smart')),
      ...KINDS.map((k) => h('button', { type: 'button', 'aria-pressed': String(kind === k), onclick: () => { kind = k; drawKinds(); drawForm(); } }, ico(/** @type {any} */ (KIND_ICON)[k]), t(`kind.${k}`))));
  }

  /** @param {string} k @param {any} input @param {{rawText?:string, prefill?:any}} [x] */
  function start(k, input, x = {}) {
    formBox.hidden = true;
    kindsBar.hidden = true;
    resultBox.replaceChildren(renderReveal({ kind: k, input, rawText: x.rawText, prefill: x.prefill, sessionId: picker.value(), onAgain: () => { resultBox.replaceChildren(); formBox.hidden = false; kindsBar.hidden = false; drawForm(); } }));
    resultBox.querySelector('.reveal')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }

  function drawForm() {
    const err = h('p', { class: 'field-error', role: 'alert' });
    const submit = (/** @type {string} */ label = t('scan.run')) => h('button', { class: 'btn btn-primary btn-block', type: 'submit' }, ico('scan'), label);
    /** @type {HTMLElement} */ let form;
    const fail = (/** @type {HTMLElement} */ input, /** @type {string} */ msg) => { input.setAttribute('aria-invalid', 'true'); err.textContent = msg; input.focus(); };

    if (!kind) {
      const ta = /** @type {HTMLTextAreaElement} */ (h('textarea', { class: 'input', placeholder: t('scan.smart.ph'), rows: '4', 'aria-describedby': 'smart-detect' }));
      const det = h('p', { class: 'detect', id: 'smart-detect', 'aria-live': 'polite' }, t('scan.detect.none'));
      ta.addEventListener('input', () => { const d = detect(ta.value); det.textContent = d ? t('scan.detected', { kind: t(`kind.${d}`) }) : t('scan.detect.none'); ta.removeAttribute('aria-invalid'); err.textContent = ''; });
      form = h('form', { class: 'glass card stack', novalidate: true }, field('smart', t('scan.smart'), ta), det, err, submit());
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const d = detect(ta.value);
        if (!d) return fail(ta, t('scan.detect.none'));
        start(d, d === 'message' ? ta.value : ta.value.trim(), { rawText: ta.value, prefill: d === 'message' ? undefined : { targetKind: d === 'link' ? 'domain' : d, value: ta.value.trim() } });
      });
    } else if (kind === 'message') {
      const ta = /** @type {HTMLTextAreaElement} */ (h('textarea', { class: 'input', placeholder: t('scan.message.ph'), rows: '7', maxlength: '10000', 'aria-describedby': 'msg-hint' }));
      form = h('form', { class: 'glass card stack', novalidate: true }, field('msg', t('scan.message.label'), ta, t('scan.message.note')), err, submit());
      form.addEventListener('submit', (e) => { e.preventDefault(); if (ta.value.trim().length < 3) return fail(ta, t('common.required')); start('message', ta.value, { rawText: ta.value }); });
    } else if (kind === 'screenshot') {
      form = screenshotForm((text) => start('screenshot', text, { rawText: text }));
    } else if (kind === 'seller') {
      const f = {
        name: /** @type {HTMLInputElement} */ (h('input', { class: 'input', autocomplete: 'off', maxlength: '60' })),
        username: /** @type {HTMLInputElement} */ (h('input', { class: 'input', autocomplete: 'off', placeholder: '@', maxlength: '60' })),
        phone: /** @type {HTMLInputElement} */ (h('input', { class: 'input', type: 'tel', autocomplete: 'off', inputmode: 'tel', placeholder: t('scan.phone.ph') })),
        link: /** @type {HTMLInputElement} */ (h('input', { class: 'input', type: 'url', autocomplete: 'off', placeholder: 'https://' })),
        card: /** @type {HTMLInputElement} */ (h('input', { class: 'input pii', autocomplete: 'off', inputmode: 'numeric', placeholder: t('scan.card.ph') })),
        note: /** @type {HTMLTextAreaElement} */ (h('textarea', { class: 'input', rows: '3', maxlength: '2000' })),
      };
      form = h('form', { class: 'glass card stack', novalidate: true }, h('p', { class: 'muted small' }, t('scan.seller.hint')),
        field('s-name', t('scan.seller.name'), f.name), field('s-user', t('scan.seller.username'), f.username), field('s-phone', t('scan.seller.phone'), f.phone),
        field('s-link', t('scan.seller.link'), f.link), field('s-card', t('scan.seller.card'), f.card, t('scan.card.note')), field('s-note', t('scan.seller.note'), f.note, t('scan.message.note')), err, submit());
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const v = Object.fromEntries(Object.entries(f).map(([k, el]) => [k, el.value.trim()]));
        if (!v.username && !v.phone && !v.link && !v.card && !v.note) return fail(f.username, t('scan.seller.hint'));
        start('seller', v);
      });
    } else {
      const spec = {
        link: { type: 'url', mode: 'url', ph: t('scan.link.ph'), note: t('scan.link.note'), label: t('scan.link.label') },
        card: { type: 'text', mode: 'numeric', ph: t('scan.card.ph'), note: t('scan.card.note'), label: t('scan.card.label') },
        phone: { type: 'tel', mode: 'tel', ph: t('scan.phone.ph'), note: '', label: t('scan.phone.label') },
        username: { type: 'text', mode: 'text', ph: t('scan.username.ph'), note: '', label: t('scan.username.label') },
      }[kind];
      const input = /** @type {HTMLInputElement} */ (h('input', { class: `input${kind === 'card' ? ' pii num' : ''}`, type: spec.type, inputmode: spec.mode, placeholder: spec.ph, autocomplete: 'off', spellcheck: 'false', maxlength: kind === 'link' ? '2048' : '64' }));
      if (kind === 'card') input.addEventListener('input', () => { const d = input.value.replace(/\D/g, '').slice(0, 19); input.value = d.replace(/(\d{4})(?=\d)/g, '$1 '); });
      input.addEventListener('input', () => { input.removeAttribute('aria-invalid'); err.textContent = ''; });
      form = h('form', { class: 'glass card stack', novalidate: true }, field(`in-${kind}`, spec.label, input, spec.note || undefined), err, submit());
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const v = input.value.trim();
        if (!v) return fail(input, t('common.required'));
        start(kind, v, { prefill: { targetKind: kind === 'link' ? 'domain' : kind, value: v } });
      });
    }
    formBox.replaceChildren(form, picker.el || '');
    /** @type {HTMLElement|null} */ (form.querySelector('input, textarea'))?.focus({ preventScroll: true });
  }

  drawKinds();
  drawForm();
  view.append(h('div', { class: 'view-head' }, h('h1', { id: 'scan-h' }, t('scan.title'))), kindsBar, formBox, resultBox);
  return view;
}

/**
 * Screenshot: validate → decode → local OCR → user confirms/edits the text → analysis.
 * @param {(text:string) => void} onConfirm
 */
function screenshotForm(onConfirm) {
  const file = /** @type {HTMLInputElement} */ (h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', class: 'sr-only', id: 'shot-file' }));
  const status = h('div', { class: 'stack', 'aria-live': 'polite' });
  const drop = h('label', { class: 'dropzone', for: 'shot-file' }, ico('image'), h('strong', null, t('scan.shot.pick')), h('span', { class: 'small muted' }, t('scan.shot.hint')));
  const box = h('div', { class: 'glass card stack' }, file, drop, status);
  const handle = async (/** @type {File} */ f) => {
    status.replaceChildren();
    const v = await validateFile(f);
    if (!v.ok) { status.replaceChildren(h('p', { class: 'banner err', role: 'alert' }, ico('alert'), /** @type {any} */ (v).message)); return; }
    const d = await decodeImage(f);
    if (!d.ok) { status.replaceChildren(h('p', { class: 'banner err', role: 'alert' }, ico('alert'), d.message)); return; }
    const bmp = /** @type {ImageBitmap} */ (d.bitmap);
    const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
    /** @type {CanvasRenderingContext2D} */ (c.getContext('2d')).drawImage(bmp, 0, 0); bmp.close();
    // MVP-017: preview → quality hints → optional quarter turns → enhance (grayscale, contrast, dark-theme inversion, upscale) → OCR
    /** @type {0|90|180|270} */ let rotation = 0;
    const q = assess(/** @type {CanvasRenderingContext2D} */ (c.getContext('2d', { willReadFrequently: true })).getImageData(0, 0, c.width, c.height));
    const preview = /** @type {HTMLImageElement} */ (h('img', { class: 'shot-preview pii', alt: t('scan.shot.preview'), src: c.toDataURL('image/jpeg', .7) }));
    const turn = (/** @type {number} */ d) => { rotation = /** @type {0|90|180|270} */ ((rotation + d + 360) % 360); preview.style.transform = `rotate(${rotation}deg)`; };
    const enh = /** @type {HTMLInputElement} */ (h('input', { type: 'checkbox', id: 'shot-enhance', checked: true }));
    const read = h('button', { class: 'btn btn-primary btn-block', type: 'button', onclick: () => run() }, ico('scan'), t('scan.shot.read'));
    status.replaceChildren(h('div', { class: 'shot-frame' }, preview),
      q.hints.length ? h('ul', { class: 'banner warn stack', role: 'status', id: 'shot-quality' }, ...q.hints.map((x) => h('li', null, t(`scan.shot.q.${x}`)))) : '',
      h('div', { class: 'row' },
        h('button', { class: 'btn', type: 'button', 'aria-label': t('scan.shot.rotl'), onclick: () => turn(-90) }, '⟲ ', t('scan.shot.rotl')),
        h('button', { class: 'btn', type: 'button', 'aria-label': t('scan.shot.rotr'), onclick: () => turn(90) }, '⟳ ', t('scan.shot.rotr'))),
      h('label', { class: 'check', for: 'shot-enhance' }, enh, ' ', t('scan.shot.enhance')), read);
    const run = async () => {
      read.setAttribute('disabled', '');
      const bar = h('i'); const label = h('p', { class: 'small muted' }, t('scan.shot.reading', { p: 0 }));
      status.append(h('div', { class: 'progress', role: 'progressbar', 'aria-label': t('stage.ocr') }, bar), label);
      ocr = ocr || new OcrRunner({ assetBase: '/vendor' });
      if (!ocr.available) { status.append(h('p', { class: 'banner warn' }, ico('alert'), t('scan.shot.noocr'))); showEditor('', []); return; }
      const src = prepareCanvas(c, { rotation, enhance: enh.checked });
      const out = await ocr.recognize(src, { onProgress: (p) => { bar.style.width = `${Math.round(p * 100)}%`; label.textContent = t('scan.shot.reading', { p: Math.round(p * 100) }); } });
      if (out.stale) return;
      if (out.error || !out.text?.trim()) { status.append(h('p', { class: 'banner warn' }, ico('alert'), t('scan.shot.failed'))); showEditor('', []); return; }
      showEditor(out.text, out.words || []);
    };
  };
  /**
   * Editable OCR text; numbers, %, @names, links and low-confidence words must be confirmed one by one (M03.05)
   * before anything is analysed or sent to reputation sources.
   * @param {string} text @param {{text:string, confidence:number}[]} words
   */
  function showEditor(text, words) {
    const ta = /** @type {HTMLTextAreaElement} */ (h('textarea', { class: 'input', rows: '7', id: 'shot-text' }, text));
    const count = h('p', { class: 'small muted pii' });
    const upd = () => {
      const c = findCandidates(ta.value);
      count.textContent = t('scan.shot.elements', { links: c.filter((x) => x.kind === 'web' || x.kind.startsWith('telegram')).length, phones: (ta.value.match(/\+\d[\d\s()-]{8,17}\d/g) || []).length, cards: findCards(ta.value).length, names: c.filter((x) => x.kind === 'handle').length });
    };
    const flagsBox = h('fieldset', { class: 'stack', id: 'shot-flags' });
    const use = /** @type {HTMLButtonElement} */ (h('button', { class: 'btn btn-primary btn-block', type: 'button', onclick: () => { if (ta.value.trim().length >= 3) onConfirm(ta.value); else ta.setAttribute('aria-invalid', 'true'); } }, ico('check'), t('scan.shot.use')));
    const drawFlags = () => {
      const flags = flagTokens(ta.value, words.filter((w) => ta.value.includes(w.text)));
      const boxes = flags.map((f) => /** @type {HTMLInputElement} */ (h('input', { type: 'checkbox' })));
      const sync = () => { use.disabled = boxes.some((b) => !b.checked); };
      boxes.forEach((b) => b.addEventListener('change', sync));
      flagsBox.replaceChildren(...(flags.length ? [h('legend', null, t('scan.shot.flags')),
        ...flags.map((f, i) => h('label', { class: 'check pii' }, boxes[i], ' ', h('code', null, f.token), h('span', { class: 'small muted' }, ` · ${t(`scan.shot.why.${f.why}`)}`)))] : []));
      sync();
    };
    let tm = 0;
    ta.addEventListener('input', upd); upd();
    ta.addEventListener('input', () => { clearTimeout(tm); tm = /** @type {any} */ (setTimeout(drawFlags, 300)); }); drawFlags();
    status.append(h('div', { class: 'field' }, h('label', { for: 'shot-text' }, t('scan.shot.found')), h('p', { class: 'hint' }, t('scan.shot.confirm')), ta, count), flagsBox, use);
  }
  file.addEventListener('change', () => { if (file.files?.[0]) handle(file.files[0]); });
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); const f = e.dataTransfer?.files?.[0]; if (f) handle(f); });
  return box;
}

/** Edge Assist → Quick Scan: compact smart input + result in a glass bottom sheet. */
export function quickScan() {
  const box = h('div', { class: 'stack' });
  const draw = () => {
    const ta = /** @type {HTMLTextAreaElement} */ (h('textarea', { class: 'input', rows: '3', placeholder: t('scan.smart.ph'), id: 'quick-in' }));
    const det = h('p', { class: 'detect', 'aria-live': 'polite' });
    ta.addEventListener('input', () => { const d = detect(ta.value); det.textContent = d ? t('scan.detected', { kind: t(`kind.${d}`) }) : ''; });
    const form = h('form', { class: 'stack' }, h('label', { for: 'quick-in', class: 'field-label' }, t('scan.smart')), ta, det, h('button', { class: 'btn btn-primary btn-block', type: 'submit' }, ico('scan'), t('scan.run')));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const d = detect(ta.value);
      if (!d) { det.textContent = t('scan.detect.none'); ta.focus(); return; }
      box.replaceChildren(renderReveal({ kind: d, input: d === 'message' ? ta.value : ta.value.trim(), rawText: ta.value, compact: true, onAgain: draw }));
    });
    box.replaceChildren(form);
  };
  draw();
  sheet(t('edge.quick'), box);
}
