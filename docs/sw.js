/* Made by build.py. Keeps the app itself on the phone so it opens with no connection. */
const V = 'wt-dc78d636b222', F = ["./", "config.js", "app.css", "app.js", "font.woff2", "icon-180.png", "icon-192.png", "icon-512.png", "index.html", "lang.js", "lines-dark.svg", "lines.svg", "manifest.webmanifest", "net.js", "peaks.svg", "ridge.svg", "speed.js"];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(F.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(K => Promise.all(K.filter(k => k.startsWith('wt-') && k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => { const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (/\/(speed|android)\//.test(u.pathname)) return;
  if (u.pathname.endsWith('/config.js')) return e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { const k = r.clone(); if (r.ok) caches.open(V).then(c => c.put('config.js', k)); return r; }).catch(() => caches.match('config.js')));
  e.respondWith(caches.open(V).then(c => c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true })).then(r => r || fetch(e.request))); });
