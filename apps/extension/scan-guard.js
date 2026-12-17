// @ts-check
/**
 * One-time, user-initiated capture guard for the MV3 service worker.
 * A grant exists only after the user clicks the extension icon (activeTab).
 * It is bound to windowId + tabId + URL + navigation generation and is used once.
 * Any tab switch, window switch, navigation or reload cancels it. A sleeping
 * service worker loses the grant (memory only) → the panel falls back to manual input.
 * @param {any} chromeApi injected for tests
 */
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
  const isScannable = (url) => { try { const u = new URL(url); return u.protocol === 'http:' || u.protocol === 'https:'; } catch { return false; } };

  async function stillSame() {
    if (!grant) return { ok: false, reason: 'Ruxsat yo‘q: kengaytma ikonkasini tekshirmoqchi bo‘lgan sahifada bosing.' };
    const [tab] = await chromeApi.tabs.query({ active: true, windowId: grant.windowId });
    if (!tab || tab.id !== grant.tabId) { invalidate('Boshqa tab faollashdi. Skan bekor qilindi.'); return { ok: false, reason: 'Boshqa tab faollashdi. Ikonkani qayta bosing.' }; }
    if (tab.url !== grant.url || (gen.get(grant.tabId) || 0) !== grant.gen) { invalidate('Sahifa o‘zgardi yoki qayta yuklandi. Skan bekor qilindi.'); return { ok: false, reason: 'Sahifa o‘zgardi. Ikonkani qayta bosing.' }; }
    if (!isScannable(grant.url)) return { ok: false, reason: 'Bu sahifani skanerlab bo‘lmaydi (faqat oddiy http/https sahifa). Matnni qo‘lda joylang.' };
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
        if (grant && grant.tabId === tabId) invalidate('Sahifa o‘zgardi yoki qayta yuklandi. Skan bekor qilindi.');
      }
    },
    onTabActivated(info) { if (grant && info.tabId !== grant.tabId) invalidate('Boshqa tab faollashdi. Skan bekor qilindi.'); },
    onWindowFocus(windowId) { if (grant && windowId !== grant.windowId && windowId !== chromeApi.windows.WINDOW_ID_NONE) invalidate('Boshqa oyna faollashdi. Skan bekor qilindi.'); },
    async prepare() {
      if (grant?.used) return { ok: false, reason: 'Bu ruxsat ishlatildi. Yangi skan uchun ikonkani qayta bosing.' };
      const s = await stillSame();
      if (!s.ok) return s;
      const g = /** @type {NonNullable<typeof grant>} */ (grant);
      g.requestId = crypto.randomUUID();
      return { ok: true, domain: new URL(g.url).host, requestId: g.requestId };
    },
    async capture(requestId) {
      if (!grant || grant.used || grant.requestId !== requestId) return { ok: false, reason: 'Eski yoki bekor qilingan so‘rov. Ikonkani qayta bosing.' };
      const before = await stillSame();
      if (!before.ok) return before;
      const g = grant;
      g.used = true; // one capture per grant
      let dataUrl;
      try {
        dataUrl = await chromeApi.tabs.captureVisibleTab(g.windowId, { format: 'png' });
      } catch {
        grant = null;
        return { ok: false, reason: 'Brauzer tasvir olishga ruxsat bermadi. Ikonkani qayta bosing yoki matnni joylang.' };
      }
      // re-check after capture: if anything changed, the image is discarded
      const [tab] = await chromeApi.tabs.query({ active: true, windowId: g.windowId });
      const changed = !tab || tab.id !== g.tabId || tab.url !== g.url || (gen.get(g.tabId) || 0) !== g.gen;
      grant = null;
      if (changed) { notify('Skan paytida sahifa o‘zgardi. Tasvir tashlandi.'); return { ok: false, reason: 'Skan paytida sahifa o‘zgardi. Tasvir tashlandi.' }; }
      return { ok: true, dataUrl };
    },
    cancel() { grant = null; },
    _debug() { return grant ? { ...grant } : null; },
  };
}
