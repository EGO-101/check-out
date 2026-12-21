// @ts-check
/**
 * CHECK-OUT checker panel, shared by the web demo and the Chrome side panel.
 * Everything here runs on the device: text, OCR and source lookups never leave it.
 */
import { analyse, MAX_LENGTH, ANALYSIS_VERSION } from '../analysis/analyse.js';
import { findCandidates } from '../sources/parse.js';
import { lookup } from '../sources/catalog.js';
import { validateFile, decodeImage, flagTokens, OcrRunner } from '../ocr/ocr.js';
import { readHistory, setHistoryEnabled, addHistory, clearHistory } from './history.js';
import { h, icon, tashkent, openDialog } from './dom.js';
import { osintView } from './osint.js';
import { STATUS, WHY, NEED, NEXT, SOURCE, EXAMPLES, CARD, LEVEL, SIGNAL } from './strings.js';
import { maskCards, NETWORK_LABEL } from '../analysis/cards.js';
import { quickScan, contractView } from '../risk/quickscan.js';

/**
 * @typedef {{ok:boolean, domain?:string, reason?:string}} ScanPrep
 * @typedef {{
 *   env:'web'|'extension'|'checker',
 *   getSampleText?: () => string,
 *   scanner?: { prepare: () => Promise<ScanPrep>, capture: () => Promise<{ok:boolean, dataUrl?:string, reason?:string}>, cancel: () => void, onInvalidate?: (cb:(why:string)=>void)=>void, state?: () => Promise<ScanPrep & {code?:string}>, onStateChange?: (cb:()=>void)=>void },
 *   openDeal?: () => void,
 *   layout?: 'sidepanel',
 *   openSite?: () => void,
 *   showEdge?: () => Promise<{ok:boolean, reason?:string}>,
 *   accent?: { get: () => 'blue'|'red', set: (a:'blue'|'red') => void },
 *   assetBase: string,
 *   onBack?: () => void,
 *   storage?: Storage,
 *   app?: boolean,
 *   onResult?: (r: any) => void,
 * }} PanelOptions
 */

