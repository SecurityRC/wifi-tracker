'use strict';
/* Sign-in, offline storage and sync. Talks only to the wt_ functions in db/setup.sql. */
(() => {
const cfg = window.WT_CONFIG || {}, $ = i => document.getElementById(i);
const COLS = ['places', 'readings', 'issues', 'photos', 'splash', 'tally'];
const ls = { get(k) { try { return JSON.parse(localStorage.getItem('wtn.' + k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem('wtn.' + k, JSON.stringify(v)); } catch {} } };

/* IndexedDB, with memory as the fallback */
const mem = {};
const idb = new Promise(r => { try { const q = indexedDB.open('wifi-tracker', 1); q.onupgradeneeded = () => q.result.createObjectStore('kv'); q.onsuccess = () => r(q.result); q.onerror = () => r(null); } catch { r(null); } });
const tx = async (m, f) => { const d = await idb; if (!d) return null; return new Promise((ok, no) => { const t = d.transaction('kv', m), q = f(t.objectStore('kv')); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error); }); };
const kv = {
  async get(k) { try { const v = await tx('readonly', s => s.get(k)); if (v !== undefined && v !== null) return v; } catch {} return mem[k] ?? null; },
  async set(k, v) { mem[k] = v; try { await tx('readwrite', s => s.put(v, k)); } catch {} },
  async del(k) { delete mem[k]; try { await tx('readwrite', s => s.delete(k)); } catch {} },
  async keys() { try { const v = await tx('readonly', s => s.getAllKeys()); if (v) return v; } catch {} return Object.keys(mem); },
  async clear() { for (const k in mem) delete mem[k]; try { await tx('readwrite', s => s.clear()); } catch {} }
};

let token = ls.get('token'), remote = {}, cursor = 0, fresh = false, started = false, timer = 0, pulling = null, venueV = 0;
COLS.forEach(c => remote[c] = {});
const subs = {};
const snap = c => ({ docs: Object.entries(remote[c]).map(([id, v]) => ({ id, exists: true, data: () => v })), metadata: { fromCache: !fresh } });
const emit = L => L.forEach(c => subs[c]?.(snap(c)));

async function call(fn, args, ms = 15000) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms);
  try {
    const h = { apikey: cfg.key, 'Content-Type': 'application/json' };
    if (cfg.key.startsWith('eyJ')) h.Authorization = 'Bearer ' + cfg.key;
    const r = await fetch(cfg.url.replace(/\/+$/, '') + '/rest/v1/rpc/' + fn, { method: 'POST', headers: h, body: JSON.stringify(args), signal: ac.signal, cache: 'no-store' });
    if (!r.ok) throw { code: 'unavailable', status: r.status };
    const v = await r.json(); online(true); return v;
  } catch (e) { if (!e?.status) online(false); throw { code: 'unavailable', status: e?.status }; } finally { clearTimeout(t); }
}
function online(v) { if (NET.online === v) return; NET.online = v; NET.onstatus?.(); }
async function rpc(fn, args, ms) { const mine = token, r = await call(fn, { p_token: mine, ...args }, ms); if (r?.err === 'signin' && mine === token) expired(); return r; }
function expired() { if (!token) return; token = null; ls.set('token', null); NET.dead = true; gate('Your sign-in ended. Sign in again to send what is on this phone.'); }

const NET = window.NET = {
  user: ls.get('user'), online: navigator.onLine !== false, photos: 0, rpc,
  claude: { async use(n) {
    if (n === 'db') return { doc: p => ({ get: async () => ({ exists: true }), set: d => push('set', p, d), update: d => push('merge', p, d), delete: () => push('del', p, null) }),
      collection: c => ({ onSnapshot(f) { subs[c] = f; f(snap(c)); } }) };
    if (n === 'user') return { can: async () => true };
    if (n === 'assets') return NET.user.role === 'helper' ? null : { upload, delete: async id => { await kv.del('send-' + id); await kv.del('photo-' + id); count(); } };
    if (n === 'downloads') return { save };
    return null;
  } },
  async sink(d, signal) { const h = { apikey: cfg.key, 'Content-Type': 'application/json' }; if (cfg.key.startsWith('eyJ')) h.Authorization = 'Bearer ' + cfg.key;
    const r = await fetch(cfg.url.replace(/\/+$/, '') + '/rest/v1/rpc/wt_sink', { method: 'POST', headers: h, body: JSON.stringify({ p_token: token, p_data: d }), signal, cache: 'no-store' }); return r.ok && (await r.json()).ok === true; },
  pull, photo, sendPhotos, setVenue, signOut
};

async function push(op, path, data) {
  const [c, id] = path.split('/'), r = await rpc('wt_push', { p_op: op, p_coll: c, p_id: id, p_data: data });
  if (r.err) throw { code: r.err === 'signin' ? 'revoked' : r.err === 'full' ? 'quota_exceeded' : 'invalid_argument' };
  if (op === 'del') delete remote[c][id];
  else remote[c][id] = op === 'set' ? data : { ...remote[c][id], ...data, ...(data.needs ? { needs: { ...remote[c][id]?.needs, ...data.needs } } : {}) };
  emit([c]); next(400);
}
function next(ms) { clearTimeout(timer); timer = setTimeout(() => { if (document.hidden) return next(15000); pull(); }, ms); }
function pull() { return pulling || (pulling = (async () => {
  try {
    if (!token) return;
    for (;;) {
      const r = await rpc('wt_pull', { p_since: cursor }); if (r.err) return;
      if (r.reset || (NET.user && NET.user.role !== r.role)) { const was = NET.user?.role; cursor = 0; COLS.forEach(c => remote[c] = {}); NET.user = { id: r.id, name: r.name, role: r.role }; ls.set('user', NET.user);
        if (was !== r.role) { await kv.del('docs'); if (r.role === 'helper') await kv.del('venue'); if (started) return location.reload(); } continue; }
      const T = new Set(); r.docs.forEach(([c, id, d]) => { if (!remote[c]) return; T.add(c); d ? remote[c][id] = d : delete remote[c][id]; });
      cursor = r.seq; venueV = r.venue || 0;
      const first = !fresh; if (r.more) continue; fresh = true;
      if (T.size || first) { await kv.set('docs', { remote, cursor }); emit(first ? COLS : [...T]); }
      break;
    }
    const v = await kv.get('venue');
    if (venueV && v?.v !== venueV) { const f = await rpc('wt_file_get', { p_id: 'venue' }, 60000); const d = venue(f.data); if (d) { await kv.set('venue', { v: venueV, d }); if (started && !v) location.reload(); } }
    sendPhotos();
  } catch {} finally { pulling = null; next(NET.online ? 15000 : 8000); }
})()); }

/* the floor plan file holds the picture and where the rooms are */
function venue(t) { try { const d = typeof t === 'string' ? JSON.parse(t) : t, n = v => v === undefined || Number.isFinite(v);
  if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(d.img) || !(d.AR > .1 && d.AR < 10) || !Array.isArray(d.P) || !Array.isArray(d.R)) return null;
  if (d.L !== undefined && !(Array.isArray(d.L) && d.L.length < 9 && d.L.every(l => typeof l.name === 'string' && [l.x, l.y, l.w, l.h].every(Number.isFinite)))) return null;
  if (!d.P.every(p => /^[\w-]{1,40}$/.test(p.id) && typeof p.name === 'string' && n(p.x) && n(p.y) && n(p.n)) || !d.R.every(r => r.length === 3 && r.every(Number.isFinite))) return null;
  return d; } catch { return null; } }
