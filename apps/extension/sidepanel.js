// @ts-check
// @ts-ignore — served absolute path (exists in dist/, see tools/build.mjs); the module itself is type-checked from packages/
import { createPanel } from '/packages/ui/panel.js';

const c = /** @type {any} */ (globalThis).chrome;
const DEMO_URL = 'http://127.0.0.1:5178/#/demo/deal';
let requestId = '';
/** @type {(why:string)=>void} */
let onInvalid = () => {};
c.runtime.onMessage.addListener((/** @type {any} */ m) => { if (m?.type === 'scan-invalidated') { requestId = ''; onInvalid(String(m.reason)); } });

const panel = createPanel(/** @type {HTMLElement} */ (document.getElementById('panel')), {
  env: 'extension',
  assetBase: c.runtime.getURL('vendor'),
  scanner: {
    async prepare() {
      const r = await c.runtime.sendMessage({ type: 'prepare' });
      requestId = r?.ok ? r.requestId : '';
      return r || { ok: false, reason: 'Kengaytma fon jarayoni javob bermadi. Ikonkani qayta bosing.' };
    },
    async capture() {
      if (!requestId) return { ok: false, reason: 'Skan bekor qilingan. Ikonkani qayta bosing.' };
      const r = await c.runtime.sendMessage({ type: 'capture', requestId });
      requestId = '';
      return r || { ok: false, reason: 'Skan bajarilmadi.' };
    },
    cancel() { requestId = ''; c.runtime.sendMessage({ type: 'cancel' }); },
    onInvalidate(cb) { onInvalid = cb; },
  },
  // Only opens the local demo page. No text, image or URL is passed along.
  openDeal: () => { c.tabs.create({ url: DEMO_URL }); },
});

async function openIntent() {
  const window = await c.windows.getCurrent();
  const mode = await c.runtime.sendMessage({ type: 'take-edge-intent', windowId: window.id });
  if (!mode) return;
  panel.setText('');
  if (mode === 'scan') document.getElementById('scan-page')?.click();
  else document.getElementById('msg')?.focus();
}
c.runtime.onMessage.addListener((message) => {
  if (message?.type === 'edge-intent') void openIntent().catch(() => {});
});
void openIntent().catch(() => {});

for (const button of document.querySelectorAll('[data-accent-choice]')) {
  button.addEventListener('click', () => {
    const accent = button.getAttribute('data-accent-choice');
    document.documentElement.dataset.accent = accent;
    localStorage.setItem('checkout.accent', accent);
    for (const option of document.querySelectorAll('[data-accent-choice]')) {
      option.setAttribute('aria-pressed', String(option === button));
    }
  });
}
if (localStorage.getItem('checkout.accent') === 'red') {
  document.querySelector('[data-accent-choice="red"]').dispatchEvent(new Event('click'));
}