/** @param {HTMLElement} root @param {PanelOptions} opt */
export function createPanel(root, opt) {
  const checker = opt.env === 'checker';
  // Chrome side panel (MVP 1.1.0): one field, verdict first. Other surfaces keep their layout.
  const sp = opt.layout === 'sidepanel';
  const store = checker ? null : opt.storage || window.localStorage;
  const ocr = new OcrRunner({ assetBase: opt.assetBase });
  let imageRequest = 0;
  let osintFrom = 'entry';
  let osintCandidates = [];
  const st = {
    view: 'entry',
    text: '',
    inputVersion: 0,
    /** @type {ReturnType<typeof analyse>|null} */ result: null,
    resultVersion: -1,
    /** @type {any} */ source: null,
    sourceReq: 0,
    /** @type {AbortController|null} */ sourceAbort: null,
    simulateOutage: false,
    /** @type {any} */ image: null,
    /** @type {any} */ ocrOut: null,
    ocrBusy: false,
    ocrProgress: 0,
    scanDomain: '',
    message: '',
    copyState: '',
    /** @type {any} */ quick: null,
    /** @type {'message'|'link'|null} user's own type choice (sidepanel) */ kind: null,
    /** @type {'message'|'link'|'ocr'|'scan'} what the verdict is based on */ basis: 'message',
  };
  /** @type {HTMLElement|null} */ let spSourceEl = null;

  const live = h('div', { class: 'sr-only', 'aria-live': 'polite', role: 'status' });
  const body = h('div', { class: 'panel-body' });
  const fileInput = /** @type {HTMLInputElement} */ (h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', class: 'sr-only', id: 'img-file', tabindex: '-1', 'aria-label': 'Skrinshot fayli' }));
  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (file) void takeImage(file);
  });
  const banner = h('p', { class: 'demo-banner' }, icon('shield'), checker
    ? 'Matn va rasm shu qurilmada tahlil qilinadi.'
    : opt.env === 'web' ? 'Demo · haqiqiy pul ishlatilmaydi' : 'Sinov · tahlil qurilmada');
  const head = h('header', { class: 'panel-head' },
    h('div', { class: 'brand' }, h('span', { class: 'logo', 'aria-hidden': 'true' }), h('div', null, h('strong', { class: 'brand-name' }, 'CHECK-OUT'), h('span', { class: 'brand-sub' }, 'Pul yuborishdan oldin tekshiring'))),
    opt.onBack ? h('button', { class: 'btn btn-ghost back-chat', type: 'button', onclick: () => opt.onBack?.() }, icon('back'), 'Yozishmaga qaytish') : null,
    sp ? h('button', { class: 'btn sp-more-btn', type: 'button', 'aria-haspopup': 'dialog', onclick: (e) => openMore(/** @type {HTMLElement} */ (e.currentTarget)) }, icon('more'), 'Ko‘proq') : null,
  );
  root.replaceChildren(...[head, sp ? null : banner, live, body, fileInput].filter((x) => x !== null));
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !document.querySelector('dialog[open]')) {
      if (st.view === 'osint') { e.preventDefault(); setView(osintFrom); }
      else if (st.view !== 'entry') { e.preventDefault(); goEntry(); } else if (opt.onBack) { e.preventDefault(); opt.onBack(); }
    }
  });
  window.addEventListener('pagehide', () => { void cleanupImage(); });

  let lastAnnounce = '';
  function announce(msg) {
    if (msg === lastAnnounce) return; // one event → one announcement
    lastAnnounce = msg;
    live.textContent = '';
    setTimeout(() => { live.textContent = msg; }, 30);
  }

  function setView(v, focusSel = 'h2') {
    st.view = v;
    render();
    const target = /** @type {HTMLElement|null} */ (body.querySelector(focusSel));
    if (target) { if (!target.hasAttribute('tabindex') && target.tagName === 'H2') target.setAttribute('tabindex', '-1'); target.focus({ preventScroll: false }); }
  }
  function goEntry() { void cleanupImage(); st.message = ''; setView('entry', 'textarea'); }
  function openOsint(text = st.text) {
    if (st.source?.status === 'checking') {
      st.sourceReq++;
      st.sourceAbort?.abort();
      st.source = null;
    }
    osintFrom = st.view;
    osintCandidates = findCandidates(text.slice(0, MAX_LENGTH));
    setView('osint');
  }

  // ---------------------------------------------------------------- actions
  /**
   * @param {string} text
   * @param {'message'|'link'|'ocr'|'scan'} [basis]
   * @param {HTMLElement} [busyBtn] sidepanel: shows the wait on the button that started it
   */
  async function runAnalysis(text, basis = 'message', busyBtn) {
    st.text = text;
    st.inputVersion++;
    st.basis = basis;
    const r = analyse(text);
    st.result = r;
    st.resultVersion = st.inputVersion;
    st.quick = null;
    // MVP-040: the same QuickScan contract as the web app (local only here: no reputation lookup).
    const ver = st.inputVersion;
    const source = sp ? (basis === 'ocr' || basis === 'scan' ? 'ocr' : 'paste') : st.image ? 'ocr' : 'paste';
    const qp = quickScan({ text, source }, { surface: checker ? 'checker' : opt.env === 'extension' ? 'extension' : 'web' }).then((q) => {
      if (ver !== st.inputVersion) return;
      st.quick = { ...contractView(q), meta: q.quickscan };
      if (!sp && st.view === 'result') render();
    }).catch(() => { /* the status verdict above still stands */ });
    st.source = null;
    st.copyState = '';
    if (store) addHistory(store, r.status);
    opt.onResult?.(r);
    if (sp) {
      // One verdict, shown once: wait for the shared QuickScan level (local, ~ms) instead of
      // re-rendering under the reader. A stuck promise never blocks: 2 s cap, then rules only.
      busyBtn?.setAttribute('aria-busy', 'true');
      announce('Tekshirilmoqda…');
      await Promise.race([qp, new Promise((res) => setTimeout(res, 2000))]);
      busyBtn?.removeAttribute('aria-busy');
      if (ver !== st.inputVersion) return;
      setView('result', '.sp-verdict');
      const lv = spLevel();
      announce(`${SP_COPY[lv].label}. ${spHeadline(lv)} ${spStep(lv)}`);
      if (basis === 'link') {
        const cands = r.candidates.filter((c) => c.kind !== 'rejected');
        const c = cands.find((x) => x.kind !== 'handle') || cands[0] || r.candidates[0];
        if (c) void checkSource(c);
      }
      return;
    }
    setView('result');
    announce(`${STATUS[r.status].label}. ${r.status === 'risk' ? headline(r) : ''}`);
  }

  async function checkSource(c) {
    if (sp && st.view === 'result') {
      // Sidepanel: refresh only the source box inside "Dalillar"; the verdict and focus stay put.
      const req = ++st.sourceReq;
      st.sourceAbort?.abort();
      const ac = new AbortController();
      st.sourceAbort = ac;
      st.source = { candidate: c, status: 'checking' };
      spSourceEl?.replaceChildren(sourceBlock());
      const res = await lookup(c, { signal: ac.signal, timeoutMs: 5000 });
      if (req !== st.sourceReq) return;
      st.source = { candidate: c, ...res };
      spSourceEl?.replaceChildren(sourceBlock());
      return;
    }
    const req = ++st.sourceReq;
    st.sourceAbort?.abort();
    const ac = new AbortController();
    st.sourceAbort = ac;
    st.source = { candidate: c, status: 'checking' };
    setView('result', '.source-block h3');
    announce('Manba lokal namunada tekshirilmoqda…');
    const res = await lookup(c, { simulate: st.simulateOutage ? 'timeout' : null, signal: ac.signal, timeoutMs: st.simulateOutage ? 1500 : 5000 });
    if (req !== st.sourceReq) return; // stale answer dropped
    st.source = { candidate: c, ...res };
    setView('result', '.source-block h3');
    announce(SOURCE[/** @type {'unknown'} */ (res.status)] || res.status);
  }

  async function cleanupImage() {
    imageRequest++;
    if (st.image?.url) URL.revokeObjectURL(st.image.url);
    if (st.image?.bitmap) { try { st.image.bitmap.close(); } catch { /* closed */ } }
    st.image = null; st.ocrOut = null; st.ocrBusy = false; st.ocrProgress = 0;
    await ocr.dispose();
  }

  async function takeImage(/** @type {Blob} */ file, source = 'file') {
    const cleanup = cleanupImage();
    const request = imageRequest;
    await cleanup;
    const v = await validateFile(/** @type {any} */ (file));
    if (request !== imageRequest) return;
    if (!v.ok) { st.message = /** @type {any} */ (v).message; setView('image', '.msg'); announce(st.message); return; }
    const d = await decodeImage(file);
    if (request !== imageRequest) { d.bitmap?.close(); return; }
    if (!d.ok) { st.message = /** @type {any} */ (d).message; setView('image', '.msg'); announce(st.message); return; }
    const bmp = /** @type {ImageBitmap} */ (/** @type {any} */ (d).bitmap);
    st.image = { bitmap: bmp, w: bmp.width, h: bmp.height, sel: { x: 0, y: 0, w: bmp.width, h: bmp.height }, source };
    st.message = '';
    setView('image');
  }

  async function startOcr() {
    if (!st.image) return;
    const c = document.createElement('canvas');
    const { x, y, w, h: hh } = st.image.sel;
    // Keep tall screenshots within mobile canvas memory limits.
    const desiredScale = w < 500 ? Math.max(1, 1400 / w) : 1;
    const scale = Math.min(3, desiredScale, 4096 / Math.max(w, hh), Math.sqrt(4_000_000 / (w * hh)));
    c.width = Math.max(1, Math.floor(w * scale)); c.height = Math.max(1, Math.floor(hh * scale));
    const g = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
    g.imageSmoothingQuality = 'high';
    g.drawImage(st.image.bitmap, x, y, w, hh, 0, 0, c.width, c.height);
    st.ocrBusy = true; st.ocrProgress = 0; st.ocrOut = null; st.message = '';
    render();
    announce('Rasm qurilmada o‘qilmoqda…');
    const out = await ocr.recognize(c, { onProgress: (p) => { st.ocrProgress = p; const bar = body.querySelector('progress'); if (bar) /** @type {HTMLProgressElement} */ (bar).value = Math.round(p * 100); } });
    c.width = 0; c.height = 0;
    if (out.stale) return;
    st.ocrBusy = false;
    if (out.error) {
      st.message = out.error === 'ocr_timeout' ? 'O‘qish vaqti tugadi. Kichikroq qismni tanlang yoki matnni qo‘lda kiriting.'
        : out.error === 'ocr_unavailable' ? 'OCR moduli yuklanmadi. Matnni qo‘lda kiriting.' : 'Rasmni o‘qib bo‘lmadi. Boshqa rasm tanlang yoki matnni yozing.';
      setView('image', '.msg'); announce(st.message); return;
    }
    const raw = (out.text || '').trim();
    st.ocrOut = { raw, edited: raw, words: out.words || [], confidence: out.confidence || 0, confirmed: new Set() };
    setView('image', '#ocr-edit');
    announce(raw ? 'Rasm o‘qildi. Matnni tekshirib tasdiqlang.' : 'Rasmda matn aniqlanmadi. Bu “belgi yo‘q” degani emas — qo‘lda kiriting.');
  }

  // ---------------------------------------------------------------- render
  function render() {
    fileInput.hidden = st.view !== 'entry';
    spSourceEl = null;
    body.replaceChildren(
      st.view === 'entry' ? (sp ? viewEntrySp() : viewEntry())
        : st.view === 'result' ? (sp ? viewResultSp() : viewResult())
          : st.view === 'osint' ? osintView({ assetBase: opt.assetBase, storage: () => opt.storage || window.localStorage, candidates: osintCandidates, onBack: () => setView(osintFrom) })
          : st.view === 'link' ? viewLink()
            : st.view === 'reply' ? viewReply()
              : st.view === 'image' ? viewImage()
                : st.view === 'scan' ? viewScan()
                  : st.view === 'history' ? viewHistory()
                    : st.view === 'explain' ? viewExplain()
                      : st.view === 'cards' ? viewCards() : viewEntry(),
    );
  }

  function viewEntry() {
    const ta = /** @type {HTMLTextAreaElement} */ (h('textarea', { id: 'msg', rows: '5', maxlength: String(MAX_LENGTH + 1000), placeholder: 'Masalan: Kanal narxi 450 000 so‘m. Oldin pul, keyin admin.', 'aria-describedby': 'msg-hint' }));
    ta.value = st.text;
    const btn = /** @type {HTMLButtonElement} */ (h('button', { class: 'btn btn-primary', type: 'submit' }, 'Tekshirish'));
    const hint = h('p', { id: 'msg-hint', class: 'hint' });
    const sync = () => {
      const t = ta.value;
      const empty = t.trim().length === 0;
      const tooLong = t.length > MAX_LENGTH;
      btn.disabled = empty || tooLong;
      hint.textContent = empty ? 'Tekshirish uchun xabar matnini kiriting yoki joylang.' : tooLong ? `Matn ${t.length} belgi. Chegara ${MAX_LENGTH} — keraklisini qoldiring.` : `${t.length} / ${MAX_LENGTH} belgi. Matn qurilmadan chiqmaydi.`;
    };
    ta.addEventListener('input', () => {
      st.text = ta.value;
      st.inputVersion++; // new text → old verdict is gone (M01.03)
      st.result = null; st.source = null;
      sync();
    });
    sync();
    const scanBtn = opt.env === 'extension'
      ? h('button', { class: 'btn btn-tile', id: 'scan-page', type: 'button', onclick: async () => {
        const p = await opt.scanner?.prepare();
        if (!p?.ok) { st.message = p?.reason || 'Skanerlash uchun ruxsat yo‘q.'; setView('scan', '.msg'); return; }
        st.scanDomain = p.domain || ''; st.message = ''; setView('scan');
      } }, icon('scan'), 'Skanerlash')
      : opt.app
        // Real app: paste only when the user presses the button (never read silently).
        ? h('button', { class: 'btn btn-tile', type: 'button', onclick: async () => {
          let t = '';
          try { t = await navigator.clipboard.readText(); } catch { /* permission denied or unsupported */ }
          if (t.trim()) { ta.value = t.slice(0, MAX_LENGTH + 1000); ta.dispatchEvent(new Event('input')); announce('Xabar joylandi. Endi “Tekshirish” ni bosing.'); }
          else announce('Buferda matn topilmadi. Xabarni maydonga joylang.');
          ta.focus();
        } }, icon('copy'), 'Xabarni joylash')
        : h('button', { class: 'btn btn-tile', type: 'button', onclick: () => { const t = opt.getSampleText?.() || ''; ta.value = t; st.text = t; runAnalysis(t); } }, icon('scan'), h('span', null, 'Namuna chatini olish', h('small', null, 'Faqat sun’iy yozishma')));
    return h('section', { class: 'view', 'aria-labelledby': 'entry-h' },
      h('h2', { id: 'entry-h' }, 'Xabarni tekshirish'),
      checker ? h('p', { class: 'hint' }, 'Xabarni joylang yoki galereyadan PNG, JPEG yoki WebP skrinshot tanlang.') : null,
      h('div', { class: checker ? 'stack' : 'tiles' },
        checker ? null : scanBtn,
        checker ? null : h('button', { class: 'btn btn-tile', type: 'button', onclick: () => setView('link', '#link-input') }, icon('link'), 'Havola kiritish'),
        h('button', { class: checker ? 'btn btn-secondary' : 'btn btn-tile', type: 'button', onclick: () => fileInput.click() }, icon('image'), checker ? 'Skrinshot tanlash' : 'Rasm tanlash'),
      ),
      h('form', { class: 'stack', onsubmit: (e) => { e.preventDefault(); if (!btn.disabled) runAnalysis(ta.value); } },
        h('label', { for: 'msg' }, 'Xabar matni'), ta, btn, hint),
      h('button', { class: 'btn btn-secondary', type: 'button', onclick: () => openOsint() }, icon('link'), 'E’lonni OSINT orqali tekshirish'),
      checker ? null : h('nav', { class: 'minor-links', 'aria-label': 'Qo‘shimcha' },
        h('button', { class: 'btn btn-link', type: 'button', onclick: (e) => showExamples(/** @type {HTMLElement} */ (e.currentTarget), ta) }, 'Boshqa misollar'),
        opt.app ? null : h('button', { class: 'btn btn-link', type: 'button', onclick: () => setView('history') }, 'Tarix'),
        opt.app ? null : h('button', { class: 'btn btn-link', type: 'button', onclick: () => setView('cards') }, 'Karta namunasi'),
      ),
    );
  }

  /** @param {HTMLElement} opener @param {HTMLTextAreaElement|null} ta */
  function showExamples(opener, ta) {
    const list = h('ul', { class: 'examples' }, ...EXAMPLES.map((ex) => h('li', null,
      h('button', { class: 'btn btn-secondary', type: 'button', onclick: () => { d.close(); if (ta) ta.value = ex.text; st.text = ex.text; st.kind = null; void runAnalysis(ex.text); } },
        h('strong', null, ex.label), h('span', { class: 'ex-text' }, ex.text)))));
    const d = openDialog('Boshqa misollar (sun’iy)', h('div', null, h('p', { class: 'hint' }, 'Barcha misollar sun’iy. Tanlangan matn qurilmada tekshiriladi.'), list), opener);
  }

  function headline(r) {
    if (r.paymentBeforeControl) return 'Pulni hozircha yubormang';
    if (r.urgentAdvance) return 'Shoshirib oldindan to‘lov so‘ralmoqda';
    return '';
  }

  function viewResult() {
    const r = st.result;
    if (!r || st.resultVersion !== st.inputVersion) return viewEntry();
    const s = STATUS[r.status];
    const parts = [];
    // MVP-040: the message analyser alone saw nothing, but the shared QuickScan (links, cards,
    // codes, brands) found risk. Never show "nothing found" next to a HIGH/CAUTION level.
    const ql = st.quick?.level;
    if (r.status === 'no_signals' && (ql === 'high' || ql === 'caution')) {
      parts.push(h('div', { class: `verdict tone-${ql === 'high' ? 'stop' : 'caution'}`, role: 'group', 'aria-labelledby': 'res-h', 'data-verdict': 'quickscan' },
        icon(ql === 'high' ? 'stop' : 'ask'),
        h('div', null,
          h('p', { class: 'verdict-label' }, ql === 'high' ? STATUS.risk.label : STATUS.need_info.label),
          h('h2', { id: 'res-h' }, ql === 'high' ? 'Pulni hozircha yubormang' : 'Avval aniqlik kiriting'),
          h('p', null, 'Xabardagi havola, karta, kod yoki so‘rovda xavf belgilari bor — ular pastda sanalgan.'))));
    } else parts.push(h('div', { class: `verdict tone-${s.tone}`, role: 'group', 'aria-labelledby': 'res-h' },
      icon(s.icon),
      h('div', null,
        h('p', { class: 'verdict-label' }, s.label),
        h('h2', { id: 'res-h' }, r.status === 'risk' ? headline(r) : r.status === 'need_info' ? 'Avval aniqlik kiriting' : r.status === 'no_signals' ? 'Belgi topilmadi' : r.error?.message || 'Qayta urinib ko‘ring'),
        r.status === 'risk' && r.paymentBeforeControl ? h('p', null, WHY.PAY_BEFORE_CONTROL) : null,
        r.status === 'risk' && !r.paymentBeforeControl ? h('p', null, 'Shoshirish va oldindan to‘lov talabi birga kelgan.') : null,
        r.status === 'need_info' ? h('p', null, NEED[/** @type {keyof typeof NEED} */ (r.notes[0])] || 'Kelishuv shartlari to‘liq emas.') : null,
        r.status === 'no_signals' ? h('p', null, 'Bu kafolat emas: faqat ikki belgi tekshirildi. Sotuvchi va kanal egaligi tasdiqlanmagan.') : null,
      )));
    if (r.status === 'error' || r.status === 'invalid_input') {
      parts.push(h('p', { class: 'msg' }, r.error?.message || ''));
      parts.push(h('button', { class: 'btn btn-primary', type: 'button', onclick: goEntry }, 'Matnni tuzatish'));
      return h('section', { class: 'view' }, ...parts);
    }
    if (st.quick) {
      const q = st.quick;
      parts.push(h('div', { class: `quick-level lv-${q.level}`, 'data-quick-level': q.level, 'data-quick-contract': q.contract },
        h('strong', null, LEVEL[/** @type {keyof typeof LEVEL} */ (q.level)] || q.level),
        h('span', null, ` · ${q.signals.length} ta belgi · qurilmada tekshirildi`),
        q.signals.length ? h('ul', { class: 'quick-signals' }, ...q.signals.map((/** @type {string} */ x) => x.split(':')[0])
          .filter((/** @type {string} */ id) => id in SIGNAL).map((/** @type {string} */ id) => h('li', { 'data-signal': id }, SIGNAL[/** @type {keyof typeof SIGNAL} */ (id)]))) : null));
    }
    // Order: verdict → one next step → evidence → details (independent review, P1).
    parts.push(h('div', { class: 'next-step' }, h('h3', null, 'Endi nima qilaman?'), primaryAction(r)));
    // original text with highlighted evidence
    // Card digits are masked on screen; masking keeps length, so evidence offsets stay valid.
    const cards = r.cards || [];
    const shownText = maskCards(st.text, cards);
    parts.push(h('h3', null, r.evidence.length ? 'Xabardagi belgilar' : 'Tekshirilgan matn'));
    parts.push(h('div', { class: 'original', 'aria-label': 'Asl matn, topilgan qismlar belgilangan' }, ...highlight(shownText, r.evidence)));
    if (r.evidence.length) {
      const shown = r.status === 'risk' && r.paymentBeforeControl ? WHY.PAY_BEFORE_CONTROL : '';
      parts.push(h('ul', { class: 'evidence' }, ...r.evidence.map((e) => {
        const why = WHY[/** @type {keyof typeof WHY} */ (e.ruleId)];
        return h('li', { class: `ev ev-${e.ruleId}` }, h('q', null, shownText.slice(e.start, e.end)), h('span', null, e.reason), why && why !== shown ? h('span', { class: 'ev-why' }, why) : null);
      })));
    }
    if (cards.length) parts.push(cardBlock(cards));
    if (r.reply) parts.push(h('button', { class: 'btn btn-secondary', type: 'button', onclick: () => setView('reply', '#reply-text') }, 'Javob matnini ko‘rish'));
    parts.push(h('button', { class: 'btn btn-secondary btn-explain', type: 'button', onclick: () => setView('explain') }, icon('scan'), 'Tahlil qanday ishladi'));
    if (st.source) parts.push(sourceBlock());
    else if (!checker && r.candidates.length && r.nextAction !== 'check_link') parts.push(h('button', { class: 'btn btn-secondary', type: 'button', onclick: () => setView('link', '#link-input') }, 'Matndagi havolani tekshirish'));
    parts.push(h('button', { class: 'btn btn-secondary', type: 'button', onclick: () => openOsint() }, icon('link'), 'E’lonni OSINT orqali tekshirish'));
    parts.push(h('div', { class: 'row' },
      h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => setView('entry', 'textarea') }, 'Tahrirlash'),
      h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => { st.text = ''; st.result = null; st.source = null; st.inputVersion++; goEntry(); announce('Matn va natija tozalandi.'); } }, 'Tozalash'),
    ));
    parts.push(h('p', { class: 'fineprint' }, `Qoidaga asoslangan lokal tahlil (${r.version}). Bu o‘qitilgan AI hukmi emas; xato bo‘lishi mumkin.`));
    return h('section', { class: 'view', 'aria-labelledby': 'res-h' }, ...parts);
  }

  function primaryAction(r) {
    const a = r.nextAction;
    if (checker && (a === 'enter_link' || a === 'check_link')) {
      return h('p', { class: 'msg' }, a === 'enter_link'
        ? 'Pul yuborishdan oldin kanal havolasini so‘rang va sotuvchining egaligini tasdiqlang.'
        : 'Pul yuborishdan oldin havolani va sotuvchining kanalga egaligini alohida tekshiring.');
    }
    if (a === 'enter_link') return h('button', { class: 'btn btn-primary', type: 'button', onclick: () => setView('link', '#link-input') }, icon('link'), NEXT.enter_link);
    if (a === 'check_link') {
      const c = r.candidates.filter((x) => x.kind !== 'handle');
      return h('button', { class: 'btn btn-primary', type: 'button', onclick: () => (c.length === 1 ? checkSource(c[0]) : setView('link', '#link-input')) }, icon('link'), NEXT.check_link);
    }
    if (a === 'ask_seller' || a === 'clarify') return h('button', { class: 'btn btn-primary', type: 'button', onclick: () => setView('reply', '#reply-text') }, icon('copy'), NEXT[a]);
    return h('button', { class: 'btn btn-primary', type: 'button', onclick: () => { st.text = ''; st.inputVersion++; goEntry(); } }, NEXT.none);
  }

  function sourceBlock() {
    const s = st.source;
    const c = s.candidate;
    if (s.status === 'checking') {
      return h('section', { class: 'source-block', 'aria-busy': 'true' }, h('h3', { tabindex: '-1' }, 'Manba tekshirilmoqda…'), h('p', null, `${c.display} lokal namunada solishtirilmoqda.`),
        h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => { st.sourceAbort?.abort(); } }, 'Bekor qilish'));
    }
    const found = s.status === 'sample_match';
    const isTelegram = c.kind === 'telegram_public';
    return h('section', { class: `source-block tone-${found ? 'neutral' : s.status === 'timeout' || s.status === 'error' ? 'caution' : 'neutral'}` },
      h('h3', { tabindex: '-1' }, SOURCE[/** @type {'unknown'} */ (s.status)] || s.status),
      found && isTelegram ? h('p', { class: 'strong-line' }, icon('warn'), 'Sotuvchining egaligi tekshirilmagan') : null,
      h('dl', { class: 'facts' },
        h('dt', null, 'Manba'), h('dd', null, 'CHECK-OUT lokal namuna katalogi (jonli emas)'),
        h('dt', null, 'Solishtirilgan qiymat'), h('dd', { class: 'wrap' }, s.compared || c.display),
        s.entry ? [h('dt', null, 'Topilgan'), h('dd', { class: 'wrap' }, `${s.entry.title}${s.entry.channelId ? ' · ID ' + s.entry.channelId : ''}`)] : null,
        s.observedAt ? [h('dt', null, 'Kuzatilgan vaqt'), h('dd', null, `${tashkent(s.observedAt, true)} (Toshkent) · namuna nusxasi`)] : null,
        h('dt', null, 'Cheklov'), h('dd', null, s.note),
      ),
      c.hadQuery ? h('p', { class: 'hint' }, 'Havoladagi so‘rov (?…) va #… qismi olib tashlandi va hech qayerga yuborilmadi.') : null,
      s.status === 'timeout' || s.status === 'error' ? h('button', { class: 'btn btn-secondary', type: 'button', onclick: () => { st.simulateOutage = false; void checkSource(c); } }, 'Qayta urinish') : null,
      found && isTelegram && opt.openDeal ? h('button', { class: 'btn btn-primary', type: 'button', onclick: () => opt.openDeal?.() }, 'Sinov bitimini ko‘rish') : null,
    );
  }

  function viewLink() {
    const input = /** @type {HTMLInputElement} */ (h('input', { id: 'link-input', type: 'text', inputmode: 'url', autocomplete: 'off', spellcheck: 'false', placeholder: 't.me/checkout_demo_sample' }));
    const go = /** @type {HTMLButtonElement} */ (h('button', { class: 'btn btn-primary', type: 'submit', disabled: true }, 'Tekshirish'));
    const out = h('div', { class: 'stack' });
    const fromText = (st.result?.candidates || []).filter((c) => c.kind !== 'handle');
    if (fromText.length && !input.value) input.value = fromText.length === 1 ? fromText[0].raw : '';
    input.addEventListener('input', () => { go.disabled = input.value.trim() === ''; });
    go.disabled = input.value.trim() === '';
    const choose = (cands) => {
      if (cands.length === 1) { void checkSource(cands[0]); return; }
      // several candidates: user must choose (M05.05) — nothing preselected
      const name = `cand-${Date.now()}`;
      const radios = cands.map((c, i) => h('label', { class: 'radio' }, h('input', { type: 'radio', name, value: String(i) }), h('span', { class: 'wrap' }, `${c.display}${c.kind === 'telegram_invite' ? ' — shaxsiy, uzatilmaydi' : ''}`)));
      const ok = /** @type {HTMLButtonElement} */ (h('button', { class: 'btn btn-primary', type: 'button', disabled: true }, 'Tanlanganini tekshirish'));
      radios.forEach((r) => r.querySelector('input')?.addEventListener('change', () => { ok.disabled = false; }));
      ok.addEventListener('click', () => { const sel = /** @type {HTMLInputElement|null} */ (out.querySelector(`input[name="${name}"]:checked`)); if (sel) void checkSource(cands[Number(sel.value)]); });
      out.replaceChildren(h('fieldset', null, h('legend', null, 'Bir nechta manzil topildi. Bittasini tanlang:'), ...radios), ok);
      /** @type {HTMLElement|null} */ (out.querySelector('input'))?.focus();
    };
    return h('section', { class: 'view', 'aria-labelledby': 'link-h' },
      h('h2', { id: 'link-h' }, 'Kanalni aniqlang'),
      h('p', null, 'Manzil faqat qurilmadagi namuna katalogi bilan solishtiriladi. Sayt ochilmaydi, yo‘naltirishga ergashilmaydi.'),
      h('form', { class: 'stack', onsubmit: (e) => {
        e.preventDefault();
        const cands = findCandidates(input.value).filter((c) => c.kind !== 'handle' || true);
        if (!cands.length) { out.replaceChildren(h('p', { class: 'msg', role: 'alert' }, 'Havola yoki @nom topilmadi. Masalan: t.me/kanal_nomi yoki shop.example')); return; }
        const rejected = cands.filter((c) => c.kind === 'rejected');
        if (rejected.length && rejected.length === cands.length) { void checkSource(rejected[0]); return; }
        choose(cands.filter((c) => c.kind !== 'rejected'));
      } },
      h('label', { for: 'link-input' }, 'Kanal yoki sayt manzili'), input, go,
      sp ? null : h('label', { class: 'check' }, (() => { const cb = /** @type {HTMLInputElement} */ (h('input', { type: 'checkbox' })); cb.checked = st.simulateOutage; cb.addEventListener('change', () => { st.simulateOutage = cb.checked; }); return cb; })(), 'Demo: manba uzilishini ko‘rsatish')),
      out,
      h('button', { class: 'btn btn-secondary', type: 'button', onclick: () => openOsint(input.value) }, icon('link'), 'E’lonni OSINT orqali tekshirish'),
      h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => setView(st.result ? 'result' : 'entry') }, icon('back'), 'Orqaga'),
    );
  }

  function viewReply() {
    const reply = st.result?.reply || '';
    const ta = /** @type {HTMLTextAreaElement} */ (h('textarea', { id: 'reply-text', rows: '4', readonly: true }));
    ta.value = reply;
    const msg = h('p', { class: 'hint', role: 'status' }, st.copyState);
    return h('section', { class: 'view', 'aria-labelledby': 'reply-h' },
      h('h2', { id: 'reply-h' }, 'Sotuvchiga javob qoralamasi'),
      h('p', null, 'Shablondan tuzilgan. Ism, telefon, havola yoki asl chat qo‘shilmagan. Hech kimga avtomatik yuborilmaydi.'),
      h('label', { for: 'reply-text' }, 'Javob matni'), ta,
      h('button', { class: 'btn btn-primary', type: 'button', onclick: async () => {
        try {
          if (!navigator.clipboard?.writeText) throw new Error('no clipboard');
          await navigator.clipboard.writeText(reply);
          st.copyState = 'Nusxalandi. Uni o‘zingiz yuborasiz.';
        } catch {
          ta.focus(); ta.select();
          st.copyState = 'Nusxalab bo‘lmadi. Matn belgilandi — Ctrl+C (yoki uzoq bosib “Nusxa olish”).';
        }
        msg.textContent = st.copyState; announce(st.copyState);
      } }, icon('copy'), 'Javobni nusxalash'),
      msg,
      h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => setView('result') }, icon('back'), 'Natijaga qaytish'),
    );
  }

  function viewScan() {
    if (sp) return viewScanSp();
    if (st.message) {
      return h('section', { class: 'view' }, h('h2', null, 'Skanerlab bo‘lmadi'), h('p', { class: 'msg', role: 'alert' }, st.message),
        h('p', null, 'Kengaytma ikonkasini shu tabda qayta bosing yoki matnni qo‘lda joylang.'),
        h('button', { class: 'btn btn-primary', type: 'button', onclick: goEntry }, 'Matnni qo‘lda kiritish'));
    }
    return h('section', { class: 'view', 'aria-labelledby': 'scan-h' },
      h('h2', { id: 'scan-h' }, 'Ko‘rinadigan qismni olish'),
      h('dl', { class: 'facts' }, h('dt', null, 'Sahifa'), h('dd', { class: 'wrap' }, st.scanDomain), h('dt', null, 'Nima olinadi'), h('dd', null, 'Faqat hozir ekranda ko‘rinib turgan qism, bir marta.'), h('dt', null, 'Ishlov'), h('dd', null, 'Rasm va matn qurilmada qoladi.')),
      h('p', { class: 'hint' }, 'Tab, oyna yoki sahifa o‘zgarsa skan bekor qilinadi.'),
      h('button', { class: 'btn btn-primary', type: 'button', onclick: async () => {
        const r = await opt.scanner?.capture();
        if (!r?.ok || !r.dataUrl) { st.message = r?.reason || 'Skan bekor qilindi.'; setView('scan', '.msg'); return; }
        const blob = await (await fetch(r.dataUrl)).blob();
        await takeImage(blob, 'scan');
      } }, 'Davom etish'),
      h('button', { class: 'btn btn-secondary', type: 'button', onclick: () => { opt.scanner?.cancel(); goEntry(); } }, 'Bekor qilish'),
    );
  }

  function viewImage() {
    const parts = [h('h2', { id: 'img-h' }, 'Rasmdan matn')];
    if (st.message) parts.push(h('p', { class: 'msg', role: 'alert' }, st.message));
    const fileInput = /** @type {HTMLInputElement} */ (h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', class: 'sr-only', tabindex: '-1' }));
    fileInput.addEventListener('change', () => { const f = fileInput.files?.[0]; fileInput.value = ''; if (f) void takeImage(f); });
    parts.push(fileInput);
    if (st.image && !st.ocrOut) {
      const cv = /** @type {HTMLCanvasElement} */ (h('canvas', { class: 'preview', 'aria-label': 'Tanlangan rasm. Kerakli qismni barmoq yoki sichqoncha bilan belgilang.' }));
      const dispW = Math.min(352, st.image.w, 600 * st.image.w / st.image.h);
      const k = dispW / st.image.w;
      cv.width = Math.max(1, Math.round(st.image.w * k)); cv.height = Math.max(1, Math.round(st.image.h * k));
      const g = /** @type {CanvasRenderingContext2D} */ (cv.getContext('2d'));
      const draw = () => {
        g.clearRect(0, 0, cv.width, cv.height);
        g.drawImage(st.image.bitmap, 0, 0, cv.width, cv.height);
        const s = st.image.sel;
        g.fillStyle = 'rgba(0,0,0,0.45)';
        g.fillRect(0, 0, cv.width, cv.height);
        g.drawImage(st.image.bitmap, s.x, s.y, s.w, s.h, s.x * k, s.y * k, s.w * k, s.h * k);
        g.strokeStyle = '#1C6FD1'; g.lineWidth = 2; g.strokeRect(s.x * k, s.y * k, s.w * k, s.h * k);
      };
      draw();
      let start = null;
      const point = (/** @type {PointerEvent} */ e) => {
        const rect = cv.getBoundingClientRect();
        return { x: (e.clientX - rect.left) * cv.width / rect.width, y: (e.clientY - rect.top) * cv.height / rect.height };
      };
      cv.addEventListener('pointerdown', (e) => { start = point(e); cv.setPointerCapture(e.pointerId); });
      cv.addEventListener('pointermove', (e) => {
        if (!start) return;
        const { x, y } = point(e);
        const x0 = Math.max(0, Math.min(start.x, x)), y0 = Math.max(0, Math.min(start.y, y));
        const x1 = Math.min(cv.width, Math.max(start.x, x)), y1 = Math.min(cv.height, Math.max(start.y, y));
        if (x1 - x0 > 8 && y1 - y0 > 8) { st.image.sel = { x: Math.round(x0 / k), y: Math.round(y0 / k), w: Math.round((x1 - x0) / k), h: Math.round((y1 - y0) / k) }; draw(); }
      });
      cv.addEventListener('lostpointercapture', () => { start = null; });
      parts.push(h('p', { class: 'hint' }, 'Butun rasm yoki belgilangan qism o‘qiladi. Qism tanlash uchun rasm ustida barmog‘ingizni suring.'), cv,
        h('div', { class: 'row' }, h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => { st.image.sel = { x: 0, y: 0, w: st.image.w, h: st.image.h }; draw(); } }, 'Butun rasm')));
      if (st.ocrBusy) {
        parts.push(h('label', { for: 'ocr-prog' }, 'Qurilmada o‘qilmoqda…'), h('progress', { id: 'ocr-prog', max: '100', value: String(Math.round(st.ocrProgress * 100)) }),
          h('button', { class: 'btn btn-secondary', type: 'button', onclick: async () => { await ocr.dispose(); st.ocrBusy = false; st.message = 'O‘qish bekor qilindi.'; setView('image', '.msg'); } }, 'Bekor qilish'));
      } else {
        parts.push(h('button', { class: 'btn btn-primary', type: 'button', onclick: () => void startOcr() }, 'Matnni o‘qish (OCR)'));
      }
    }
    if (st.ocrOut) {
      const o = st.ocrOut;
      parts.push(h('h3', null, 'OCR asl natijasi'), h('pre', { class: 'raw' }, o.raw || '(matn aniqlanmadi)'));
      const ta = /** @type {HTMLTextAreaElement} */ (h('textarea', { id: 'ocr-edit', rows: '5' }));
      ta.value = o.edited;
      const list = h('div', { class: 'stack' });
      const go = /** @type {HTMLButtonElement} */ (h('button', { class: 'btn btn-primary', type: 'button' }, 'Tasdiqlash va tahlil qilish'));
      const refresh = () => {
        const flags = flagTokens(ta.value, ta.value === o.raw ? o.words : []);
        o.confirmed = new Set([...o.confirmed].filter((t) => flags.some((f) => f.token === t)));
        list.replaceChildren(flags.length ? h('p', { class: 'hint' }, 'Son, foiz, @nom va havolani rasmdagi bilan solishtirib, belgilang:') : h('p', { class: 'hint' }, 'Tasdiqlanadigan son yoki nom yo‘q.'),
          ...flags.map((f) => { const cb = /** @type {HTMLInputElement} */ (h('input', { type: 'checkbox' })); cb.checked = o.confirmed.has(f.token); cb.addEventListener('change', () => { if (cb.checked) o.confirmed.add(f.token); else o.confirmed.delete(f.token); upd(); }); return h('label', { class: 'check' }, cb, h('span', null, 'To‘g‘ri: ', h('code', null, f.token), ` (${f.why})`)); }));
        const upd = () => { go.disabled = ta.value.trim() === '' || flags.some((f) => !o.confirmed.has(f.token)); };
        upd();
      };
      ta.addEventListener('input', () => { o.edited = ta.value; refresh(); });
      refresh();
      go.addEventListener('click', () => { const t = ta.value; const from = st.image?.source === 'scan' ? 'scan' : 'ocr'; st.kind = null; void cleanupImage().then(() => runAnalysis(t, from)); });
      parts.push(h('label', { for: 'ocr-edit' }, 'Tahrir qilinadigan matn (tahlilga shu ketadi)'), ta, list, go,
        h('p', { class: 'hint' }, `OCR ishonchi: ${Math.round(o.confidence)}%. Matnni skrinshot bilan solishtiring.`));
    }
    parts.push(h('div', { class: 'row' },
      h('button', { class: 'btn btn-secondary', type: 'button', onclick: () => fileInput.click() }, 'Boshqa rasm'),
      h('button', { class: 'btn btn-ghost', type: 'button', onclick: goEntry }, 'Matnni qo‘lda kiritish')));
    return h('section', { class: 'view', 'aria-labelledby': 'img-h' }, ...parts);
  }

  function viewHistory() {
    const hst = readHistory(store);
    const cb = /** @type {HTMLInputElement} */ (h('input', { type: 'checkbox', id: 'hist-on' }));
    cb.checked = hst.enabled;
    cb.addEventListener('change', () => { setHistoryEnabled(store, cb.checked); render(); /** @type {HTMLElement|null} */ (body.querySelector('#hist-on'))?.focus(); announce(cb.checked ? 'Tarix yoqildi' : 'Tarix o‘chirildi va tozalandi'); });
    return h('section', { class: 'view', 'aria-labelledby': 'hist-h' },
      h('h2', { id: 'hist-h' }, 'Tekshiruv tarixi'),
      h('label', { class: 'check' }, cb, 'Tarixni shu qurilmada saqlash (faqat vaqt va natija turi)'),
      h('p', { class: 'hint' }, 'Xabar matni, rasm, havola va ID saqlanmaydi. Ko‘pi bilan 20 yozuv, 7 kun.'),
      hst.items.length ? h('ol', { class: 'history' }, ...hst.items.slice().reverse().map((i) => h('li', null, `${tashkent(new Date(i.at).toISOString(), true)} — ${STATUS[/** @type {'risk'} */ (i.type)]?.label || i.type}`))) : h('p', null, hst.enabled ? 'Hozircha yozuv yo‘q.' : 'Tarix o‘chiq.'),
      h('button', { class: 'btn btn-secondary', type: 'button', onclick: () => { clearHistory(store); render(); announce('Tarix tozalandi'); } }, 'Tarixni tozalash'),
      sp ? null : h('p', { class: 'hint' }, 'Tarixni tozalash sinov bitimlarini o‘chirmaydi: ular lokal serverda alohida, 24 soatlik demo muddati bilan saqlanadi va “Qayta boshlash” bilan tozalanadi.'),
      h('button', { class: 'btn btn-ghost', type: 'button', onclick: goEntry }, icon('back'), 'Orqaga'),
    );
  }

  /**
   * Step-by-step trace of how the local analyser reached the verdict.
   * Everything shown is derived from the result already computed on this device.
   */
  function viewExplain() {
    const r = st.result;
    if (!r) return viewEntry();
    const text = st.text;
    const cyr = /[\u0400-\u04FF]/.test(text);
    const lat = /[A-Za-z]/.test(text);
    const sentences = text.split(/[.!?\n]+/).filter((x) => x.trim()).length;
    const byRule = (id) => r.evidence.filter((e) => e.ruleId === id);
    const shown = maskCards(text, r.cards || []);
    const quotes = (list) => list.length ? h('span', { class: 'xp-quotes' }, ...list.map((e) => h('q', null, shown.slice(e.start, e.end)))) : null;
    const signal = (label, on, list, why) => h('li', { class: `xp-signal ${on ? 'on' : 'off'}` },
      h('span', { class: 'xp-mark', 'aria-hidden': 'true' }, on ? '!' : '–'),
      h('span', null, h('strong', null, label), h('small', null, on ? why : 'Topilmadi'), quotes(list)));
    const steps = [
      ['Matnni o‘qish', `${text.length} belgi · ${cyr && lat ? 'lotin va kirill' : cyr ? 'kirill' : 'lotin'} yozuvi bir xil ko‘rinishga keltirildi`],
      ['Gaplarga ajratish', `${sentences} ta gap. Havolalar va @nomlar buyruq sifatida o‘qilmaydi`],
      ['Karta raqamlari', (r.cards || []).length ? `${r.cards.length} ta karta raqami topildi: tizim prefiksdan, to‘g‘riligi Luhn nazorat raqamidan aniqlandi. Raqam summa deb o‘qilmaydi` : 'Karta raqami topilmadi'],
      ['Belgilarni tekshirish', h('ul', { class: 'xp-signals' },
        signal('Shoshirish', byRule('URGENCY').length > 0, byRule('URGENCY'), WHY.URGENCY),
        signal('Oldindan to‘lov talabi', byRule('ADVANCE_DEMAND').length > 0, byRule('ADVANCE_DEMAND'), WHY.ADVANCE_DEMAND),
        signal('Pul egalikdan oldin', !!r.paymentBeforeControl, byRule('PAY_BEFORE_CONTROL'), WHY.PAY_BEFORE_CONTROL))],
      ['Inkor va savollarni ajratish', '“avans kerak emas”, “avans shartmi?” kabi gaplar talab deb hisoblanmaydi'],
      ['Xulosa', `${STATUS[r.status].label}${r.status === 'risk' ? ': ' + headline(r) : ''}`],
    ];
    return h('section', { class: 'view explain', 'aria-labelledby': 'xp-h' },
      h('h2', { id: 'xp-h' }, 'Tahlil qanday ishladi'),
      h('p', { class: 'hint' }, 'Hammasi shu qurilmada, internetsiz bajarildi.'),
      h('ol', { class: 'xp-steps' }, ...steps.map(([title, detail], i) =>
        h('li', { class: 'xp-step' },
          h('span', { class: 'xp-num', 'aria-hidden': 'true' }, String(i + 1)),
          h('div', null, h('strong', null, title), typeof detail === 'string' ? h('p', null, detail) : detail)))),
      h('p', { class: 'fineprint' }, `Model: ${ANALYSIS_VERSION}. Qo‘lda yozilgan, tushuntiriladigan qoidalar; neyron tarmoq (AI) ishlatilmagan.`),
      h('button', { class: 'btn btn-primary', type: 'button', onclick: () => setView('result') }, icon('back'), 'Natijaga qaytish'),
    );
  }

  function viewCards() {
    const out = h('div', { role: 'status', class: 'stack' });
    const show = (k) => {
      out.replaceChildren(k === 'A'
        ? h('div', { class: 'verdict tone-caution' }, icon('warn'), h('div', null, h('p', { class: 'verdict-label' }, 'DEMO-A · Sun’iy ogohlantirish'), h('p', null, 'Bu sun’iy namuna. Haqiqiy karta ro‘yxati yoki reyestr tekshirilmaydi.')))
        : h('div', { class: 'verdict tone-neutral' }, icon('info'), h('div', null, h('p', { class: 'verdict-label' }, 'DEMO-B · Ma’lumot yo‘q'), h('p', null, 'Ma’lumot yo‘qligi xavfsizlik kafolati emas.'))));
    };
    return h('section', { class: 'view', 'aria-labelledby': 'cards-h' },
      h('h2', { id: 'cards-h' }, 'Karta namunasi'),
      h('p', null, 'Faqat ikkita sun’iy namuna. Karta raqami kiritiladigan maydon yo‘q va bo‘lmaydi.'),
      h('div', { class: 'row' },
        h('button', { class: 'btn btn-secondary', type: 'button', onclick: () => show('A') }, 'DEMO-A'),
        h('button', { class: 'btn btn-secondary', type: 'button', onclick: () => show('B') }, 'DEMO-B')),
      out,
      h('button', { class: 'btn btn-ghost', type: 'button', onclick: goEntry }, icon('back'), 'Orqaga'),
    );
  }

  // ======================================================== Chrome side panel (1.1.0)
  // Verdict first: Summary → safe next step → the one phrase that caused it. Evidence and
  // details fold below. Nothing here reads the page, the clipboard or the network.

  const SP_RANK = { unknown: 0, low: 1, caution: 2, high: 3 };

  /** Few words, no link, no card: a "no signal" answer would overstate what was checked. */
  function spInsufficient() {
    const r = /** @type {NonNullable<typeof st.result>} */ (st.result);
    if (r.status !== 'no_signals' || (r.cards || []).length) return false;
    if (st.basis === 'link') return !r.candidates.length;
    return st.text.trim().split(/\s+/).length < 6 && !r.candidates.length;
  }

  /** Display level: the stricter of the rule verdict and QuickScan. Never lowered by either. */
  function spLevel() {
    const r = /** @type {NonNullable<typeof st.result>} */ (st.result);
    const fromRules = r.status === 'risk' ? 'high' : r.status === 'need_info' ? 'caution' : 'low';
    const q = st.quick?.level;
    let lv = q && q in SP_RANK && SP_RANK[/** @type {'low'} */ (q)] > SP_RANK[fromRules] ? q : fromRules;
    if (lv === 'low' && (q === 'unknown' || spInsufficient())) lv = 'unknown';
    return /** @type {'high'|'caution'|'low'|'unknown'} */ (lv);
  }

  const SP_COPY = /** @type {const} */ ({
    high: { label: 'Yuqori xavf', icon: 'stop' },
    caution: { label: 'Ehtiyot bo‘ling', icon: 'warn' },
    low: { label: 'Xavf belgisi aniqlanmadi', icon: 'info' },
    unknown: { label: 'Ma’lumot yetarli emas', icon: 'ask' },
  });
  const spSignals = () => /** @type {string[]} */ ((st.quick?.signals || []).map((/** @type {string} */ x) => x.split(':')[0]));

  /** @param {'high'|'caution'|'low'|'unknown'} lv */
  function spHeadline(lv) {
    const s = spSignals();
    if (lv === 'high' || lv === 'caution') {
      if (s.includes('msg_secret_code')) return 'Kodni hech kimga aytmang.';
      if (s.includes('msg_bad_link') || s.includes('msg_brand_mismatch')) return 'Havolani ochmang va karta ma’lumotini kiritmang.';
      return lv === 'high' ? 'Hozircha pul yubormang.' : 'Pul yuborishdan oldin aniqlik kiriting.';
    }
    if (lv === 'low') return st.basis === 'link' ? 'Bu sayt yoki kanal ishonchli degani emas.' : 'Bu sotuvchi ishonchli degani emas.';
    return 'Xulosa qilish uchun ma’lumot kam.';
  }

  /** One safe next step, in plain words. @param {'high'|'caution'|'low'|'unknown'} lv */
  function spStep(lv) {
    const r = /** @type {NonNullable<typeof st.result>} */ (st.result);
    const s = spSignals();
    if (s.includes('msg_secret_code')) return 'SMS yoki bank kodini so‘ragan odamga bermang: bu kod hisobingizga kirish kaliti.';
    if (lv !== 'low' && lv !== 'unknown' && (s.includes('msg_bad_link') || s.includes('msg_brand_mismatch'))) return 'Saytga faqat rasmiy ilova yoki o‘zingiz yozgan manzil orqali kiring.';
    if (r.paymentBeforeControl) return 'Avval kanal egaligi (creator) sizga o‘tsin, keyin to‘lang.';
    if (r.urgentAdvance) return 'Shoshilmang: tovarni ko‘rmasdan oldindan to‘lamang.';
    if ((r.cards || []).length) return 'To‘lashdan oldin bank ilovasida karta egasining ismini sotuvchi aytgan ism bilan solishtiring.';
    if (r.status === 'need_info') return 'Sotuvchidan to‘lov va egalik tartibini yozma so‘rang.';
    if (lv === 'high' || lv === 'caution') return 'Pastdagi dalillarni o‘qing va shartlar aniq bo‘lmaguncha to‘lamang.';
    if (lv === 'unknown') return st.basis === 'link' ? 'Sotuvchining xabarini ham joylab tekshiring.' : 'Sotuvchining to‘liq xabarini yoki kanal havolasini joylang.';
    return 'Tovarni ko‘rmasdan yoki egalikni olmasdan oldindan pul yubormang.';
  }

  const SP_BASIS = /** @type {const} */ ({
    message: { checked: 'Tekshirilgan xabar', badge: 'Xabar matni', how: 'Xabar matni: shoshirish, oldindan to‘lov, pul egalikdan oldin so‘ralishi kabi iboralar, karta raqami, havola va kod so‘rovi qoidalar bo‘yicha tekshirildi.' },
    link: { checked: 'Tekshirilgan havola', badge: 'Havola', how: 'Havola: manzil tuzilishi va brend mosligi qoidalari hamda CHECK-OUT lokal namuna katalogi. Sayt ochilmaydi, yo‘naltirishga ergashilmaydi.' },
    ocr: { checked: 'Rasmdan o‘qilgan matn', badge: 'Rasm (OCR)', how: 'Rasm: shu qurilmada OCR bilan o‘qilgan va siz tasdiqlagan matn tekshirildi. Rasm saqlanmaydi.' },
    scan: { checked: 'Sahifadan o‘qilgan matn', badge: 'Sahifa tasviri (OCR)', how: 'Sahifa: ko‘rinib turgan qism tasviri shu qurilmada OCR bilan o‘qildi; siz tasdiqlagan matn tekshirildi. Tasvir saqlanmaydi.' },
  });

  function refreshGrant() {
    if (!body.querySelector('#scan-state') || !opt.scanner?.state) return;
    void opt.scanner.state().then((s) => {
      const el = /** @type {HTMLElement|null} */ (body.querySelector('#scan-state'));
      if (!el) return;
      el.textContent = s?.ok ? `Ko‘rinib turgan qism · ${s.domain}`
        : s?.code === 'not_scannable' ? 'Bu sahifada ishlamaydi (ichki sahifa)'
          : 'Avval sahifada CHECK-OUT belgisini bosing';
      el.closest('button')?.setAttribute('data-ready', String(!!s?.ok));
    }, () => {});
  }

  function viewEntrySp() {
    const ta = /** @type {HTMLTextAreaElement} */ (h('textarea', { id: 'msg', rows: '4', maxlength: String(MAX_LENGTH + 1000), placeholder: 'Sotuvchi xabarini yoki havolani shu yerga joylang', 'aria-describedby': 'msg-hint' }));
    ta.value = st.text;
    const btn = /** @type {HTMLButtonElement} */ (h('button', { class: 'btn btn-primary sp-run', type: 'submit' }, 'Tekshirish'));
    const hint = h('p', { id: 'msg-hint', class: 'hint' });
    const clear = /** @type {HTMLButtonElement} */ (h('button', { class: 'sp-clear', type: 'button', 'aria-label': 'Maydonni tozalash', onclick: () => {
      ta.value = ''; st.kind = null; ta.dispatchEvent(new Event('input')); ta.focus(); announce('Maydon tozalandi.');
    } }, icon('close')));
    const kindNote = h('span', { class: 'sp-kind-note', id: 'kind-note' });
    const radios = /** @type {const} */ (['message', 'link']).map((k) => {
      const r = /** @type {HTMLInputElement} */ (h('input', { type: 'radio', name: 'sp-kind', value: k, class: 'sp-seg-input', 'aria-describedby': 'kind-note' }));
      r.addEventListener('change', () => { st.kind = k; sync(); });
      return h('label', { class: 'sp-seg' }, r, h('span', null, k === 'message' ? 'Xabar' : 'Havola'));
    });
    const kindBox = h('fieldset', { class: 'sp-kind' }, h('legend', null, 'Turi'), h('div', { class: 'sp-segs' }, ...radios), kindNote);
    const chosen = () => {
      const det = spDetect(ta.value);
      return st.kind || (det === 'message' || det === 'link' ? det : null);
    };
    const sync = () => {
      const t = ta.value;
      const empty = t.trim().length === 0;
      const tooLong = t.length > MAX_LENGTH;
      const det = spDetect(t);
      const kind = chosen();
      for (const l of radios) { const r = /** @type {HTMLInputElement} */ (l.querySelector('input')); r.checked = r.value === kind; }
      kindBox.hidden = empty;
      kindNote.textContent = empty ? '' : st.kind ? 'Siz tanladingiz' : det === 'unsure' ? 'Turini tanlang: xabarmi yoki havola?' : 'Avtomatik aniqlandi';
      kindBox.classList.toggle('need', !empty && !kind);
      clear.hidden = empty;
      btn.disabled = empty || tooLong || !kind;
      hint.textContent = empty ? 'Xabar matnini yoki bitta havolani joylang.' : tooLong ? `Matn ${t.length} belgi. Chegara ${MAX_LENGTH} — keraklisini qoldiring.` : !kind ? 'Tekshirishdan oldin turini tanlang.' : `${t.length} / ${MAX_LENGTH} belgi · matn qurilmadan chiqmaydi`;
    };
    ta.addEventListener('input', () => {
      st.text = ta.value;
      st.inputVersion++; // new text → old verdict is gone (M01.03)
      st.result = null; st.source = null;
      if (!ta.value.trim()) st.kind = null;
      sync();
    });
    sync();
    const scanBtn = h('button', { class: 'btn sp-alt', id: 'scan-page', type: 'button', 'aria-describedby': 'scan-state', onclick: async () => {
      const p = await opt.scanner?.prepare();
      if (!p?.ok) { st.message = p?.reason || 'Sahifani tekshirish uchun ruxsat yo‘q.'; setView('scan', '.msg'); announce(st.message); return; }
      st.scanDomain = p.domain || ''; st.message = ''; setView('scan', 'h2');
    } }, icon('scan'), h('span', { class: 'sp-alt-text' }, h('strong', null, 'Sahifani tekshirish'), h('small', { id: 'scan-state' }, 'Joriy oynada ko‘rinib turgan qism')));
    const imgBtn = h('button', { class: 'btn sp-alt', type: 'button', 'aria-describedby': 'img-state', onclick: () => fileInput.click() },
      icon('image'), h('span', { class: 'sp-alt-text' }, h('strong', null, 'Skrinshot tanlash'), h('small', { id: 'img-state' }, 'PNG, JPEG, WebP · qurilmada o‘qiladi')));
    queueMicrotask(refreshGrant);
    return h('section', { class: 'view sp-entry', 'aria-labelledby': 'entry-h' },
      h('h2', { id: 'entry-h', class: 'sr-only' }, 'Xabar yoki havolani tekshirish'),
      h('form', { class: 'stack sp-form', onsubmit: (e) => { e.preventDefault(); const k = chosen(); if (!btn.disabled && k) void runAnalysis(ta.value, k, btn); } },
        h('label', { for: 'msg', class: 'sp-label' }, 'Xabar yoki havola'),
        h('div', { class: 'sp-field' }, ta, clear),
        kindBox, btn, hint),
      h('div', { class: 'sp-alts', role: 'group', 'aria-label': 'Boshqa usullar' }, scanBtn, imgBtn),
      h('p', { class: 'fineprint sp-fine' }, icon('shield'), 'Tahlil shu qurilmada bajariladi. Matn va rasm hech qayerga yuborilmaydi. Sinov versiyasi.'),
    );
  }

  /** Text shown on screen: card digits masked (masking keeps offsets valid). */
  const spShown = () => maskCards(st.text, st.result?.cards || []);

  /** The one piece of evidence that matters most. */
  function spKeyEvidence() {
    const r = /** @type {NonNullable<typeof st.result>} */ (st.result);
    const shown = spShown();
    const e = r.evidence.find((x) => x.ruleId === 'PAY_BEFORE_CONTROL') || r.evidence[0];
    if (e) return { quote: shown.slice(e.start, e.end), why: WHY[/** @type {keyof typeof WHY} */ (e.ruleId)] || e.reason };
    const s = spSignals().find((id) => id in SIGNAL);
    if (s) {
      const links = st.quick?.links || [];
      return { quote: s === 'msg_bad_link' && links[0] ? links[0] : '', why: SIGNAL[/** @type {keyof typeof SIGNAL} */ (s)] };
    }
    return null;
  }

  function spMeter(/** @type {number} */ score, /** @type {string} */ lv) {
    const num = h('span', { class: 'sp-meter-num' }, '0');
    const fill = h('i', { class: 'sp-meter-fill' });
    const el = h('div', { class: `sp-meter lv-${lv}`, role: 'img', 'aria-label': `Xavf indikatori ${score} / 100` },
      h('span', { class: 'sp-meter-k', 'aria-hidden': 'true' }, 'Xavf indikatori'),
      h('span', { class: 'sp-meter-bar', 'aria-hidden': 'true' }, fill),
      h('span', { class: 'sp-meter-v', 'aria-hidden': 'true' }, num, h('small', null, '/100')));
    // Number and bar move from one value, so they can never disagree.
    const set = (/** @type {number} */ v) => { num.textContent = String(Math.round(v)); fill.style.transform = `scaleX(${v / 100})`; };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !score) set(score);
    else {
      set(0);
      const t0 = performance.now();
      const step = (/** @type {number} */ now) => { const k = Math.min(1, (now - t0) / 500); set(score * (1 - (1 - k) ** 3)); if (k < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    }
    return el;
  }

  function viewResultSp() {
    const r = st.result;
    if (!r || st.resultVersion !== st.inputVersion) return viewEntrySp();
    const basis = SP_BASIS[st.basis];
    const shown = spShown();
    const snippet = shown.replace(/\s+/g, ' ').trim();
    const checked = h('div', { class: 'sp-checked' },
      h('span', { class: 'sp-checked-text' }, h('small', null, basis.checked), h('span', { class: 'sp-snippet' }, snippet.length > 90 ? snippet.slice(0, 89) + '…' : snippet)),
      h('button', { class: 'btn sp-edit', type: 'button', onclick: () => { st.kind = st.basis === 'link' ? 'link' : st.basis === 'message' ? 'message' : null; setView('entry', 'textarea'); } }, 'Tahrirlash'));
    const again = h('button', { class: 'btn btn-secondary sp-again', type: 'button', onclick: () => {
      st.text = ''; st.kind = null; st.result = null; st.source = null; st.quick = null; st.inputVersion++; goEntry(); announce('Yangi tekshiruv. Maydon bo‘sh.');
    } }, 'Yangi tekshiruv');
    if (r.status === 'error' || r.status === 'invalid_input') {
      return h('section', { class: 'view sp-result', 'aria-labelledby': 'res-h' }, checked,
        h('div', { class: 'sp-verdict lv-unknown', tabindex: '-1', role: 'group', 'aria-labelledby': 'res-h' },
          h('p', { class: 'sp-level' }, icon('error'), STATUS[r.status].label),
          h('h2', { id: 'res-h' }, r.error?.message || 'Tekshiruv yakunlanmadi.'),
          h('p', { class: 'sp-step' }, 'Matnni tuzating yoki qisqartirib qayta tekshiring.')),
        h('button', { class: 'btn btn-primary', type: 'button', onclick: () => setView('entry', 'textarea') }, 'Matnni tuzatish'), again);
    }
    const lv = spLevel();
    const copy = SP_COPY[lv];
    const q = st.quick;
    const verdict = h('div', { class: `sp-verdict lv-${lv}`, tabindex: '-1', role: 'group', 'aria-labelledby': 'res-h', 'data-level': lv,
      'data-quick-level': q?.level, 'data-quick-contract': q?.contract },
    h('p', { class: 'sp-level' }, icon(copy.icon), copy.label),
    h('h2', { id: 'res-h' }, spHeadline(lv)),
    h('p', { class: 'sp-step' }, spStep(lv)),
    q && lv !== 'unknown' ? spMeter(q.score || 0, lv) : null);

    const key = spKeyEvidence();
    const keyBox = key ? h('section', { class: 'sp-key', 'aria-labelledby': 'key-h' },
      h('h3', { id: 'key-h' }, 'Eng muhim dalil', h('span', { class: 'sp-badge' }, basis.badge)),
      key.quote ? h('p', { class: 'sp-quote' }, h('mark', null, key.quote)) : null,
      h('p', { class: 'sp-why' }, key.why))
      : h('section', { class: 'sp-key sp-key-none', 'aria-labelledby': 'key-h' },
        h('h3', { id: 'key-h' }, 'Dalil topilmadi', h('span', { class: 'sp-badge' }, basis.badge)),
        h('p', { class: 'sp-why' }, lv === 'unknown'
          ? 'Matn juda qisqa yoki unda pul, to‘lov, havola yoki karta haqida gap yo‘q.'
          : 'Shoshirish, oldindan to‘lov, pul egalikdan oldin, shubhali havola, karta va kod so‘rovi tekshirildi — topilmadi. Bu kafolat emas.'));

    const a = r.nextAction;
    const extra = a === 'enter_link' || (a === 'check_link' && st.basis !== 'link')
      ? h('button', { class: 'btn btn-primary', type: 'button', onclick: () => setView('link', '#link-input') }, icon('link'), a === 'enter_link' ? 'Kanal havolasini tekshirish' : NEXT.check_link)
      : (a === 'ask_seller' || a === 'clarify') && r.reply ? h('button', { class: 'btn btn-primary', type: 'button', onclick: () => setView('reply', '#reply-text') }, icon('copy'), 'Sotuvchiga javob qoralamasi')
        : null;

    // Evidence (folded): highlighted original, every rule hit, QuickScan signals, cards, link source.
    const ev = [];
    ev.push(h('p', { class: 'sp-sub' }, 'Tekshirilgan matn, topilgan qismlar belgilangan:'));
    ev.push(h('div', { class: 'original', 'aria-label': 'Asl matn, topilgan qismlar belgilangan' }, ...highlight(shown, r.evidence)));
    if (r.evidence.length) {
      ev.push(h('ul', { class: 'sp-ev' }, ...r.evidence.map((e) => h('li', null,
        h('q', null, shown.slice(e.start, e.end)), h('span', null, e.reason),
        WHY[/** @type {keyof typeof WHY} */ (e.ruleId)] ? h('small', null, WHY[/** @type {keyof typeof WHY} */ (e.ruleId)]) : null))));
    }
    const sigs = spSignals().filter((id) => id in SIGNAL);
    if (sigs.length) ev.push(h('p', { class: 'sp-sub' }, 'Umumiy tekshiruv belgilari:'), h('ul', { class: 'sp-sigs quick-signals' }, ...sigs.map((id) => h('li', { 'data-signal': id }, SIGNAL[/** @type {keyof typeof SIGNAL} */ (id)]))));
    if (!r.evidence.length && !sigs.length) ev.push(h('p', { class: 'hint' }, 'Bu matnda xavf belgisi topilmadi.'));
    if ((r.cards || []).length) ev.push(cardBlock(r.cards));
    const srcBox = h('div', { class: 'sp-source' }, st.source ? sourceBlock() : null);
    ev.push(srcBox);
    if (st.basis === 'link' && !r.candidates.length) ev.push(h('p', { class: 'msg' }, 'Matnda havola yoki @nom topilmadi. Masalan: t.me/kanal_nomi yoki shop.example'));
    const count = r.evidence.length + sigs.length;

    const details = [
      h('dl', { class: 'facts' },
        h('dt', null, 'Asos'), h('dd', null, basis.how),
        h('dt', null, 'Usul'), h('dd', null, `Qoidaga asoslangan lokal tahlil (${r.version})${q ? ` va umumiy tekshiruv (${q.contract})` : ''}. AI ishlatilmagan.`),
        q ? [h('dt', null, 'Xavf indikatori'), h('dd', null, `${q.score || 0} / 100 — topilgan belgilar soni va kuchi. Bu firibgarlik ehtimoli emas.`)] : null,
        h('dt', null, 'Saqlash'), h('dd', null, 'Matn saqlanmaydi. Tarix yoqilgan bo‘lsa, faqat vaqt va natija turi.')),
      h('div', { class: 'sp-row' },
        h('button', { class: 'btn btn-secondary', type: 'button', onclick: () => setView('explain') }, 'Tahlil qanday ishladi'),
        r.reply && !extra ? h('button', { class: 'btn btn-secondary', type: 'button', onclick: () => setView('reply', '#reply-text') }, 'Javob qoralamasi') : null,
        h('button', { class: 'btn btn-secondary', type: 'button', onclick: () => openOsint() }, 'OSINT tekshiruvi')),
    ];
    const fold = (/** @type {string} */ title, /** @type {any[]} */ kids, /** @type {string|null} */ badge = null) => h('details', { class: 'sp-fold' },
      h('summary', null, h('span', null, title), badge ? h('span', { class: 'sp-count' }, badge) : null), h('div', { class: 'sp-fold-body' }, ...kids));
    const view = h('section', { class: 'view sp-result', 'aria-labelledby': 'res-h' },
      checked, verdict, keyBox,
      h('div', { class: 'sp-actions' }, extra, again),
      fold('Dalillar', ev, count ? String(count) : null),
      fold('Tafsilotlar', details),
    );
    spSourceEl = srcBox;
    return view;
  }

  function viewScanSp() {
    if (st.message) {
      return h('section', { class: 'view', 'aria-labelledby': 'scan-h' },
        h('h2', { id: 'scan-h' }, 'Sahifani tekshirib bo‘lmadi'),
        h('p', { class: 'msg', role: 'alert' }, st.message),
        h('p', null, 'Boshqa yo‘l: xabar matnini maydonga joylang yoki saqlangan skrinshotni tanlang.'),
        h('button', { class: 'btn btn-primary', type: 'button', onclick: goEntry }, 'Matnni qo‘lda kiritish'),
        h('button', { class: 'btn btn-secondary', type: 'button', onclick: () => { goEntry(); fileInput.click(); } }, icon('image'), 'Skrinshot tanlash'));
    }
    return h('section', { class: 'view', 'aria-labelledby': 'scan-h' },
      h('h2', { id: 'scan-h' }, 'Sahifani tekshirish'),
      h('dl', { class: 'facts' },
        h('dt', null, 'Sahifa'), h('dd', { class: 'wrap' }, st.scanDomain),
        h('dt', null, 'Nima olinadi'), h('dd', null, 'Joriy oynada hozir ko‘rinib turgan qismning bitta tasviri. Butun sahifa, yashirin qismlar va bufer olinmaydi.'),
        h('dt', null, 'Keyin'), h('dd', null, 'Tasvir shu qurilmada o‘qiladi (OCR), matnni siz tasdiqlaysiz. Hech narsa yuborilmaydi va saqlanmaydi.')),
      h('p', { class: 'hint' }, 'Tab, oyna yoki sahifa o‘zgarsa so‘rov bekor qilinadi.'),
      h('button', { class: 'btn btn-primary', type: 'button', onclick: async (e) => {
        const b = /** @type {HTMLElement} */ (e.currentTarget);
        b.setAttribute('aria-busy', 'true');
        const r = await opt.scanner?.capture();
        b.removeAttribute('aria-busy');
        if (!r?.ok || !r.dataUrl) { st.message = r?.reason || 'Tekshiruv bekor qilindi.'; setView('scan', '.msg'); announce(st.message); return; }
        const blob = await (await fetch(r.dataUrl)).blob();
        await takeImage(blob, 'scan');
      } }, 'Ruxsat beraman, tasvirni olish'),
      h('button', { class: 'btn btn-secondary', type: 'button', onclick: () => { opt.scanner?.cancel(); goEntry(); announce('Bekor qilindi. Sahifadan hech narsa olinmadi.'); } }, 'Bekor qilish'),
    );
  }

  function openMore(/** @type {HTMLElement} */ opener) {
    const item = (/** @type {string} */ ic, /** @type {string} */ label, /** @type {string|null} */ sub, /** @type {()=>void} */ fn) => h('li', null,
      h('button', { class: 'btn sp-more-item', type: 'button', onclick: () => { d.close(); fn(); } }, icon(ic), h('span', null, h('strong', null, label), sub ? h('small', null, sub) : null)));
    const edgeMsg = h('p', { class: 'hint', role: 'status' });
    const accent = opt.accent ? h('fieldset', { class: 'sp-kind sp-accent' }, h('legend', null, 'Rang aksenti'),
      h('div', { class: 'sp-segs' }, .../** @type {const} */ ([['blue', 'Deep Blue'], ['red', 'Premium Red']]).map(([v, l]) => {
        const r = /** @type {HTMLInputElement} */ (h('input', { type: 'radio', name: 'sp-accent', value: v, class: 'sp-seg-input' }));
        r.checked = opt.accent?.get() === v;
        r.addEventListener('change', () => opt.accent?.set(v));
        return h('label', { class: 'sp-seg' }, r, h('span', null, l));
      })),
      h('small', { class: 'hint' }, 'Faqat fon va fokus rangi. Tugma va xavf ranglari o‘zgarmaydi.')) : null;
    const d = openDialog('Ko‘proq', h('div', { class: 'sp-more-body' },
      h('ul', { class: 'sp-more' },
        opt.openSite ? item('open', 'Saytni ochish', 'Yangi tabda jonli CHECK-OUT sayti', opt.openSite) : null,
        opt.openDeal ? item('shield', 'Sinov bitimi', 'Saytda, yangi tabda · sandbox, hisobga kirish kerak, haqiqiy pul yo‘q', opt.openDeal) : null,
        item('copy', 'Misollar', 'Sun’iy xabarlar bilan sinab ko‘rish', () => showExamples(opener, null)),
        item('clock', 'Tekshiruv tarixi', 'Faqat vaqt va natija turi', () => setView('history')),
        item('link', 'E’lonni OSINT orqali tekshirish', null, () => openOsint()),
        item('info', 'Karta namunasi', 'Ikki sun’iy namuna', () => setView('cards'))),
      accent,
      opt.showEdge ? h('div', { class: 'sp-edge' },
        h('button', { class: 'btn btn-secondary', type: 'button', onclick: async () => {
          const r = await opt.showEdge?.();
          edgeMsg.textContent = r?.ok ? 'Tugma joriy sahifaning o‘ng chetiga qo‘shildi. Sahifa yangilansa yo‘qoladi.' : r?.reason || 'Tugma qo‘shilmadi.';
        } }, 'Sahifa chetida tugma (ixtiyoriy)'), edgeMsg) : null), opener);
  }

  opt.scanner?.onStateChange?.(() => { if (st.view === 'entry') refreshGrant(); });

  opt.scanner?.onInvalidate?.((why) => {
    if (st.view === 'scan') { st.message = why; setView('scan', '.msg'); announce(why); }
  });

  render();
  return {
    analyseText: (/** @type {string} */ t) => runAnalysis(t),
    setText: (/** @type {string} */ t) => { st.text = t; st.inputVersion++; st.result = null; goEntry(); },
    takeImage: (/** @type {Blob} */ b) => takeImage(b, 'scan'),
    chooseImage: () => fileInput.click(),
    state: st,
  };
}

