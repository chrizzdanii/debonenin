/* Small "recent activity" notice. Real events only (see activity.js on the server). Each one is shown once per visit. */
(() => {
  if (window.__dvAct) return; window.__dvAct = 1;
  // Live Analytics heartbeat
  let vid, last = '';
  try { vid = localStorage.getItem('dv_vid'); if (!vid) localStorage.setItem('dv_vid', vid = Math.random().toString(36).slice(2, 14)); } catch {}
  vid = vid || Math.random().toString(36).slice(2, 14);
  const beat = () => {
    if (document.hidden) return;
    const p = location.pathname + (location.hash.startsWith('#/') ? location.hash : ''), view = p !== last; last = p;
    let r = ''; try { r = new URL(document.referrer).hostname; if (r === location.hostname) r = ''; } catch {}
    fetch('/api/live', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ v: vid, p, r, view }), keepalive: true }).catch(() => {});
  };
  window.dvAssist = (kind, q, ok) => fetch('/api/assist', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ v: vid, kind, q, ok }), keepalive: true }).catch(() => {});
  beat(); setInterval(beat, 25000); addEventListener('hashchange', beat); document.addEventListener('visibilitychange', beat);
  const store = (k, v) => { try { return v === undefined ? sessionStorage.getItem(k) : sessionStorage.setItem(k, v); } catch { return null; } };
  if (store('dv_act_off')) return;
  const css = document.createElement('style');
  css.textContent = '.dvact{position:fixed;left:14px;bottom:14px;z-index:60;display:flex;gap:10px;align-items:center;max-width:min(320px,calc(100vw - 96px));padding:10px 8px 10px 14px;border-radius:14px;background:#fff;color:#1b1530;border:1px solid #d9d0f2;box-shadow:0 12px 30px -12px rgba(30,10,80,.35);font:13px/1.35 Figtree,system-ui,sans-serif;animation:dvact .35s ease}'
    + '.dvact i{width:9px;height:9px;border-radius:50%;background:#0e9f6e;flex:none}.dvact b{display:block;font-weight:700}.dvact small{color:#6f6888}.dvact button{border:0;background:none;color:#6f6888;font-size:19px;line-height:1;padding:6px;cursor:pointer}'
    + '.dvact.app{left:auto;right:14px;bottom:auto;top:calc(74px + env(safe-area-inset-top,0px))}[data-theme=dark] .dvact{background:#181230;color:#f0ecff;border-color:#2f2556}[data-theme=dark] .dvact small,[data-theme=dark] .dvact button{color:#a39bc8}'
    + '@media(max-width:700px){.dvact,.dvact.app{left:14px;right:14px;bottom:auto;max-width:none;top:calc(132px + env(safe-area-inset-top,0px))}.dvact div{flex:1}}'
    + '@keyframes dvact{from{opacity:0;transform:translateY(8px)}}@media(prefers-reduced-motion:reduce){.dvact{animation:none}}';
  document.head.append(css);
  const ago = t => { if (Date.now() - new Date(t) < 90000) return 'just now'; const m = Math.max(1, Math.round((Date.now() - new Date(t)) / 60000)); return m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' hr ago' : Math.round(m / 1440) + ' day(s) ago'; };
  const busy = () => document.hidden || document.querySelector('.modal,.chatp:not([hidden])') || /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName) || /#\/(a\/|transfer)/.test(location.hash);
  let shown = []; try { shown = JSON.parse(store('dv_act_seen') || '[]'); } catch {}
  let list = [], fetched = 0;
  const show = e => {
    const box = document.createElement('div'); box.className = 'dvact' + (document.getElementById('root') ? ' app' : ''); box.setAttribute('role', 'status');
    const dot = document.createElement('i'), body = document.createElement('div'), t = document.createElement('b'), s = document.createElement('small'), x = document.createElement('button');
    t.textContent = e.text; s.textContent = e.msg ? 'From DEBONE' : e.day ? 'At our office \u00b7 ' + new Date(e.at).toLocaleDateString('en-NG', { day: 'numeric', month: 'short' }) : ago(e.at); body.append(t, s);
    x.type = 'button'; x.textContent = '\u00d7'; x.setAttribute('aria-label', 'Stop showing recent activity'); x.onclick = () => { store('dv_act_off', '1'); box.remove(); list = []; };
    box.append(dot, body, x); document.body.append(box); setTimeout(() => box.remove(), 5000);
  };
  const tick = async () => {
    if (store('dv_act_off')) return;
    if (!busy()) {
      if (Date.now() - fetched > 30000) { fetched = Date.now(); try { const r = await (await fetch('/api/activity', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).json(); list = r.rows || []; } catch {} }
      const left = list.filter(v => !shown.includes(v.at + v.text)), e = left.find(v => !v.day && !v.msg && Date.now() - new Date(v.at) < 10 * 60000) || left[Math.floor(Math.random() * left.length)]; // brand-new ones jump the queue
      if (e) { shown = shown.concat(e.at + e.text).slice(-80); store('dv_act_seen', JSON.stringify(shown)); show(e); }
    }
    setTimeout(tick, 6000 + Math.random() * 4000);
  };
  setTimeout(tick, 6000);
})();