async function setVenue(f) { try { const t = await f.text(); if (!venue(t)) return 'That is not a floor plan file for this app.'; const r = await rpc('wt_file_put', { p_id: 'venue', p_data: t }, 90000); if (r.err) return r.err === 'denied' ? 'Only an admin can do that.' : 'The file was not accepted.'; await kv.del('venue'); await pull(); const v = await kv.get('venue'); if (v) location.reload(); return 'Saved. It will appear after the next sync.'; } catch { return 'The upload did not finish. Try again when the connection is better.'; } }

/* photos wait on the phone until they can be sent */
const count = async () => { NET.photos = (await kv.keys()).filter(k => String(k).startsWith('send-')).length; NET.onstatus?.(); };
async function upload(b) { const u = await new Promise((r, j) => { const f = new FileReader(); f.onload = () => r(f.result); f.onerror = j; f.readAsDataURL(b); }); const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8); await kv.set('photo-' + id, u); await kv.set('send-' + id, 1); await count(); sendPhotos(); return { id }; }
let sending = false;
async function sendPhotos() { if (sending || !token) return; sending = true; try { for (const k of (await kv.keys()).filter(k => String(k).startsWith('send-'))) { const id = k.slice(5), u = await kv.get('photo-' + id); if (u) { const r = await rpc('wt_file_put', { p_id: 'photo-' + id, p_data: u }, 60000); if (r.err === 'signin') break; } await kv.del(k); } } catch {} finally { sending = false; count(); } }
async function photo(id) { let u = await kv.get('photo-' + id); if (!u) { try { u = (await rpc('wt_file_get', { p_id: 'photo-' + id }, 60000)).data; if (u) await kv.set('photo-' + id, u); } catch {} } return /^data:image\/jpeg;base64,/.test(u || '') ? u : null; }
async function save({ filename, data }) { if (window.WTRadio) { if (!WTRadio.save(filename, filename.endsWith('.csv') ? 'text/csv' : 'application/json', data)) throw 0; return; } const b = new Blob([data], { type: filename.endsWith('.csv') ? 'text/csv' : 'application/json' }), f = new File([b], filename, { type: b.type });
  if (navigator.standalone && navigator.canShare?.({ files: [f] })) { try { return await navigator.share({ files: [f] }); } catch (e) { if (e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }

async function wipe() { await kv.clear(); try { Object.keys(localStorage).filter(k => k.startsWith('wt.') || k.startsWith('wtn.')).forEach(k => localStorage.removeItem(k)); } catch {} }
async function signOut() { const t = token; token = null; try { await call('wt_signout', { p_token: t }, 5000); } catch {} await wipe(); location.reload(); }

const waiting = async () => { let n = 0; try { n = JSON.parse(localStorage.getItem('wt.box') || '[]').length; } catch {} return n + (await kv.keys()).filter(k => String(k).startsWith('send-')).length; };
function gate(msg) { document.querySelectorAll('dialog[open]').forEach(d => d.close()); $('app').hidden = true; $('gate').hidden = false; if (msg) $('gt').textContent = msg; if (NET.user) $('g_name').value = NET.user.name; }
let drop = '';
$('gf').onsubmit = async e => { e.preventDefault(); const n = $('g_name').value.trim(), p = $('g_code').value.trim(), E = $('ge'); E.textContent = ''; if (!n || !p) return;
  const w = NET.user && NET.user.name.toLowerCase() !== n.toLowerCase() ? await waiting() : 0;
  if (w && drop !== n) { drop = n; return E.textContent = `${NET.user.name} has ${w} unsent entries on this phone. Sign in as ${NET.user.name} to send them, or press Sign in again to discard them.`; }
  $('gb').disabled = true;
  try { const r = await call('wt_signin', { p_name: n, p_pin: p });
    if (r.err) { E.textContent = r.err === 'locked' ? `Too many tries. Wait ${r.minutes} minutes, or ask an admin for a new PIN.` : 'That name and PIN do not match.'; $('g_code').value = ''; $('gb').disabled = false; return; }
    if (NET.user && NET.user.id !== r.id) await wipe();
    ls.set('token', r.token); ls.set('user', { id: r.id, name: r.name, role: r.role }); location.reload();
  } catch (x) { E.textContent = x.status ? 'The database did not accept the request. Check the setup.' : 'No connection. You need to be online to sign in.'; $('gb').disabled = false; } };

/* installing: Android can ask directly, iPhones need the Share menu */
let ask = null;
const installed = () => !!window.WTRadio || navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const showInstall = () => document.querySelectorAll('[data-install]').forEach(b => b.hidden = installed());
addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; });
addEventListener('appinstalled', () => document.querySelectorAll('[data-install]').forEach(b => b.hidden = true));
NET.howTo = () => { const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return ios ? '<ol><li>Open this page in <b>Safari</b>.</li><li>Tap <b>Share</b>, the square with an arrow. It may be inside the <b>...</b> menu.</li><li>Scroll down and tap <b>Add to Home Screen</b>.</li><li>Tap <b>Add</b>, then open the new icon and sign in there.</li></ol>'
    : '<ol><li>Open this page in <b>Chrome</b>.</li><li>Tap the menu, the three dots.</li><li>Tap <b>Add to Home screen</b> or <b>Install app</b>.</li><li>Open the new icon.</li></ol>'; };
NET.install = async show => { if (ask) { const a = ask; ask = null; a.prompt(); await a.userChoice.catch(() => {}); return; } show(NET.howTo()); };
$('gf').querySelector('[data-install]').onclick = () => NET.install(h => { $('how').hidden = false; $('how').innerHTML = h; });
showInstall();

async function begin() {
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    // pick up a new version by itself, but never in the middle of a test or a form
    const old = !!navigator.serviceWorker.controller; let due = false; const swap = () => { if (due && !document.querySelector('dialog[open]') && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName)) { due = false; location.reload(); } };
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (old) { due = true; swap(); } }); setInterval(swap, 3000);
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => { const u = () => { if (!document.hidden) r.update().catch(() => {}); }; document.addEventListener('visibilitychange', u); setInterval(u, 600000); }).catch(() => {});
  }
  if (!cfg.url || !cfg.key) { gate('This app is not connected to its database yet. Follow the setup steps in the README.'); $('gf').querySelectorAll('label,button').forEach(x => x.hidden = true); return; }
  if (/^sb_secret_/.test(cfg.key)) { gate('Setup problem: config.js holds a secret key. Remove it and use the publishable key.'); return; }
  if (!token || !NET.user) return gate();
  const c = await kv.get('docs'); if (c) { COLS.forEach(k => remote[k] = c.remote[k] || {}); cursor = c.cursor || 0; }
  let v = await kv.get('venue'); if (!v && NET.user.role !== 'helper') { await pull(); if (!token) return; v = await kv.get('venue'); }
  await count(); started = true; $('app').hidden = false; startApp(v?.d || { P: [], R: [], AR: .7 }); pull();
}
addEventListener('online', () => { pull(); sendPhotos(); }); addEventListener('offline', () => online(false));
document.addEventListener('visibilitychange', () => { if (!document.hidden) pull(); });
begin();
})();
