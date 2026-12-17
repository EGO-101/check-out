// @ts-check
/**
 * Toolbar menu. Opening it is the user's action-click: the worker records a
 * one-time scan grant for the active tab (activeTab), then each button opens
 * the side panel in that mode. Nothing from the page is read here.
 */
const c = /** @type {any} */ (globalThis).chrome;
const note = /** @type {HTMLElement} */ (document.getElementById('note'));
const scanBtn = /** @type {HTMLButtonElement} */ (document.getElementById('scan'));
const edgeBtn = /** @type {HTMLButtonElement} */ (document.getElementById('edge'));

/** @type {{id:number, windowId:number, url?:string}|null} */
let tab = null;

async function init() {
  [tab] = await c.tabs.query({ active: true, currentWindow: true });
  const scannable = /^https?:/.test(tab?.url || '');
  await c.runtime.sendMessage({ type: 'popup-opened' }).catch(() => {});
  if (!scannable) {
    scanBtn.disabled = true;
    edgeBtn.disabled = true;
    note.textContent = 'Bu sahifani skanerlab bo‘lmaydi. Matnni ilovaga qo‘lda joylang.';
  }
  scanBtn.focus();
}

/** @param {'scan'|'input'} mode */
function openPanel(mode) {
  if (!tab) return;
  const windowId = tab.windowId;
  // Register the intent first, then open the panel inside this click (user gesture).
  void c.runtime.sendMessage({ type: 'popup-open', mode, windowId, tabId: tab.id }).catch(() => {});
  c.sidePanel.open({ windowId }).then(() => {
    c.runtime.sendMessage({ type: 'edge-intent', windowId }).catch(() => {});
    window.close();
  }, () => { note.textContent = 'Panel ochilmadi. Ikonkani qayta bosing.'; });
}

scanBtn.addEventListener('click', () => openPanel('scan'));
document.getElementById('open')?.addEventListener('click', () => openPanel('input'));
edgeBtn.addEventListener('click', () => {
  if (!tab) return;
  c.scripting.executeScript({ target: { tabId: tab.id }, files: ['edge.js'] })
    .then(() => window.close(), () => { note.textContent = 'Bu sahifaga tugma qo‘shib bo‘lmadi.'; });
});
void init().catch(() => { note.textContent = 'Menyu yuklanmadi. Ikonkani qayta bosing.'; });
