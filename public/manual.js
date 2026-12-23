/* DEBONE Digital Hub - NIN modification services (NIN modification, attestation, DOB above 5 years, IPE modification clearance,
   self-service modification, modification after delinking), "My modification requests", and the admin page for the team.
   Server side: manual.js. Loaded before app.js; uses its helpers (h, ic, N, api, crumb, titleRow, emptyBox, toast, fmt, copyBtn, modal ...). */
window.MAN = (() => {
  const SVC = [['bvnmod', 'BVN Modification', 'shield'], ['modify', 'NIN Modification', 'badge'], ['attest', 'NIN Attestation', 'file'], ['dobold', 'NIN DOB (above 5 years)', 'clock'], ['ipemod', 'IPE Modification Clearance', 'shield'], ['selfmod', 'Self Service Modification', 'finger'], ['delink', 'Modification After Delinking', 'user']];
  const put = (el, ...kids) => el.replaceChildren(...kids.flat(9).filter(x => x != null && x !== false));
  const tiles = () => SVC.map(s => ({ id: s[0], t: s[1], i: s[2], hot: 0, tab: s[0] === 'bvnmod' ? 'Identity' : 'NIN Agency' }));
  const navItems = () => [...SVC.map(s => [s[0], s[1], s[2]]), ['modjobs', 'My Modification Requests', 'list']];
  let CAT = null, catAt = 0;
  const load = async force => { if (!force && CAT && Date.now() - catAt < 15000) return CAT; const r = await api('manual/catalog'); if (r.ok) { CAT = r; catAt = Date.now(); } return r; };
  const newOp = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('');

  /* ---------- popups ---------- */
  function popup(title, body, buttons, o = {}) {
    const box = h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': title, style: 'z-index:1250' }, h('div', { class: 'cd pad mbox', style: o.wide ? 'max-width:560px' : '' },
      h('h2', { style: 'margin:0 0 8px;font-size:19px' }, title), h('div', { class: o.scroll ? 'mscroll' : '' }, body), h('div', { style: 'display:flex;gap:10px;flex-wrap:wrap;margin-top:16px' }, buttons.map(b => b))));
    const close = () => { box.remove(); document.removeEventListener('keydown', key); }, key = e => { if (e.key === 'Escape' && !o.sticky) close(); };
    if (!o.sticky) box.addEventListener('click', e => { if (e.target === box) close(); });
    document.addEventListener('keydown', key); document.body.append(box); return { box, close };
  }
  const btn = (label, cls, fn) => h('button', { class: 'btn ' + (cls || ''), type: 'button', on: { click: fn } }, label);
  function consent(c) { // resolves true when the customer agrees
    return new Promise(res => {
      const list = h('ol', { class: 'cons' }, c.items.map(([t, x]) => h('li', {}, h('b', {}, t + '. '), x)));
      const p = popup(c.title, h('div', {}, h('p', { class: 'mut', style: 'margin:0 0 12px' }, c.intro), list), [], { wide: true, scroll: true, sticky: true });
      const no = btn('Not agreed', 'out', () => { p.close(); toast('You need to agree to use this service. Taking you back to the dashboard.'); location.hash = '#/dashboard'; res(false); }), yes = btn('I agree', '', async () => { yes.disabled = true; const x = await api('manual/consent', { ver: c.ver }); if (!x.ok) { yes.disabled = false; toast(x.msg || 'Could not save. Try again.'); return; } if (CAT) CAT.accepted = true; p.close(); res(true); });
      p.box.querySelector('.mbox > div:last-child').append(yes, no); yes.focus();
    });
  }
  function choose(title, text, options) { // options: [[value,label,sub]] -> resolves a value or null
    return new Promise(res => {
      const list = h('div', { class: 'mtiles', style: 'grid-template-columns:1fr' });
      let p; options.forEach(([v, l, s]) => list.append(h('button', { type: 'button', class: 'mtile', on: { click: () => { p.close(); res(v); } } }, h('div', {}, h('b', {}, l), s ? h('small', {}, s) : null), h('span', { class: 'rd' }))));
      p = popup(title, h('div', {}, h('p', { class: 'mut', style: 'margin:0 0 12px' }, text), list), [btn('Cancel', 'out', () => { p.close(); res(null); })], { sticky: true });
    });
  }

  /* ---------- the request form ---------- */
  const todayIso = () => new Date().toISOString().slice(0, 10);
  const fileData = f => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok({ name: f.name, dataUrl: r.result }); r.onerror = no; r.readAsDataURL(f); });
  function input(d, states) {
    const a = { 'aria-label': d.label, maxlength: d.max, autocomplete: 'off' };
    if (d.type === 'select' || d.type === 'state') { const s = h('select', { 'aria-label': d.label }, h('option', { value: '' }, d.ph || 'Select'), (d.type === 'state' ? states : d.opts).map(o => h('option', { value: o }, o))); return s; }
    if (d.type === 'file') return h('input', { type: 'file', accept: 'image/jpeg,image/png,application/pdf', 'aria-label': d.label });
    if (d.type === 'date') return h('input', { type: 'date', max: todayIso(), min: '1900-01-01', 'aria-label': d.label });
    if (d.type === 'bvn') return h('input', { ...a, inputmode: 'numeric', maxlength: 11, placeholder: d.ph });
    if (d.type === 'nin') return h('input', { ...a, inputmode: 'numeric', maxlength: 14, placeholder: d.ph || '11-digit NIN' });
    if (d.type === 'npc') return h('input', { ...a, maxlength: 24, autocapitalize: 'characters', spellcheck: 'false', placeholder: d.ph || 'e.g. AB123456789012345' });
    if (d.type === 'postal') return h('input', { ...a, inputmode: 'numeric', maxlength: 6, placeholder: d.ph || '6-digit postal code' });
    if (d.type === 'phone') return h('input', { ...a, inputmode: 'tel', placeholder: d.ph });
    if (d.type === 'email') return h('input', { ...a, type: 'email', inputmode: 'email', placeholder: d.ph || '' });
    if (d.type === 'secret') return h('input', { ...a, type: 'password', autocomplete: 'new-password', placeholder: d.ph || '' });
    if (d.type === 'track') return h('input', { ...a, autocapitalize: 'characters', placeholder: d.ph });
    return h('input', { ...a, placeholder: d.ph || '' });
  }
  /* Same format rules as the server (manual.js). The server always checks again; this only tells the customer early. */
  const NPC_RE = /^[A-Z]{2}\d{15}$/;
  /* same rules as validators.js on the server (tests/validators.test.js checks that both copies agree) */
  const patterned = d => { d = String(d); if (d.length < 6) return false; if (/^(\d)\1+$/.test(d)) return true; let up = true, down = true; for (let i = 1; i < d.length; i++) { const st = (Number(d[i]) - Number(d[i - 1]) + 10) % 10; if (st !== 1) up = false; if (st !== 9) down = false; } if (up || down) return true; for (let p = 2; p <= 3; p++) if (d.length >= p * 3 && d.split('').every((c, i) => c === d[i % p])) return true; return false; };
  const checkNpc = raw => { const v = String(raw == null ? '' : raw).replace(/[\s\-]/g, '').toUpperCase(); if (!NPC_RE.test(v)) return { err: 'The NPC certificate number must be 17 characters: 2 letters followed by 15 digits, exactly as printed on the certificate.' }; if (patterned(v.slice(2))) return { err: 'That does not look like a real NPC certificate number. Copy it exactly from the certificate.' }; return { v }; };
  const checkPostal = raw => { const v = String(raw == null ? '' : raw).replace(/[\s\-]/g, ''); if (!/^\d{6}$/.test(v)) return { err: 'The postal code must be exactly 6 digits.' }; if (/^(\d)\1+$/.test(v)) return { err: 'That does not look like a real postal code.' }; return { v }; };
  function fix(d, el) { // tidy what is typed as they type
    if (d.type === 'npc') el.value = el.value.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 17);
    else if (d.type === 'postal') el.value = el.value.replace(/\D/g, '').slice(0, 6);
    else if (d.type === 'bvn') el.value = el.value.replace(/[^\d]/g, '').slice(0, 11);
    else if (d.type === 'nin') el.value = el.value.replace(/[^\d]/g, '').slice(0, 11);
  }
  function bad(d, raw) { // returns a message, or '' when the value is fine
    const v = String(raw || '').trim(), nm = d.label.replace(/ \(.*\)$/, '');
    if (!v) return '';
    if (d.type === 'bvn') return /^\d{11}$/.test(v) ? '' : 'The BVN must be exactly 11 digits.';
    if (d.type === 'nin') return /^\d{11}$/.test(v.replace(/[\s-]/g, '')) ? '' : 'The NIN must be exactly 11 digits.';
    if (d.type === 'npc') return checkNpc(v).err || '';
    if (d.type === 'phone') return /^(?:\+?234\d{10}|0[789]\d{9})$/.test(v.replace(/[\s\-()]/g, '')) && /^(?:\+?234|0)[789]/.test(v.replace(/[\s\-()]/g, '')) ? '' : nm + ' must be a valid Nigerian number, like 08031234567.';
    if (d.type === 'postal') return checkPostal(v).err || '';
    if (d.type === 'email') return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? '' : nm + ' is not a valid email address.';
    if (d.type === 'track') return /^[A-Za-z0-9]{10,20}$/.test(v.replace(/\s/g, '')) ? '' : 'The tracking ID must be 10 to 20 letters and numbers.';
    if (d.type === 'name') return /^[\p{L}\p{M}][\p{L}\p{M}' .\-]*$/u.test(v) ? '' : nm + ' can only have letters, spaces, hyphens and apostrophes.';
    if (d.type === 'place') return /^[\p{L}\p{M}][\p{L}\p{M}0-9' .,()\/&\-]*$/u.test(v) && /\p{L}.*\p{L}/u.test(v) ? '' : nm + ' must be a real name with letters, not just numbers or symbols.';
    if (d.type === 'address') return v.length >= 5 && /\p{L}/u.test(v) ? '' : nm + ' must be a proper address with letters and at least 5 characters.';
    return '';
  }
  function form(r, v, host, S) {
    const inputs = {}, opId = { v: newOp() }, msg = h('div', { class: 'msg', role: 'alert' });
    const blocks = []; let grid = null; const loginGrid = h('div', { class: 'fgrid' });
    const startGrid = head => { if (head) blocks.push(h('div', { class: 'fhead' }, head)); grid = h('div', { class: 'fgrid' }); blocks.push(grid); };
    startGrid(null);
    const lbl = d => h('label', { class: 'flab' }, d.label.replace(/ \((optional|compulsory)\)$/, ''), d.req ? h('i', {}, ' *') : h('span', { class: 'mut' }, ' (optional)'));
    v.fields.forEach(d => {
      if (d.head) return startGrid(d.head);
      const el = input(d, r.states); inputs[d.k] = el;
      const note = h('small', { class: 'fh' }); el.addEventListener('input', () => { fix(d, el); note.textContent = ''; note.className = 'fh'; });
      el.addEventListener('blur', () => { const e = bad(d, el.value); note.textContent = e; note.style.color = e ? 'var(--err,#d33)' : ''; });
      const wrap = h('div', { class: 'fcell' + (d.wide || d.type === 'file' ? ' wide' : '') }, lbl(d), d.type === 'secret' ? h('div', { class: 'ig' }, el, h('button', { type: 'button', class: 'eyeb', 'aria-label': 'Show or hide', on: { click: () => { el.type = el.type === 'password' ? 'text' : 'password'; } } }, ic('eye', 18))) : h('div', { class: 'ig' }, el), d.hint ? h('small', { class: 'mut', style: 'display:block;margin-top:6px' }, d.hint) : null, ['npc', 'postal', 'nin', 'phone', 'email', 'track', 'name', 'place', 'address'].includes(d.type) ? note : null);
      (d.sec ? loginGrid : grid).append(wrap);
    });
    const pin = h('input', { type: 'password', inputmode: r.pin ? 'numeric' : 'text', maxlength: r.pin ? 4 : 100, autocomplete: 'off', placeholder: r.pin ? 'Enter 4-digit PIN' : 'Enter your account password', 'aria-label': r.pin ? 'Transaction PIN' : 'Account password' });
    const code = r.twofa ? h('input', { inputmode: 'numeric', maxlength: 7, autocomplete: 'one-time-code', placeholder: '6-digit code', 'aria-label': 'Authenticator code' }) : null;
    const isBvn = String(v.key).startsWith('bvn_'), agree = h('input', { type: 'checkbox' });
    const go = h('button', { class: 'btn', type: 'button', style: 'width:100%;margin-top:16px' }, ic('check', 17), 'Submit request');
    const cards = [h('div', { class: 'cd pad mcard' }, h('h3', { class: 'mh' }, ic('badge', 17), 'Details'), blocks)];
    if (v.login) cards.push(h('div', { class: 'cd pad mcard' }, h('h3', { class: 'mh' }, ic('lock', 17), 'NIMC self-service login'), h('p', { class: 'mut', style: 'font-size:13px;margin:0 0 12px' }, 'Required. We use it only to make this change. It is stored encrypted and only our staff can see it. ', h('b', {}, 'Change the password after the job is completed.')), loginGrid));
    cards.push(h('div', { class: 'cd pad mcard' }, h('h3', { class: 'mh' }, ic('lock', 17), 'Confirm with your ' + (r.pin ? 'PIN' : 'password')),
      h('div', { class: 'fgrid' }, h('div', { class: 'fcell' }, h('label', { class: 'flab' }, r.pin ? 'Transaction PIN' : 'Account password', h('i', {}, ' *')), h('div', { class: 'ig' }, pin), r.pin ? null : h('small', { class: 'mut', style: 'display:block;margin-top:6px' }, 'Tip: set a 4-digit transaction PIN under Send Money to confirm faster.')), code ? h('div', { class: 'fcell' }, h('label', { class: 'flab' }, 'Authenticator code', h('i', {}, ' *')), h('div', { class: 'ig' }, code)) : null),
      h('div', { class: 'mfee' }, h('div', {}, h('small', {}, ME.admin || ME.staff ? 'Staff price' : ME.agent ? 'Agent price' : 'You pay'), h('b', {}, N(v.price))), h('span', {}, 'Charged from your wallet. Refunded if it fails.')),
      isBvn && v.key.startsWith('bvn_name') ? h('p', { class: 'mban' }, 'Your new BVN details must match your NIN exactly (spelling and order), or the change may be rejected.') : null,
      isBvn ? h('label', { class: 'mban', style: 'display:flex;gap:10px;cursor:pointer' }, agree, h('span', {}, 'I am the BVN owner or have their permission. The enrolment type I chose is correct. If it is wrong, my request will fail and ' + N(r.wrongFee) + ' will be deducted from my refund.')) : null, msg, go));
    put(host, cards);
    go.onclick = async () => {
      msg.className = 'msg'; msg.textContent = '';
      const f = {}; let file = null;
      for (const d of v.fields) { if (d.head) continue; const el = inputs[d.k]; if (d.type === 'file') { file = el.files[0] || null; if (!file) { msg.textContent = 'Upload the picture of the NPC certificate.'; el.focus(); return; } if (file.size > 5 * 1024 * 1024) { msg.textContent = 'The certificate file is larger than 5 MB.'; return; } continue; }
        f[d.k] = el.value; if (d.req && !String(f[d.k]).trim()) { msg.textContent = d.label.replace(/ \((optional|compulsory)\)$/, '') + ' is required.'; el.focus(); return; }
        const e = d.type === 'secret' ? '' : bad(d, f[d.k]); if (e) { msg.textContent = e; el.focus(); return; }
        if (d.type === 'date' && f[d.k] && (f[d.k] > todayIso() || f[d.k] < '1900-01-01')) { msg.textContent = d.label.replace(/ \((optional|compulsory)\)$/, '') + ' must be a real date between 1900 and today.'; el.focus(); return; } }
      if (f.old_dob && f.new_dob && f.old_dob === f.new_dob) { msg.textContent = 'The new date of birth is the same as the current one.'; return; }
      if (isBvn && !agree.checked) { msg.textContent = 'Tick the box to confirm your enrolment type.'; agree.focus(); return; }
      if (!pin.value) { msg.textContent = r.pin ? 'Enter your 4-digit transaction PIN.' : 'Enter your account password.'; pin.focus(); return; }
      if (!isBvn && !(CAT && CAT.accepted)) { const ok = await consent(r.consent); if (!ok) return; /* Not agreed: consent() already took them back to the dashboard */ }
      go.disabled = true; go.lastChild.textContent = 'Submitting…';
      const body = { variant: v.key, f, enrolOk: isBvn && agree.checked, fee: r.wrongFee, opId: opId.v, ...(r.pin ? { pin: pin.value } : { pass: pin.value }), ...(code ? { code: code.value } : {}) };
      try { if (file) body.file = await fileData(file); } catch { go.disabled = false; go.lastChild.textContent = 'Submit request'; msg.textContent = 'Could not read that file. Choose it again.'; return; }
      const x = await api('manual/submit', body);
      go.disabled = false; go.lastChild.textContent = 'Submit request';
      if (x.needConsent) { CAT && (CAT.accepted = false); const ok = await consent(r.consent); if (ok) go.click(); return; }
      if (!x.ok) { msg.textContent = x.msg || 'Could not submit. Please try again.'; if (x.wrongPin || x.wrongPass) { pin.value = ''; pin.focus(); } if (x.needCode && code) { code.value = ''; code.focus(); } return; }
      if (x.bal != null) setBal(x.bal); opId.v = newOp(); CAT = null;
      success(x, S, v);
    };
  }
  function success(x, S, v) {
    const p = popup('Request received', h('div', { style: 'text-align:center' }, h('div', { class: 'ci', style: 'margin:6px auto 12px;color:var(--ok)' }, ic('check', 40)), h('p', { style: 'margin:0 0 12px;line-height:1.55' }, x.msg),
      h('div', { class: 'refrow' }, h('span', { class: 'mut' }, 'Reference'), h('code', { class: 'mono' }, x.ref), copyBtn(x.ref))), [btn('View my requests', '', () => { p.close(); location.hash = '#/modjobs'; }), btn('Done', 'out', () => { p.close(); location.hash = '#/dashboard'; })], { sticky: true });
  }

  const money = n => N(n);
  async function page(id, m) {
    const meta = SVC.find(s => s[0] === id);
    m.append(crumb(['Dashboard'], ['NIN Services', '#/dashboard'], [meta[1]]));
    const box = h('div'); m.append(box);
    const r = await load(true);
    const S = r.ok && r.services.find(s => s.id === id);
    m.insertBefore(titleRow(meta[2], S ? S.title : meta[1]), box);
    if (!r.ok) return box.append(h('div', { class: 'cd pad', style: 'max-width:620px' }, emptyBox('clock', 'Being set up', r.msg || 'This service is not available yet. Please check back soon.')));
    if (r.bal != null) setBal(r.bal);
    const vs = r.variants.filter(v => v.service === id);
    if (!r.on || !vs.length) return box.append(h('div', { class: 'cd pad', style: 'max-width:620px' }, emptyBox('clock', 'Not available right now', 'This service is switched off for now. Please check back later.')));
    m.insertBefore(h('p', { class: 'mut', style: 'margin:-6px 0 14px' }, S.sub), box);
    if (!r.accepted && id !== 'bvnmod') setTimeout(() => { if (!document.querySelector('.modal') && curView() === id) consent(r.consent); }, 900); // the agreement shows on arrival (never on top of the welcome tour); it is also asked at submit
    const types = []; vs.forEach(v => { let t = types.find(x => x.type === v.type); if (!t) types.push(t = { type: v.type, yes: null, no: null, one: null }); if (v.npc === 'yes') t.yes = v; else if (v.npc === 'no') t.no = v; else t.one = v; });
    const labelOf = t => id === 'modify' || id === 'bvnmod' ? r.types[t.type] : (t.one || t.yes || t.no).label.replace(/ \(we raise.*\)$/, '');
    const intro = h('div', { class: 'cd pad mcard' }, h('h3', { class: 'mh' }, ic(S.icon, 17), S.pick || 'Details'), h('p', { class: 'mut', style: 'margin:0 0 12px;font-size:13.5px;line-height:1.5' }, S.intro));
    const grid = h('div', { class: 'mtiles' }), banner = h('div'), host = h('div');
    let cur = null, npc = null;
    const BANKS = { access: 'Access Bank', agency: 'Agency', first: 'First Bank' };
    const paint = () => grid.querySelectorAll('.mtile').forEach(b => b.classList.toggle('on', b.dataset.t === (cur && cur.type)));
    const open = v => { put(host, ''); form(r, v, host, S); };
    const pick = async t => {
      cur = t; npc = null; paint(); put(banner, ''); put(host, '');
      if (id === 'bvnmod') {
        const list = vs.filter(x => x.type === t.type), e = await choose('Select enrolment type', 'Where was this BVN enrolled?', list.map(x => [x.npc, BANKS[x.npc], money(x.price)]));
        if (!e) { cur = null; paint(); return; }
        put(banner, h('div', { class: 'mban' }, h('span', {}, 'Enrolment type: ' + BANKS[e] + '. '), h('a', { href: '#', on: { click: ev => { ev.preventDefault(); pick(t); } } }, 'Change'))); return open(list.find(x => x.npc === e));
      }
      if (t.yes && t.no) {
        const a = await choose('Do you have an NPC attestation certificate?', 'The new date of birth needs an attestation from the National Population Commission (NPC).', [['yes', 'Yes, I have it', money(t.yes.price)], ['no', 'No, raise it for me', money(t.no.price)]]);
        if (!a) { cur = null; paint(); return; } npc = a;
        const change = h('a', { href: '#', style: 'color:var(--y);font-weight:700', on: { click: e => { e.preventDefault(); pick(t); } } }, 'Change answer');
        put(banner, h('div', { class: 'mban' }, ic(a === 'yes' ? 'check' : 'alert', 17), h('span', {}, a === 'yes' ? 'You said you have an NPC attestation certificate. ' : 'You said you do not have an NPC attestation certificate, so we will raise one for you. This is charged at the attestation price plus the date of birth price. ', change)));
      }
      open(t.one || (npc === 'yes' ? t.yes : t.no || t.yes));
    };
    types.forEach(t => { const lowv = t.one || t.yes || t.no; grid.append(h('button', { type: 'button', class: 'mtile', 'data-t': t.type, on: { click: () => pick(t) } }, h('div', {}, h('b', {}, labelOf(t)), h('span', { class: 'mp' }, money(lowv.price)), t.yes && t.no ? h('small', {}, money(t.no.price) + ' without an NPC certificate') : null), h('span', { class: 'rd' }))); });
    if (!(types.length === 1 && id === 'attest')) intro.append(grid); box.append(intro, banner, host);
    if (types.length === 1 && id !== 'modify') pick(types[0]);
  }

  /* ---------- my modification requests ---------- */
  const STAT = { new: 'Received', working: 'In progress', done: 'Completed', failed: 'Refunded' };
  const EXPLAIN = { new: 'Our team has your request and will start on it shortly. You will be notified as soon as it is completed.', working: 'Our team is working on your request right now. You will be notified as soon as it is completed.', done: 'Your request has been completed.', failed: 'We could not complete this request. The money was returned to your wallet.' };
  const badge = s => h('span', { class: 'badge ' + (s === 'done' ? '' : s === 'failed' ? 'r' : 'y') }, STAT[s] || s);
  const kv = rows => h('div', {}, rows.filter(Boolean).map(([a, b]) => h('div', { class: 'rowk' }, h('span', { class: 'mut' }, a), h('b', { style: 'text-align:right;word-break:break-word;max-width:62%' }, b))));
  async function mine(m) {
    m.append(crumb(['Dashboard'], ['My Modification Requests']), titleRow('list', 'My Modification Requests', 'NIN modification services'));
    const c = h('div', { class: 'cd pad ov' }); m.append(c);
    const r = await api('manual/mine');
    if (!r.ok) return c.append(emptyBox('clock', 'Being set up', r.msg || 'Please try again later.'));
    if (!r.rows.length) return c.append(emptyBox('file', 'No requests yet', 'Your NIN modification, attestation and other requests will appear here with their progress.'));
    const t = h('table', { class: 'tbl' }, h('tr', {}, ['Service', 'Reference', 'Amount', 'Status', 'Date'].map(x => h('th', {}, x))));
    r.rows.forEach(x => { const tr = h('tr', { class: 'rowlink', tabindex: '0', title: 'Tap to see the details' }, h('td', {}, x.label), h('td', {}, h('code', { class: 'mono' }, x.ref)), h('td', { style: 'font-weight:700' }, N(x.price)), h('td', {}, badge(x.status)), h('td', { class: 'mut' }, fmt(x.at)));
      const show = () => { const pp = popup(x.label, h('div', {}, h('div', { style: 'margin-bottom:12px' }, badge(x.status)), h('p', { style: 'margin:0 0 12px;line-height:1.55' }, EXPLAIN[x.status] || ''), x.note ? h('p', { style: 'margin:0 0 12px;line-height:1.55;white-space:pre-line' }, h('b', {}, x.status === 'failed' ? 'Reason: ' : 'Note: '), x.note) : null,
        kv([['Reference', x.ref], ['Amount', N(x.price)], ['Submitted', fmt(x.at)], x.done ? [x.status === 'failed' ? 'Refunded' : 'Completed', fmt(x.done)] : null])), [btn('Close', 'out', () => pp.close())]); };
      tr.addEventListener('click', show); tr.addEventListener('keydown', e => { if (e.key === 'Enter') show(); }); t.append(tr); });
    c.append(t); labelTables(c);
  }

  /* ---------- admin: jobs and prices ---------- */
  async function admin(m) {
    m.append(crumb(['Dashboard'], ['Admin', '#/a/overview'], ['Modification Jobs']), titleRow('badge', 'Modification Jobs', 'Done by hand'));
    const tabs = h('div', { class: 'tabs' }), body = h('div'); m.append(tabs, body);
    let tab = 'open';
    const names = [['open', 'Waiting'], ['done', 'Completed'], ['failed', 'Refunded'], ['all', 'All'], ['prices', 'Prices & settings']];
    const draw = () => { put(tabs, names.map(([k, l]) => h('button', { class: 'tab' + (k === tab ? ' on' : ''), type: 'button', on: { click: () => { tab = k; draw(); } } }, l))); (tab === 'prices' ? prices(body) : jobs(body, tab)); };
    draw();
  }
  async function jobs(body, tab) {
    put(body, h('p', { class: 'mut' }, 'Loading…'));
    const r = await api('admin/manual/list', { status: tab === 'all' ? '' : tab });
    if (!r.ok) return put(body, h('div', { class: 'cd pad' }, emptyBox('clock', 'Not set up yet', r.off ? 'Run supabase/12-manual-jobs.sql once in the Supabase SQL editor, then reload this page.' : (r.msg || 'Could not load.'))));
    const c = h('div', { class: 'cd pad ov' }); put(body, c);
    if (r.counts) c.append(h('p', { class: 'mut', style: 'margin:0 0 12px;font-size:13px' }, 'Waiting: ', h('b', {}, (r.counts.new || 0) + ' new, ' + (r.counts.working || 0) + ' in progress'), ' · Completed: ' + (r.counts.done || 0) + ' · Refunded: ' + (r.counts.failed || 0)));
    if (!r.rows.length) return c.append(emptyBox('check', tab === 'open' ? 'Nothing waiting' : 'Nothing here', tab === 'open' ? 'New requests appear here and arrive in your email.' : 'No requests in this list.'));
    const t = h('table', { class: 'tbl' }, h('tr', {}, ['Reference', 'Customer', 'Service', 'Amount', 'Status', 'Date'].map(x => h('th', {}, x))));
    r.rows.forEach(x => { const tr = h('tr', { class: 'rowlink', tabindex: '0' }, h('td', {}, h('code', { class: 'mono' }, x.ref)), h('td', {}, x.name || x.email), h('td', {}, x.svc + ' - ' + x.label), h('td', { style: 'font-weight:700' }, N(x.price)), h('td', {}, badge(x.status)), h('td', { class: 'mut' }, fmt(x.at)));
      const o = () => jobPopup(x.id, () => jobs(body, tab)); tr.addEventListener('click', o); tr.addEventListener('keydown', e => { if (e.key === 'Enter') o(); }); t.append(tr); });
    c.append(t); labelTables(c);
  }
  async function jobPopup(id, refresh) {
    const r = await api('admin/manual/job', { id }); if (!r.ok) return toast(r.msg || 'Could not open this job.');
    const j = r.job, open = j.status === 'new' || j.status === 'working', rows = h('div');
    const plain = ['Reference: ' + j.ref, 'Service: ' + j.svc + ' - ' + j.label, ...j.rows.map(x => x.head ? '\n' + x.head.toUpperCase() : x.k + ': ' + x.v)].join('\n');
    j.rows.forEach(x => rows.append(x.head ? h('div', { class: 'fhead', style: 'margin-top:14px' }, x.head) : h('div', { class: 'jrow' }, h('span', { class: 'mut' }, x.k), h('b', {}, x.v), h('button', { class: 'cpy', type: 'button', 'aria-label': 'Copy ' + x.k, on: { click: () => { copyTxt(String(x.v)); } } }, ic('copy', 14)))));
    const loginBox = h('div');
    if (j.hasLogin) { const show = btn('Show NIMC login', 'out sm', async () => { show.disabled = true; const l = await api('admin/manual/login', { id }); show.disabled = false; if (!l.ok) return toast(l.msg); put(loginBox, h('div', { class: 'jrow' }, h('span', { class: 'mut' }, 'Self-service email'), h('b', {}, l.login.nimc_email || '—'), h('button', { class: 'cpy', type: 'button', on: { click: () => copyTxt(l.login.nimc_email) } }, ic('copy', 14))), h('div', { class: 'jrow' }, h('span', { class: 'mut' }, 'Self-service password'), h('b', {}, l.login.nimc_pass || '—'), h('button', { class: 'cpy', type: 'button', on: { click: () => copyTxt(l.login.nimc_pass) } }, ic('copy', 14)))); }); put(loginBox, show); }
    const file = j.hasFile ? h('div', { style: 'margin-top:12px' }, h('a', { class: 'btn out sm', href: '/api/admin/manual/file?id=' + id, target: '_blank', rel: 'noopener' }, ic('down', 14), 'Download certificate (' + j.fileName + ')')) : null;
    const act = async (action, note) => { const x = await api('admin/manual/update', { id, action, note }); toast(x.msg || (x.ok ? 'Done' : 'Could not update')); if (x.ok) { p.close(); refresh(); } };
    const buttons = [];
    if (open) {
      if (j.status === 'new') buttons.push(btn('Start working', 'out', () => act('start')));
      buttons.push(btn('Mark completed', '', async () => { const n = await askText('Optional note for the customer (for example the new tracking ID or what to do next). Leave empty to send no note.', '', { yes: 'Mark completed' }); if (n !== null) act('done', n); }));
      if (j.svc === 'BVN modification') buttons.push(btn('Wrong enrolment type', 'out', () => act('wrongtype')));
      buttons.push(btn('Cannot complete', 'out', async () => { const n = await askText('Why could it not be completed? The customer will see this, and their ' + N(j.price) + ' goes back to their wallet.', '', { yes: 'Refund customer', danger: true }); if (n === null) return; if (n.trim().length < 3) return toast('Type the reason first.'); act('fail', n); }));
    }
    buttons.push(btn('Copy all details', 'out', () => copyTxt(plain)), btn('Close', 'out', () => p.close()));
    const p = popup(j.ref + ' · ' + j.label, h('div', {}, h('div', { style: 'margin-bottom:10px' }, badge(j.status)), kv([['Service', j.svc + ' - ' + j.label], ['Customer', (j.name || '') + ' · ' + (j.email || '')], ['Phone', j.phone || '—'], ['Paid', N(j.price)], ['Submitted', fmt(j.at)], j.done ? ['Finished', fmt(j.done) + (j.by ? ' by ' + j.by : '')] : null, j.note ? ['Note', j.note] : null]),
      h('div', { class: 'fhead', style: 'margin-top:14px' }, 'Details to copy'), rows, j.hasLogin ? h('div', { class: 'fhead', style: 'margin-top:14px' }, 'NIMC self-service login') : null, loginBox, file), buttons, { wide: true, scroll: true });
  }
  async function prices(body) {
    put(body, h('p', { class: 'mut' }, 'Loading…'));
    const r = await api('admin/manual/prices');
    if (!r.ok) return put(body, h('div', { class: 'cd pad' }, emptyBox('clock', 'Could not load', r.msg || '')));
    const num = (v, w) => h('input', { type: 'number', min: '0', step: '50', value: v, style: 'width:' + (w || 110) + 'px', inputmode: 'numeric' });
    const on = h('input', { type: 'checkbox' }); on.checked = r.on; const eta = h('input', { value: r.eta, maxlength: 200, placeholder: 'e.g. Most requests are completed within 24 hours.', style: 'width:100%' });
    const t = h('table', { class: 'tbl' }, h('tr', {}, ['Service', 'Customer ₦', 'Agent ₦', 'Staff ₦ (0 = agent price)', 'On'].map(x => h('th', {}, x)))), ctl = {};
    r.rows.forEach(x => { const p = num(x.p), a = num(x.a), s = num(x.s, 130), o = h('input', { type: 'checkbox', 'aria-label': 'Switch on ' + x.label }); o.checked = x.on; ctl[x.key] = { p, a, s, o };
      t.append(h('tr', {}, h('td', {}, h('b', {}, x.service), h('div', { class: 'mut', style: 'font-size:12.5px' }, x.label)), h('td', {}, p), h('td', {}, a), h('td', {}, s), h('td', {}, o))); });
    const fee = num(r.wrongFee, 160);
    const msg = h('div', { class: 'msg', role: 'alert' }), save = btn('Save prices & settings', '', async () => {
      const rows = {}; for (const k in ctl) rows[k] = { p: +ctl[k].p.value, a: +ctl[k].a.value, s: +ctl[k].s.value || 0, on: ctl[k].o.checked };
      save.disabled = true; const x = await api('admin/manual/prices', { rows, on: on.checked, eta: eta.value, wrongFee: fee.value }); save.disabled = false; msg.className = 'msg' + (x.ok ? ' good' : ''); msg.textContent = x.msg || ''; });
    put(body, h('div', { class: 'cd pad ov' }, h('p', { class: 'mut', style: 'margin:0 0 12px;font-size:13.5px' }, 'Set what customers, agents and staff pay for each service. Customers pay the customer price, verified agents the agent price, staff the staff price. New requests use these prices at once. Prices already paid never change.'),
      h('label', { class: 'rem', style: 'display:flex;gap:8px;align-items:center;margin-bottom:12px' }, on, h('b', {}, 'These services are open to customers')),
      h('label', { class: 'flab' }, 'Waiting-time note shown to customers after they submit (optional)'), eta, h('label', { class: 'flab', style: 'display:block;margin-top:12px' }, 'Amount deducted for a wrong BVN enrolment type (₦, 0 = full refund)'), fee, h('div', { style: 'height:14px' }), t, h('div', { style: 'margin-top:14px' }, msg, save)));
    labelTables(body);
  }

  const pages = {}; SVC.forEach(s => { pages[s[0]] = m => page(s[0], m); });
  return { ...pages, modjobs: mine, admin, tiles, navItems, checkNpc, checkPostal };
})();
