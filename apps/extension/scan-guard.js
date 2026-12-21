// @ts-check
/**
 * One-time, user-initiated capture guard for the MV3 service worker.
 * A grant exists only after the user clicks the extension icon (activeTab).
 * It is bound to windowId + tabId + URL + navigation generation and is used once.
 * Any tab switch, window switch, navigation or reload cancels it. A sleeping
 * service worker loses the grant (memory only) → the panel falls back to manual input.
 * @param {any} chromeApi injected for tests
 */
export const NO_GRANT = 'Ruxsat yo‘q: tekshirmoqchi bo‘lgan sahifada brauzer panelidagi CHECK-OUT belgisini bir marta bosing.';
export const NOT_SCANNABLE = 'Bu sahifani tekshirib bo‘lmaydi: Chrome ichki sahifalari (chrome://, Web Store), PDF va fayllar kengaytmaga yopiq. Matnni joylang yoki skrinshot tanlang.';

export function createScanGuard(chromeApi) {
  /** @type {{tabId:number, windowId:number, url:string, gen:number, used:boolean, requestId:string|null}|null} */
  let grant = null;
  /** @type {Map<number, number>} */
  const gen = new Map();
  /** @type {(why:string)=>void} */
  let notify = () => {};

  const invalidate = (why) => {
    if (!grant) return;
    grant = null;
    notify(why);
  };
  // Web Store pages are http(s) but Chrome never lets extensions capture them.
  const isScannable = (url) => { try { const u = new URL(url); return (u.protocol === 'http:' || u.protocol === 'https:') && u.host !== 'chromewebstore.google.com' && !(u.host === 'chrome.google.com' && u.pathname.startsWith('/webstore')); } catch { return false; } };

  async function stillSame() {
    if (!grant) return { ok: false, code: 'no_grant', reason: NO_GRANT };
    const [tab] = await chromeApi.tabs.query({ active: true, windowId: grant.windowId });
    if (!tab || tab.id !== grant.tabId) { invalidate('Boshqa tab faollashdi. Sahifa tekshiruvi bekor qilindi.'); return { ok: false, reason: 'Boshqa tab faollashdi. CHECK-OUT belgisini qayta bosing.' }; }
    // Internal pages (chrome://, Web Store) come without a URL: say so, not "page changed".
    if (!isScannable(grant.url)) return { ok: false, code: 'not_scannable', reason: NOT_SCANNABLE };
    if (String(tab.url || '') !== grant.url || (gen.get(grant.tabId) || 0) !== grant.gen) { invalidate('Sahifa o‘zgardi yoki qayta yuklandi. Sahifa tekshiruvi bekor qilindi.'); return { ok: false, reason: 'Sahifa o‘zgardi. CHECK-OUT belgisini qayta bosing.' }; }
    return { ok: true };
  }

  return {
    onNotify(cb) { notify = cb; },
    /** chrome.action.onClicked → user gesture, activeTab granted for this tab */
    onActionClicked(tab) {
      grant = { tabId: tab.id, windowId: tab.windowId, url: String(tab.url || ''), gen: gen.get(tab.id) || 0, used: false, requestId: null };
    },
    onTabUpdated(tabId, changeInfo) {
      if (changeInfo.status === 'loading' || changeInfo.url) {
        gen.set(tabId, (gen.get(tabId) || 0) + 1);
        if (grant && grant.tabId === tabId) invalidate('Sahifa o‘zgardi yoki qayta yuklandi. Sahifa tekshiruvi bekor qilindi.');
      }
    },
    onTabActivated(info) { if (grant && info.tabId !== grant.tabId) invalidate('Boshqa tab faollashdi. Sahifa tekshiruvi bekor qilindi.'); },
    onWindowFocus(windowId) { if (grant && windowId !== grant.windowId && windowId !== chromeApi.windows.WINDOW_ID_NONE) invalidate('Boshqa oyna faollashdi. Sahifa tekshiruvi bekor qilindi.'); },
    async prepare() {
      if (grant?.used) return { ok: false, reason: 'Bu ruxsat ishlatildi. Yangi skan uchun CHECK-OUT belgisini qayta bosing.' };
      const s = await stillSame();
      if (!s.ok) return s;
      const g = /** @type {NonNullable<typeof grant>} */ (grant);
      g.requestId = crypto.randomUUID();
      return { ok: true, domain: new URL(g.url).host, requestId: g.requestId };
    },
    async capture(requestId) {
      if (!grant || grant.used || grant.requestId !== requestId) return { ok: false, reason: 'Eski yoki bekor qilingan so‘rov. CHECK-OUT belgisini qayta bosing.' };
      const before = await stillSame();
      if (!before.ok) return before;
      const g = grant;
      g.used = true; // one capture per grant
      let dataUrl;
      try {
        dataUrl = await chromeApi.tabs.captureVisibleTab(g.windowId, { format: 'png' });
      } catch {
        grant = null;
        return { ok: false, reason: 'Brauzer tasvir olishga ruxsat bermadi. CHECK-OUT belgisini qayta bosing yoki matnni joylang.' };
      }
      // re-check after capture: if anything changed, the image is discarded
      const [tab] = await chromeApi.tabs.query({ active: true, windowId: g.windowId });
      const changed = !tab || tab.id !== g.tabId || tab.url !== g.url || (gen.get(g.tabId) || 0) !== g.gen;
      grant = null;
      if (changed) { notify('Tasvir olish paytida sahifa o‘zgardi. Tasvir tashlandi.'); return { ok: false, reason: 'Tasvir olish paytida sahifa o‘zgardi. Tasvir tashlandi.' }; }
      return { ok: true, dataUrl };
    },
    /** Panel status line: is a one-time page check available right now? Reads nothing from the page. */
    async state() {
      if (grant?.used) return { ok: false, code: 'used', reason: 'Bu ruxsat ishlatildi. Yangi tekshiruv uchun CHECK-OUT belgisini qayta bosing.' };
      const s = await stillSame();
      if (!s.ok) return s;
      return { ok: true, domain: new URL(/** @type {NonNullable<typeof grant>} */ (grant).url).host };
    },
    /** Tab that holds the current grant (for the optional edge button), or null. */
    grantTab() { return grant && !grant.used ? grant.tabId : null; },
    cancel() { grant = null; },
    _debug() { return grant ? { ...grant } : null; },
  };
}
