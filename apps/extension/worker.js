// @ts-check
/* global chrome */
import { createScanGuard } from './scan-guard.js';

const c = /** @type {any} */ (globalThis).chrome;
const guard = createScanGuard(c);
const pending = new Map();
const panelUrl = c.runtime.getURL('sidepanel.html');
const popupUrl = c.runtime.getURL('popup.html');

// The toolbar icon opens popup.html (Scan / Open app). Opening it is the action click
// that grants activeTab, so the popup reports it and the one-time scan grant is recorded.
c.runtime.onInstalled.addListener(() => { c.sidePanel.setPanelBehavior({ openPanelOnActionClick: false }).catch(() => {}); });
c.tabs.onUpdated.addListener((/** @type {number} */ id, /** @type {any} */ info) => guard.onTabUpdated(id, info));
c.tabs.onActivated.addListener((/** @type {any} */ info) => guard.onTabActivated(info));
c.windows.onFocusChanged.addListener((/** @type {number} */ w) => guard.onWindowFocus(w));
guard.onNotify((why) => { c.runtime.sendMessage({ type: 'scan-invalidated', reason: why }).catch(() => {}); });

c.runtime.onMessage.addListener((/** @type {any} */ msg, /** @type {any} */ sender, /** @type {(r:any)=>void} */ reply) => {
  if (sender.id !== c.runtime.id) return false;
  if (msg?.type === 'edge-open' && sender.tab && sender.frameId === 0 &&
      ['scan', 'input'].includes(msg.mode)) {
    const windowId = sender.tab.windowId;
    const intent = { mode: msg.mode, tabId: sender.tab.id };
    pending.set(windowId, intent);
    c.sidePanel.open({ windowId }).then(() => {
      c.runtime.sendMessage({ type: 'edge-intent', windowId }).catch(() => {});
      reply({ ok: true });
    }, () => {
      if (pending.get(windowId) === intent) pending.delete(windowId);
      reply({ ok: false });
    });
    return true;
  }
  if (msg?.type === 'popup-opened' && sender.url === popupUrl) {
    c.tabs.query({ active: true, lastFocusedWindow: true }).then(([tab]) => {
      if (tab) guard.onActionClicked(tab);
      reply({ ok: Boolean(tab) });
    }, () => reply({ ok: false }));
    return true;
  }
  if (msg?.type === 'popup-open' && sender.url === popupUrl && ['scan', 'input'].includes(msg.mode)) {
    pending.set(Number(msg.windowId), { mode: msg.mode, tabId: Number(msg.tabId) });
    reply({ ok: true });
    return false;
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
  if (msg?.type === 'prepare') { guard.prepare().then(reply); return true; }
  if (msg?.type === 'capture') { guard.capture(String(msg.requestId)).then(reply); return true; }
  if (msg?.type === 'cancel') { guard.cancel(); reply({ ok: true }); return false; }
  return false;
});
