// @ts-check
// Apply saved appearance before the stylesheet paints the boot screen.
(() => {
  try {
    const p = JSON.parse(localStorage.getItem('checkout.prefs.v2') || '{}') || {};
    const root = document.documentElement;
    root.dataset.palette = p.palette === 'golden' || p.palette === 'emerald' ? 'emerald' : p.palette === 'ruby' ? 'ruby' : 'cyber';
    root.dataset.theme = p.theme === 'light' || (p.theme === 'auto' && !matchMedia('(prefers-color-scheme: dark)').matches) ? 'light' : 'dark';
  } catch { /* The HTML defaults remain usable if storage is blocked. */ }
})();
