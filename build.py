"""Run after changing anything in docs/. Gives phones a new version to pick up."""
import hashlib, json, pathlib
D = pathlib.Path(__file__).parent / 'docs'
F = sorted(p.name for p in D.iterdir() if p.is_file() and p.name not in ('sw.js', 'config.js') and not p.name.startswith('.'))
v = hashlib.sha256(b''.join(n.encode() + (D / n).read_bytes() for n in F)).hexdigest()[:12]
(D / 'sw.js').write_text("""/* Made by build.py. Keeps the app itself on the phone so it opens with no connection. */
const V = 'wt-%s', F = %s;
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(F.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(K => Promise.all(K.filter(k => k.startsWith('wt-') && k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => { const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (/\\/(speed|android)\\//.test(u.pathname)) return;
  if (u.pathname.endsWith('/config.js')) return e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { const k = r.clone(); if (r.ok) caches.open(V).then(c => c.put('config.js', k)); return r; }).catch(() => caches.match('config.js')));
  e.respondWith(caches.open(V).then(c => c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true })).then(r => r || fetch(e.request))); });
""" % (v, json.dumps(['./', 'config.js'] + F)))
print('version', v)
