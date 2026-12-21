// @ts-check
/* global chrome */
import { createScanGuard } from './scan-guard.js';

const c = /** @type {any} */ (globalThis).chrome;
const guard = createScanGuard(c);
const pending = new Map();
const panelUrl = c.runtime.getURL('sidepanel.html');
const popupUrl = c.runtime.getURL('popup.html');

// One click on the toolbar icon opens the side panel. There is no popup in the main flow:
// chrome.action.onClicked fires (no default_popup), which is the user gesture that grants
// activeTab for this tab. Opening the panel reads nothing from the page.
const setup = () => { c.sidePanel.setPanelBehavior({ openPanelOnActionClick: false }).catch(() => {}); };
c.runtime.onInstalled.addListener(setup);
c.runtime.onStartup?.addListener(setup);

const tellPanel = (/** @type {any} */ msg) => { c.runtime.sendMessage(msg).catch(() => {}); };

/** @param {{id:number, windowId:number, url?:string}} tab */
function onAction(tab) {
  // sidePanel.open must be called inside the click, before any await.
  const opening = c.sidePanel.open({ windowId: tab.windowId });
  guard.onActionClicked(tab);
  tellPanel({ type: 'grant-changed' });
  return opening.then(() => {
    c.action.setPopup({ tabId: tab.id, popup: '' }).catch(() => {});
    return { ok: true };
  }, () => {
    // Fallback for a Chrome that refuses to open the panel from the click: the next click on this
    // tab shows a one-button popup ("Panelni ochish") that opens it from its own user gesture.
    c.action.setPopup({ tabId: tab.id, popup: 'popup.html' }).catch(() => {});
    return { ok: false };
  });
}
c.action.onClicked.addListener((/** @type {any} */ tab) => { void onAction(tab); });
// Test hook (extension's own worker scope only; pages cannot reach it): lets the e2e suite run
// the exact click handler with a real tab, since automation cannot press the toolbar icon.
/** @type {any} */ (globalThis).__checkoutAction = onAction;

c.tabs.onUpdated.addListener((/** @type {number} */ id, /** @type {any} */ info) => guard.onTabUpdated(id, info));
c.tabs.onActivated.addListener((/** @type {any} */ info) => guard.onTabActivated(info));
c.windows.onFocusChanged.addListener((/** @type {number} */ w) => guard.onWindowFocus(w));
guard.onNotify((why) => { tellPanel({ type: 'scan-invalidated', reason: why }); tellPanel({ type: 'grant-changed' }); });

c.runtime.onMessage.addListener((/** @type {any} */ msg, /** @type {any} */ sender, /** @type {(r:any)=>void} */ reply) => {
  if (sender.id !== c.runtime.id) return false;
  if (msg?.type === 'edge-open' && sender.tab && sender.frameId === 0 &&
      ['scan', 'input'].includes(msg.mode)) {
    const windowId = sender.tab.windowId;
    const intent = { mode: msg.mode, tabId: sender.tab.id };
    pending.set(windowId, intent);
    c.sidePanel.open({ windowId }).then(() => {
      tellPanel({ type: 'edge-intent', windowId });
      reply({ ok: true });
    }, () => {
      if (pending.get(windowId) === intent) pending.delete(windowId);
      reply({ ok: false });
    });
    return true;
  }
  // Fallback popup: opening it is the action click, so the grant is recorded the same way.
  if (msg?.type === 'popup-opened' && sender.url === popupUrl) {
    c.tabs.query({ active: true, lastFocusedWindow: true }).then(([tab]) => {
      if (tab) { guard.onActionClicked(tab); tellPanel({ type: 'grant-changed' }); }
      reply({ ok: Boolean(tab) });
    }, () => reply({ ok: false }));
    return true;
  }
  if (msg?.type === 'take-edge-intent' && sender.url === panelUrl) {
    const intent = pending.get(msg.windowId);
    pending.delete(msg.windowId);
    c.tabs.query({ active: true, windowId: msg.windowId }).then(([tab]) => {
      reply(intent && tab?.id === intent.tabId ? intent.mode : null);
    }, () => reply(null));
    return true;
  }
  if (sender.url !== panelUrl) return false;
  if (msg?.type === 'grant-state') { guard.state().then(reply); return true; }
  if (msg?.type === 'prepare') { guard.prepare().then(reply); return true; }
  if (msg?.type === 'capture') { guard.capture(String(msg.requestId)).then(reply); return true; }
  if (msg?.type === 'cancel') { guard.cancel(); tellPanel({ type: 'grant-changed' }); reply({ ok: true }); return false; }
  if (msg?.type === 'edge-show') {
    // Optional edge button: only on the tab the user granted by clicking the icon (activeTab).
    const tabId = guard.grantTab();
    if (tabId == null) { reply({ ok: false, reason: 'Avval tugma kerak bo‘lgan sahifada CHECK-OUT belgisini bosing.' }); return false; }
    c.scripting.executeScript({ target: { tabId }, files: ['edge.js'] })
      .then(() => reply({ ok: true }), () => reply({ ok: false, reason: 'Bu sahifaga tugma qo‘shib bo‘lmadi.' }));
    return true;
  }
  return false;
});
