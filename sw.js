// Network first, so a new version on GitHub shows up straight away; saved copy when offline.
const CACHE = 'hisaablekhaa-v5';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'icon.png', 'firebase-config.js', 'live.js', 'money.js', 'bill.js', 'tools.js', 'sms.js', 'lang.js', 'settings.js', 'split.js', 'live-sdk.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => Promise.all(FILES.map(f => c.add(f).catch(() => {})))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  // Only remove this app's old caches: other sites on the same github.io address share this storage
  caches.keys().then(ks => Promise.all(ks.filter(k => /^(barabar|hisaablekhaa)-/.test(k) && k !== CACHE && k !== 'hisaablekhaa-ocr-7').map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  // The bill reader is large and never changes: keep it after the first scan
  if (/\/(ocr-\w+\.js|eng\.traineddata\.gz)$/.test(new URL(e.request.url).pathname)) {
    e.respondWith(caches.open('hisaablekhaa-ocr-7').then(async c => (await c.match(e.request)) || fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; })));
    return;
  }
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || Response.error())));
});
