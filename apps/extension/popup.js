// @ts-check
/**
 * Fallback popup with a single action. The worker sets it for a tab only when sidePanel.open
 * failed from the icon click. Nothing from the page is read here.
 */
const c = /** @type {any} */ (globalThis).chrome;
const note = /** @type {HTMLElement} */ (document.getElementById('note'));
const open = /** @type {HTMLButtonElement} */ (document.getElementById('open'));

/** @type {{id:number, windowId:number}|null} */
let tab = null;
c.tabs.query({ active: true, currentWindow: true }).then((/** @type {any[]} */ [t]) => {
  tab = t || null;
  c.runtime.sendMessage({ type: 'popup-opened' }).catch(() => {});
}, () => {});
open.addEventListener('click', () => {
  if (!tab) { note.textContent = 'Tab topilmadi. Belgini qayta bosing.'; return; }
  const t = tab;
  c.sidePanel.open({ windowId: t.windowId }).then(() => {
    c.action.setPopup({ tabId: t.id, popup: '' }).catch(() => {});
    window.close();
  }, () => { note.textContent = 'Panel ochilmadi. Chrome 116 yoki yangisi kerak.'; });
});
open.focus();
