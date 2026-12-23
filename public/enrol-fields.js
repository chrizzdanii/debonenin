/* The NIN enrolment form, shared by the server (validation, downloads) and the step-by-step screen. */
(function (g) {
  const STATES = 'Abia,Adamawa,Akwa Ibom,Anambra,Bauchi,Bayelsa,Benue,Borno,Cross River,Delta,Ebonyi,Edo,Ekiti,Enugu,FCT,Gombe,Imo,Jigawa,Kaduna,Kano,Katsina,Kebbi,Kogi,Kwara,Lagos,Nasarawa,Niger,Ogun,Ondo,Osun,Oyo,Plateau,Rivers,Sokoto,Taraba,Yobe,Zamfara,Non-Nigerian'.split(',');
  /* key, label, step, required, max length */
  const FIELDS = [['surname', 'Surname', 0, 1, 40], ['firstname', 'First name', 0, 1, 40], ['othernames', 'Other names', 0, 0, 60], ['dob', 'Date of birth', 0, 1, 10],
    ['address', 'Address', 1, 1, 200], ['state', 'State of origin', 1, 1, 20], ['phone', 'Phone number', 2, 0, 14], ['email', 'Email address', 2, 0, 120], ['height', 'Height in cm', 2, 0, 3]];
  function check(f, keys) { // -> { form } or { bad }
    const out = {};
    for (const [k, label, , req, max] of FIELDS) {
      let v = String((f && f[k]) || '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim();
      if (keys && !keys.includes(k)) continue;
      if (!v) { if (req) return { bad: label + ' is required' }; out[k] = ''; continue; }
      if (v.length > max) return { bad: label + ' is too long' };
      if (/name/.test(k) && !/^\p{L}[\p{L}\p{M}' .-]*$/u.test(v)) return { bad: label + ' can only have letters' };
      if (k === 'dob') { const m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(v); if (m) v = m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0');
        const d = new Date(v + 'T00:00:00Z'); if (!/^\d{4}-\d\d-\d\d$/.test(v) || isNaN(d) || d.toISOString().slice(0, 10) !== v || v < '1900-01-01' || d > new Date()) return { bad: 'Date of birth must be a real date, as DD/MM/YYYY' }; }
      if (k === 'state') { const hit = STATES.find(s => s.toLowerCase() === v.toLowerCase().replace(/ state$/, '')); if (!hit) return { bad: 'Choose a valid state of origin' }; v = hit; }
      if (k === 'phone') { let d = v.replace(/\D/g, '').replace(/^234/, '0'); if (/^[789]\d{9}$/.test(d)) d = '0' + d; if (!/^0\d{10}$/.test(d)) return { bad: 'Phone number must be 11 digits' }; v = d; }
      if (k === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return { bad: 'Email address is not valid' };
      if (k === 'height' && !(+v >= 30 && +v <= 250)) return { bad: 'Height must be in centimetres, from 30 to 250' };
      out[k] = v;
    }
    return { form: out };
  }
  const api = { FIELDS, STATES, check };
  if (typeof module !== 'undefined') module.exports = api; else g.ENROL = api;

  /* ---------- the step-by-step screen ---------- */
  if (typeof document === 'undefined') return;
  const el = (t, a, ...k) => { const e = document.createElement(t); Object.assign(e, a); e.append(...k); return e; };
  api.open = (start, done) => {
    const vals = { ...start }, STEPS = ['Name and birth', 'Address and origin', 'Contact and height']; let step = 0;
    const d = el('dialog', { className: 'cd pad' }); d.style.cssText = 'width:min(520px,94vw);max-height:90vh;overflow:auto;border-radius:18px;margin:auto;border:0;accent-color:#5b21b6;background:var(--card,#fff);color:inherit';
    const draw = () => {
      const msg = el('div', { className: 'msg' }); msg.setAttribute('role', 'alert');
      const cells = FIELDS.filter(f => f[2] === step).map(([k, label, , req, max]) => {
        const i = k === 'state' ? el('select', {}, el('option', { value: '' }, 'Select state'), ...STATES.map(s => el('option', { value: s }, s))) : el('input', { type: k === 'dob' ? 'date' : k === 'email' ? 'email' : 'text', maxLength: max });
        if (k === 'phone' || k === 'height') i.inputMode = 'numeric';
        i.value = vals[k] || ''; i.oninput = () => { vals[k] = i.value; }; i.style.width = '100%';
        return el('label', { className: 'lbl' }, label + (req ? ' *' : ' (optional)'), el('div', { className: 'ig' }, i));
      });
      const back = el('button', { type: 'button', className: 'btn out' }, step ? 'Back' : 'Cancel'), next = el('button', { type: 'button', className: 'btn' }, step < 2 ? 'Next' : 'Save form');
      back.onclick = () => { if (step) { step--; draw(); } else d.close(); };
      next.onclick = () => { const r = check(vals, FIELDS.filter(f => f[2] === step).map(f => f[0])); if (r.bad) { msg.textContent = r.bad; return; } Object.assign(vals, r.form); if (step < 2) { step++; draw(); } else { done(check(vals).form); d.close(); } };
      const bar = el('progress', { max: 3, value: step + 1 }); bar.style.width = '100%';
      const row = el('div', {}, back, next); row.style.cssText = 'display:flex;gap:10px;justify-content:space-between;margin-top:14px';
      d.replaceChildren(el('h3', {}, 'NIN enrolment form'), el('p', { className: 'mut' }, 'Step ' + (step + 1) + ' of 3: ' + STEPS[step]), bar, ...cells, msg, row);
    };
    d.onclose = () => d.remove(); document.body.append(d); draw(); d.showModal();
  };
})(typeof window !== 'undefined' ? window : globalThis);
