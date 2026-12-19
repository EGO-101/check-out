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
 *   scanner?: { prepare: () => Promise<ScanPrep>, capture: () => Promise<{ok:boolean, dataUrl?:string, reason?:string}>, cancel: () => void, onInvalidate?: (cb:(why:string)=>void)=>void },
 *   openDeal?: () => void,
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
  };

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
  );
  root.replaceChildren(head, banner, live, body, fileInput);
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
  function runAnalysis(text) {
    st.text = text;
    st.inputVersion++;
    const r = analyse(text);
    st.result = r;
    st.resultVersion = st.inputVersion;
    st.quick = null;
    // MVP-040: the same QuickScan contract as the web app (local only here: no reputation lookup).
    const ver = st.inputVersion;
    void quickScan({ text, source: st.image ? 'ocr' : 'paste' }, { surface: checker ? 'checker' : opt.env === 'extension' ? 'extension' : 'web' }).then((q) => {
      if (ver !== st.inputVersion) return;
      st.quick = { ...contractView(q), meta: q.quickscan };
      if (st.view === 'result') render();
    }).catch(() => { /* the status verdict above still stands */ });
    st.source = null;
    st.copyState = '';
    if (store) addHistory(store, r.status);
    opt.onResult?.(r);
    setView('result');
    announce(`${STATUS[r.status].label}. ${r.status === 'risk' ? headline(r) : ''}`);
  }

  async function checkSource(c) {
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
    const scale = Math.min(3, Math.max(1, 1400 / w), 4096 / Math.max(w, hh), Math.sqrt(4_000_000 / (w * hh)));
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
    body.replaceChildren(
      st.view === 'entry' ? viewEntry()
        : st.view === 'result' ? viewResult()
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

  function showExamples(opener, ta) {
    const list = h('ul', { class: 'examples' }, ...EXAMPLES.map((ex) => h('li', null,
      h('button', { class: 'btn btn-secondary', type: 'button', onclick: () => { d.close(); ta.value = ex.text; st.text = ex.text; runAnalysis(ex.text); } },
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
      h('label', { class: 'check' }, (() => { const cb = /** @type {HTMLInputElement} */ (h('input', { type: 'checkbox' })); cb.checked = st.simulateOutage; cb.addEventListener('change', () => { st.simulateOutage = cb.checked; }); return cb; })(), 'Demo: manba uzilishini ko‘rsatish')),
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
      go.addEventListener('click', () => { const t = ta.value; void cleanupImage().then(() => runAnalysis(t)); });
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
      h('p', { class: 'hint' }, 'Tarixni tozalash sinov bitimlarini o‘chirmaydi: ular lokal serverda alohida, 24 soatlik demo muddati bilan saqlanadi va “Qayta boshlash” bilan tozalanadi.'),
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
