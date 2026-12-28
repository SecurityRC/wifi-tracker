'use strict';
/* One-button Wi-Fi test. Downloads come from this site, uploads go to our own database function, which throws them away.
   No browser lets a page read signal strength or channel interference, so this measures what those do to the connection. */
window.speedTest = (NET, { show, signal }) => (async () => {
  const now = () => performance.now(), mean = a => a.reduce((x, y) => x + y, 0) / a.length, med = a => [...a].sort((x, y) => x - y)[a.length >> 1];
  const stop = () => { if (signal.aborted) throw { stop: true }; }, bust = () => '?t=' + Date.now().toString(36) + Math.random().toString(36).slice(2);
  const timed = async (f, ms) => { const c = new AbortController(), t = setTimeout(() => c.abort(), ms), a = () => c.abort(); signal.addEventListener('abort', a); try { return await f(c.signal); } finally { clearTimeout(t); signal.removeEventListener('abort', a); } };
  const ping = ms => timed(async s => { const t = now(), r = await fetch('speed/ping.txt' + bust(), { cache: 'no-store', signal: s }); if (!r.ok || (await r.text()).trim() !== 'ok') throw 0; return now() - t; }, ms);

  // 1. delay, and how many small requests go missing
  show('Checking the connection', .03);
  let up = false; for (let i = 0; i < 3 && !up; i++) { stop(); try { await ping(4000); up = true; } catch {} }
  stop(); if (!up) { let other = false; try { other = await timed(s => NET.sink('x', s), 5000); } catch {} stop(); if (other) throw 0; return { conn: 'no', auto: 1 }; }
  const P = []; let lost = 0; const N = 20;
  for (let i = 0; i < N; i++) { stop(); try { P.push(await ping(2500)); } catch { stop(); lost++; } show('Checking for dropouts', .05 + .2 * (i + 1) / N); await new Promise(r => setTimeout(r, 120)); }
  // phones resend lost data on their own, so a dropout usually shows as one reply far slower than the rest
  if (P.length) { const m = med(P); lost += P.filter(v => v > m * 3 && v > m + 150).length; }
  if (P.length < 3) return { conn: 'yes', auto: 1, lost: Math.round(lost / N * 100), stab: 'bad' };
  const jit = mean(P.slice(1).map((v, i) => Math.abs(v - P[i])));

  // speed over a few seconds, skipping the slow start. Returns Mbps and how uneven it was
  const run = async (label, from, secs, cap, lanes, lane) => {
    const t0 = now(), S = []; let bytes = 0, over = false, fails = 0; const add = n => { bytes += n; S.push([now() - t0, n]); };
    const done = () => over || signal.aborted || (bytes && now() - t0 > secs * 1000) || bytes >= cap, c = new AbortController(), end = () => { over = true; c.abort(); };
    signal.addEventListener('abort', end); // on a very slow link, wait for the first piece instead of reporting zero
    let clock = setTimeout(() => { if (bytes) return end(); const t = setInterval(() => { if (bytes || over || now() - t0 > 15000) { clearInterval(t); end(); } }, 100); }, secs * 1000);
    const tick = setInterval(() => { const s = (now() - t0) / 1000; show(label, from + .35 * Math.min(1, s / secs), bytes * 8 / 1e6 / Math.max(.3, s)); }, 200);
    await Promise.all(Array.from({ length: lanes }, async () => { while (!done() && fails < 4) try { await lane(add, c.signal, done); } catch { if (!done()) fails++; } }));
    clearTimeout(clock); clearInterval(tick); signal.removeEventListener('abort', end); stop();
    const T = S.length ? S[S.length - 1][0] : 0, warm = T > 3000 ? 1500 : T > 1500 ? 700 : 0, k = S.filter(x => x[0] > warm), b = k.reduce((a, x) => a + x[1], 0);
    const mbps = b && T > warm ? b * 8 / 1000 / (T - warm) : 0;
    const w = []; k.forEach(([t, n]) => { const i = Math.floor((t - warm) / 500); w[i] = (w[i] || 0) + n; }); const W = Array.from(w, v => v || 0).slice(0, -1), m = W.length ? mean(W) : 0;
    return { mbps: Math.round(mbps * 10) / 10, wob: W.length > 3 && m ? Math.sqrt(mean(W.map(v => (v - m) ** 2))) / m : 0 };
  };
  // 2. download, with a delay check while it is busy
  const L = []; let busy = true;
  const side = (async () => { while (busy) { try { L.push(await ping(3000)); } catch {} await new Promise(r => setTimeout(r, 350)); } })();
  const D = await run('Download', .27, 5, 3e7, 3, async (add, s) => { const r = await fetch('speed/4mb.bin' + bust(), { cache: 'no-store', signal: s }); if (!r.ok) throw 0; const g = r.body.getReader(); for (;;) { const x = await g.read(); if (x.done) return; add(x.value.length); } }).finally(() => { busy = false; });
  await side; stop();
  // 3. upload, in pieces that grow while they go quickly
  const pool = new Uint8Array(65536); crypto.getRandomValues(pool); let txt = btoa(String.fromCharCode(...pool.subarray(0, 48000))); while (txt.length < 1.2e6) txt += txt;
  let size = 16000;
  const U = await run('Upload', .63, 5, 1.6e7, 3, async (add, s) => { const n = size, t = now(); if (!await NET.sink(txt.slice(0, n), s)) throw 0; add(n); if (now() - t < 500 && size < 1e6) size = Math.min(1e6, size * 2); });

  const o = { conn: 'yes', auto: 1, down: D.mbps, up: U.mbps, ping: Math.round(med(P)), jit: Math.round(jit), lost: Math.round(lost / N * 100) };
  if (L.length) o.load = Math.round(med(L));
  o.stab = lost > 3 || jit > 100 ? 'bad' : lost > 0 || jit > 30 || D.wob > .7 ? 'some' : 'ok';
  show('Done', 1); return o;
})();
