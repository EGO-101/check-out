// @ts-check
// @ts-ignore — served absolute path (exists in dist/, see tools/build.mjs); the module itself is type-checked from packages/
import { createPanel } from '/packages/ui/panel.js';
import { SITE, DEAL_PATH } from './config.js';

const c = /** @type {any} */ (globalThis).chrome;
let requestId = '';
/** @type {(why:string)=>void} */
let onInvalid = () => {};
/** @type {()=>void} */
let onGrant = () => {};
c.runtime.onMessage.addListener((/** @type {any} */ m) => {
  if (m?.type === 'scan-invalidated') { requestId = ''; onInvalid(String(m.reason)); }
  if (m?.type === 'grant-changed') onGrant();
});

const ACCENT_KEY = 'checkout.accent';
const setAccent = (/** @type {'blue'|'red'} */ a) => { document.documentElement.dataset.accent = a; localStorage.setItem(ACCENT_KEY, a); };
setAccent(localStorage.getItem(ACCENT_KEY) === 'red' ? 'red' : 'blue');

const panel = createPanel(/** @type {HTMLElement} */ (document.getElementById('panel')), {
  env: 'extension',
  layout: 'sidepanel',
  assetBase: c.runtime.getURL('vendor'),
  scanner: {
    async prepare() {
      const r = await c.runtime.sendMessage({ type: 'prepare' }).catch(() => null);
      requestId = r?.ok ? r.requestId : '';
      return r || { ok: false, reason: 'Kengaytma fon jarayoni javob bermadi. CHECK-OUT belgisini qayta bosing.' };
    },
    async capture() {
      if (!requestId) return { ok: false, reason: 'Tekshiruv bekor qilingan. CHECK-OUT belgisini qayta bosing.' };
      const r = await c.runtime.sendMessage({ type: 'capture', requestId }).catch(() => null);
      requestId = '';
      return r || { ok: false, reason: 'Sahifa tasviri olinmadi.' };
    },
    cancel() { requestId = ''; c.runtime.sendMessage({ type: 'cancel' }).catch(() => {}); },
    onInvalidate(cb) { onInvalid = cb; },
    state: () => c.runtime.sendMessage({ type: 'grant-state' }).catch(() => ({ ok: false, reason: 'Kengaytma fon jarayoni javob bermadi.' })),
    onStateChange(cb) { onGrant = cb; },
  },
  // Links only open the public site in a new tab. No text, image or URL is passed along.
  openSite: () => { c.tabs.create({ url: SITE + '/' }); },
  openDeal: () => { c.tabs.create({ url: SITE + DEAL_PATH }); },
  showEdge: () => c.runtime.sendMessage({ type: 'edge-show' }).catch(() => ({ ok: false, reason: 'Kengaytma fon jarayoni javob bermadi.' })),
  accent: { get: () => (document.documentElement.dataset.accent === 'red' ? 'red' : 'blue'), set: setAccent },
});

async function openIntent() {
  const window = await c.windows.getCurrent();
  const mode = await c.runtime.sendMessage({ type: 'take-edge-intent', windowId: window.id });
  if (!mode) return;
  panel.setText('');
  if (mode === 'scan') document.getElementById('scan-page')?.click();
  else document.getElementById('msg')?.focus();
}
c.runtime.onMessage.addListener((/** @type {any} */ message) => {
  if (message?.type === 'edge-intent') void openIntent().catch(() => {});
});
void openIntent().catch(() => {});