/**
 * Sidepanel input type. Only a lone address counts as a link; a sentence (3+ words) is a message;
 * anything in between is left to the user.
 * @param {string} text
 * @returns {'message'|'link'|'unsure'|null}
 */
export function spDetect(text) {
  const t = text.trim();
  if (!t) return null;
  const words = t.split(/\s+/);
  const cands = findCandidates(t.slice(0, MAX_LENGTH)).filter((c) => c.kind !== 'rejected');
  if (words.length === 1 && cands.length === 1) return 'link';
  if (words.length >= 3) return 'message';
  return 'unsure';
}

/**
 * Card numbers found in the text: masked number, network, Luhn check, and what to do.
 * It never says whose card it is: the number alone cannot tell that.
 * @param {import('../analysis/cards.js').CardMatch[]} cards
 */
export function cardBlock(cards) {
  return h('section', { class: 'card-block', 'aria-labelledby': 'card-h' },
    h('h3', { id: 'card-h' }, CARD.title),
    h('ul', { class: 'card-list' }, ...cards.map((c) => h('li', { class: `card-item ${c.luhn ? '' : 'card-bad'}` },
      h('span', { class: 'card-num', 'aria-label': `${NETWORK_LABEL[c.network]} karta, oxirgi to‘rt raqam ${c.last4}` }, c.masked),
      h('span', { class: 'card-net' }, NETWORK_LABEL[c.network]),
      h('span', null, c.luhn ? CARD.luhnOk : CARD.luhnBad)))),
    cards.length > 1 ? h('p', null, CARD.several) : null,
    h('p', null, CARD.owner),
    h('p', { class: 'fineprint' }, CARD.masked));
}

/** Build text nodes with <mark> for evidence ranges (merged for display). */
export function highlight(text, evidence) {
  const ranges = evidence.map((e) => [e.start, e.end]).sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const r of ranges) {
    const last = merged[merged.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]); else merged.push([...r]);
  }
  const out = [];
  let pos = 0;
  for (const [a, b] of merged) {
    if (a > pos) out.push(text.slice(pos, a));
    out.push(h('mark', null, text.slice(a, b)));
    pos = b;
  }
  if (pos < text.length) out.push(text.slice(pos));
  return out;
}
