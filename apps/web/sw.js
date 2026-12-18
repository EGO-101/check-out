// @ts-check
// CHECK-OUT service worker: offline app shell. API responses are never cached.
const sw = /** @type {any} */ (globalThis);
const VERSION = '__BUILD__';
const SHELL = '__PRECACHE__';
const CACHE = `checkout-shell-${VERSION}`;
const RUNTIME = 'checkout-runtime-v1';

sw.addEventListener('install', (/** @type {any} */ e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(JSON.parse(SHELL))).then(() => sw.skipWaiting()));
});
sw.addEventListener('activate', (/** @type {any} */ e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('checkout-shell-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => sw.clients.claim()));
});
sw.addEventListener('fetch', (/** @type {any} */ e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== sw.location.origin) return;
  if (url.pathname.startsWith('/api/')) return; // always live, never cached
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).catch(() => caches.match(url.pathname === '/admin.html' ? '/admin.html' : '/index.html')));
    return;
  }
  // Large vendor files (OCR engine and language data): cache first, stored on first use.
  if (url.pathname.startsWith('/vendor/')) {
    e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(RUNTIME).then((c) => c.put(e.request, copy)); }
      return res;
    })));
    return;
  }
  // App shell: network first so a new build is used at once; the cached copy keeps it working offline.
  e.respondWith(fetch(e.request).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request)));
});
