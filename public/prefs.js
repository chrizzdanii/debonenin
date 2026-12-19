/* DEBONE Digital Hub - personal settings kept on this device: notification sound, vibration, and the floating voice button
   (show or hide, and where it sits). Loaded before app.js. Nothing here is sent to the server. */
window.PREFS = (() => {
  const KEY = 'dv_prefs_v1', DEF = { sound: true, tone: 'chime', vol: 0.7, vibrate: true, mic: true, pos: null };
  let P = null, ctx = null;
  const load = () => { if (P) return P; try { P = { ...DEF, ...(JSON.parse(localStorage.getItem(KEY) || '{}') || {}) }; } catch { P = { ...DEF }; } return P; };
  const save = o => { P = { ...load(), ...o }; try { localStorage.setItem(KEY, JSON.stringify(P)); } catch { /* private mode: lasts until the page closes */ } return P; };
  const get = () => load();

  /* ---------- sound (made with the browser's own audio, so there is no file to download) ---------- */
  const TONES = { chime: 'Chime', bell: 'Bell', pop: 'Pop', soft: 'Soft' };
  const ac = () => { if (!ctx) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return null; try { ctx = new A(); } catch { return null; } } if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return ctx; };
  const unlock = () => { ac(); }; // browsers only allow sound after the person has touched the page once
  ['pointerdown', 'keydown', 'touchstart'].forEach(e => addEventListener(e, unlock, { once: true, passive: true }));
  function note(c, f, t0, dur, vol, type) {
    const o = c.createOscillator(), g = c.createGain(); o.type = type || 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(c.destination); o.start(t0); o.stop(t0 + dur + 0.05);
  }
  function play(tone, vol) {
    const c = ac(); if (!c) return false; const t = c.currentTime + 0.02, v = Math.min(1, Math.max(0.05, vol == null ? load().vol : vol)) * 0.5;
    if (tone === 'bell') { [880, 1760, 2640].forEach((f, i) => note(c, f, t, 1.3, v / (1 + i * 1.6))); }
    else if (tone === 'pop') { note(c, 520, t, 0.09, v, 'triangle'); note(c, 780, t + 0.07, 0.12, v, 'triangle'); }
    else if (tone === 'soft') { note(c, 523.25, t, 0.5, v * 0.8); note(c, 659.25, t + 0.18, 0.7, v * 0.8); }
    else { note(c, 659.25, t, 0.28, v); note(c, 880, t + 0.16, 0.34, v); note(c, 1318.5, t + 0.34, 0.55, v * 0.9); } // chime
    return true;
  }
  function ping() { // a new notification arrived
    const p = load();
    if (p.sound) play(p.tone);
    if (p.vibrate && navigator.vibrate) { try { navigator.vibrate([140, 70, 140]); } catch { /* not allowed */ } }
  }

  /* ---------- the floating voice button: shows on every page once signed in, and can be dragged anywhere ---------- */
  let fab = null;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  function place() {
    if (!fab) return; const w = fab.offsetWidth || 54, hgt = fab.offsetHeight || 54, W = innerWidth, H = innerHeight, p = load().pos;
    let x, y;
    if (p && typeof p.fx === 'number') { x = p.fx * (W - w); y = p.fy * (H - hgt); } else { x = W - w - 16; y = H - hgt - (W <= 900 ? 150 : 96); } // default: just above the Ask button
    fab.style.left = clamp(x, 6, Math.max(6, W - w - 6)) + 'px'; fab.style.top = clamp(y, 6, Math.max(6, H - hgt - 6)) + 'px';
  }
  function savePos() { const w = fab.offsetWidth, hgt = fab.offsetHeight, W = innerWidth, H = innerHeight; save({ pos: { fx: clamp(parseFloat(fab.style.left) / Math.max(1, W - w), 0, 1), fy: clamp(parseFloat(fab.style.top) / Math.max(1, H - hgt), 0, 1) } }); }
  function mountMic() {
    const on = load().mic && typeof ME !== 'undefined' && ME && typeof VOICE !== 'undefined';
    if (!on) { if (fab) { fab.remove(); fab = null; } return; }
    if (fab && document.body.contains(fab)) return place();
    fab = h('button', { class: 'vfab', type: 'button', 'aria-label': 'Voice help: tell me what you are looking for', title: 'Voice help. Hold and drag to move me.' }, ic('mic', 24));
    let sx = 0, sy = 0, ox = 0, oy = 0, drag = false, down = false;
    fab.addEventListener('pointerdown', e => { down = true; drag = false; sx = e.clientX; sy = e.clientY; ox = parseFloat(fab.style.left) || 0; oy = parseFloat(fab.style.top) || 0; try { fab.setPointerCapture(e.pointerId); } catch { /* ok */ } });
    fab.addEventListener('pointermove', e => {
      if (!down) return; const dx = e.clientX - sx, dy = e.clientY - sy; if (!drag && Math.hypot(dx, dy) < 7) return; drag = true; fab.classList.add('drag');
      fab.style.left = clamp(ox + dx, 6, innerWidth - fab.offsetWidth - 6) + 'px'; fab.style.top = clamp(oy + dy, 6, innerHeight - fab.offsetHeight - 6) + 'px'; e.preventDefault();
    });
    const end = () => { if (!down) return; down = false; fab.classList.remove('drag'); if (drag) { savePos(); setTimeout(() => { drag = false; }, 0); } };
    fab.addEventListener('pointerup', end); fab.addEventListener('pointercancel', end);
    fab.addEventListener('click', e => { if (drag) { e.preventDefault(); return; } VOICE.open(); });
    fab.addEventListener('keydown', e => { const k = { ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] }[e.key]; if (!k) return; e.preventDefault(); fab.style.left = clamp((parseFloat(fab.style.left) || 0) + k[0], 6, innerWidth - fab.offsetWidth - 6) + 'px'; fab.style.top = clamp((parseFloat(fab.style.top) || 0) + k[1], 6, innerHeight - fab.offsetHeight - 6) + 'px'; savePos(); });
    document.body.append(fab); place();
  }
  addEventListener('resize', () => place());
  const resetPos = () => { save({ pos: null }); place(); };

  /* ---------- the settings card (Profile Settings) ---------- */
  function card() {
    const p = load(), saved = () => toast('Saved on this device');
    const sw = (label, sub, key, after) => { const i = h('input', { type: 'checkbox', 'aria-label': label }); i.checked = !!p[key]; i.onchange = () => { save({ [key]: i.checked }); if (after) after(i.checked); saved(); }; return h('label', { class: 'prow' }, h('span', {}, h('b', {}, label), h('small', {}, sub)), i); };
    const tone = h('select', { 'aria-label': 'Notification sound' }, Object.entries(TONES).map(([k, v]) => h('option', { value: k }, v))); tone.value = p.tone;
    const vol = h('input', { type: 'range', min: '10', max: '100', step: '5', value: String(Math.round(p.vol * 100)), 'aria-label': 'Volume' });
    tone.onchange = () => { save({ tone: tone.value }); play(tone.value); saved(); }; vol.onchange = () => { save({ vol: +vol.value / 100 }); play(load().tone); saved(); };
    const test = h('button', { class: 'btn out sm', type: 'button', on: { click: () => { if (!play(load().tone)) toast('Sound is not available in this browser.'); } } }, ic('bell', 15), 'Play test sound');
    const reset = h('button', { class: 'btn out sm', type: 'button', on: { click: () => { resetPos(); toast('Voice button moved back'); } } }, 'Move voice button back');
    return h('div', { class: 'cd pad', style: 'max-width:520px;margin-top:16px' }, h('h3', { class: 'mh' }, ic('bell', 17), 'Alerts and voice'), h('p', { class: 'mut', style: 'margin:0 0 6px;font-size:13px' }, 'These settings are saved on this phone or computer.'),
      sw('Notification sound', 'Play a sound when a new notification arrives.', 'sound'),
      h('div', { class: 'prow col' }, h('span', {}, h('b', {}, 'Sound type and volume')), h('div', { style: 'display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:8px' }, h('div', { class: 'ig', style: 'flex:1;min-width:140px' }, tone), vol, test)),
      sw('Vibrate', 'Vibrate your phone with the sound (phones only).', 'vibrate'),
      sw('Voice help button', 'Show the round mic button on every page. Drag it to where you like.', 'mic', () => mountMic()),
      h('div', { style: 'margin-top:10px' }, reset));
  }
  return { get, save, play, ping, unlock, mountMic, resetPos, card, TONES };
})();
