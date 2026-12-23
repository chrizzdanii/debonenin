/* DEBONE Digital Hub - NIN enrolment booking (#/book) and the admin screen (#/a/bookings).
   Server side: booking.js. Loaded before app.js; uses its helpers (h, ic, N, api, crumb, titleRow, emptyBox, toast, fmt, modal, askOK, askText ...). */
window.BOOKING = (() => {
  const put = (el, ...kids) => el.replaceChildren(...kids.flat(9).filter(x => x != null && x !== false));
  const opId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('');
  const navItems = () => [['book', 'Book NIN Enrolment', 'pin']];
  const tiles = () => [{ id: 'book', t: 'Book NIN Enrolment', i: 'pin', hot: 1, tab: 'NIN Agency' }];
  const readAsDataUrl = f => new Promise((ok, no) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = no; fr.readAsDataURL(f); });
  /* the people on a group booking: name, phone, note and, when it was filled, their enrolment form */
  const nameList = list => list && list.length ? h('div', { class: 'plist' }, list.map((p, i) => h('div', {}, h('b', {}, (i + 1) + '. ' + p.name), p.phone || p.note ? h('div', { class: 'mut', style: 'font-size:12.5px' }, [p.phone, p.note].filter(Boolean).join(' · ')) : null,
    p.form ? h('details', {}, h('summary', { style: 'cursor:pointer;font-size:12.5px' }, 'Enrolment form'), ENROL.FIELDS.filter(([k]) => p.form[k]).map(([k, label]) => h('div', { class: 'jrow' }, h('span', { class: 'mut' }, label), h('b', {}, p.form[k])))) : null))) : null;
  const badge = (b) => h('span', { class: 'badge ' + (b.status === 'done' || b.status === 'confirmed' ? '' : b.status === 'cancelled' || b.status === 'noshow' ? 'r' : 'y') }, b.statusText);
  const field = (label, el, o = {}) => h('div', { class: 'fcell' + (o.wide ? ' wide' : '') }, h('label', { class: 'lbl' }, label), el);
  const inp = (a) => h('div', { class: 'ig' }, h('input', { autocomplete: 'off', ...a }));
  const WA = '<path d="M20.5 3.5A11 11 0 0 0 3.2 17l-1.2 4.4 4.5-1.2A11 11 0 1 0 20.5 3.5z"/>';

  const waUrl = (p, t) => 'https://wa.me/234' + p.slice(1) + (t ? '?text=' + encodeURIComponent(t) : '');
  const contact = (p, wa) => h('div', { class: 'vp-act' }, h('a', { class: 'btn', href: 'tel:' + p }, ic('phone', 16), 'Call ' + p), h('a', { class: 'btn vp-wa', href: wa || waUrl(p), target: '_blank', rel: 'noopener' }, ic('wa', 16), 'WhatsApp us'));
  /* the visit pass: only ever built from data the server sends after a successful office booking */
  const pass = (v, x) => { const q_ = encodeURIComponent(v.address + ', Nigeria'); return h('div', { class: 'vp' },
    h('div', { class: 'vp-main' }, h('h3', {}, 'Your office visit'), x && x.what ? h('p', {}, x.what) : null, h('p', { class: 'vp-addr' }, ic('pin', 18), h('b', {}, v.address)), v.hours ? h('p', { class: 'mut' }, v.hours) : null,
      x && x.ref ? h('p', { class: 'vp-ref' }, 'Show this reference at the desk: ', h('code', {}, x.ref)) : null, contact(v.phone), h('a', { class: 'btn out', href: 'https://www.google.com/maps/dir/?api=1&destination=' + q_, target: '_blank', rel: 'noopener' }, 'Get directions')),
    h('iframe', { class: 'vp-map', title: 'Map to our office', loading: 'lazy', src: 'https://www.google.com/maps?q=' + q_ + '&output=embed' })); };

  const kb = n => n > 1048575 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
  const formPanel = () => null; // the form is now filled online, person by person
  async function page(m) {
    const r = await api('book/info'), agent = !!r.isAgent;
    if (curView() !== 'book') return;
    m.replaceChildren(); m.append(crumb(['Dashboard'], [agent ? 'Agent Booking' : 'Book NIN Enrolment']), titleRow('pin', agent ? 'Agent Booking' : 'Book NIN Enrolment', agent ? 'For your customers' : 'Skip the queue'));
    const box = h('div'); m.append(box);
    if (!r.ok) return box.append(h('div', { class: 'cd pad', style: 'max-width:620px' }, emptyBox('clock', 'Being set up', r.msg || 'Booking is not available yet. Please check back soon.')));
    if (!r.on) return box.append(h('div', { class: 'cd pad', style: 'max-width:620px' }, emptyBox('clock', 'Booking is closed for now', 'Please check back soon, or message us on WhatsApp.'), formPanel(r.form, agent)));
    let kind = 'office', slot = '', day = '', op = opId(), rows = [], who_ = agent ? 'other' : 'self';
    const intro = h('div', { class: 'cd pad mcard' }, h('h3', { class: 'mh' }, ic('pin', 17), agent ? 'Book enrolment for your customers' : 'Enrol for your NIN without the long queue'),
      h('p', { class: 'mut', style: 'margin:0 0 12px;font-size:13.5px;line-height:1.55' }, agent ? 'Book one customer, or bring many: upload your list in Excel or CSV. One time slot holds up to ' + r.max.office + ' of your people, and any left over can go into the next slot. We confirm every booking.' : 'Choose a time to visit our office, or let us come to you. We confirm every booking and remind you the day before.'),
      r.note ? h('div', { class: 'mban', style: 'margin-top:12px' }, ic('help', 18), h('div', { style: 'white-space:pre-line' }, r.note)) : null,
      r.hours ? h('div', { class: 'mfee' }, h('div', {}, h('b', {}, 'Opening days'), h('small', {}, r.hours))) : null);
    const tiles_ = h('div', { class: 'mtiles', style: 'margin-top:14px;grid-template-columns:repeat(auto-fit,minmax(230px,1fr))' });
    const mk = (k, t, s) => { const b = h('button', { type: 'button', class: 'mtile', 'data-k': k, on: { click: () => { kind = k; paint(); draw(); } } }, h('div', {}, h('b', {}, t), h('small', {}, s)), h('span', { class: 'rd' })); return b; };
    tiles_.append(mk('office', 'Visit our office', 'Pick a date and time. Limited places each slot, so you are attended to quickly.'), mk('home', 'Home service', 'Port Harcourt, Rivers State only, in selected areas. Call or WhatsApp us to agree a time.'));
    const paint = () => tiles_.querySelectorAll('.mtile').forEach(b => b.classList.toggle('on', b.dataset.k === kind));
    intro.append(tiles_); paint();
    const form = h('div', { class: 'cd pad mcard' }), mine = h('div', { class: 'cd pad ov', style: 'margin-top:20px' });
    box.append(intro, form, mine);

    function draw() {
      slot = ''; day = '';
      const options = agent ? { other: 'One customer', child: 'A customer’s child', group: 'Several customers' } : { self: 'Myself', other: 'Someone else', child: 'A child', group: 'Several people' };
      const who = h('select', { 'aria-label': 'Who is this for' }, Object.entries(options).map(([k, v]) => h('option', { value: k }, v)));
      who.value = who_;
      const name = h('input', { autocomplete: 'name', maxlength: 80 }), phone = h('input', { type: 'tel', inputmode: 'numeric', placeholder: '080xxxxxxxx', maxlength: 14, autocomplete: 'tel' }), email = h('input', { type: 'email', placeholder: 'Optional', maxlength: 120 }), people = h('input', { type: 'number', min: 2, value: 2 });
      const note = h('textarea', { class: 'ta', rows: 2, maxlength: 300, placeholder: 'Anything we should know (optional): a child, an elderly person, difficulty with fingerprints …' });
      const nameL = h('label', { class: 'lbl' }), phoneL = h('label', { class: 'lbl' }), countCell = h('div', { class: 'fcell' }, h('label', { class: 'lbl' }, 'Number of people'), h('div', { class: 'ig' }, people));
      const listBox = h('div', { class: 'fcell wide' }), formBox = h('div');
      const msg = h('div', { class: 'msg', role: 'alert' }), go = h('button', { class: 'btn', type: 'button' });
      const d_ = () => r.days.find(x => x.day === day), left = () => { const d = d_(), s = d && d.slots.find(x => x.slot === slot); return s ? s.left : null; };
      const maxNow = () => { const l = left(); return kind === 'office' && l != null ? Math.min(r.max.office, l) : r.max[kind]; };
      const group = () => who.value === 'group', listing = () => group() && r.lists;

      /* the list of people: upload a file, or add names one by one */
      const info = h('div', { class: 'fh' }), skipped = h('div'), table = h('div', { class: 'plist' });
      const file = h('input', { type: 'file', accept: '.xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'aria-label': 'Upload your list of people' });
      const count = () => {
        const n = rows.length, max = maxNow();
        info.textContent = !n ? 'No names yet.' : n + (n === 1 ? ' person' : ' people') + ' on your list.' + (n > max && max > 0 ? ' This ' + (kind === 'office' ? 'time slot' : 'visit') + ' takes ' + max + ': the first ' + max + ' will be booked now and you can book the other ' + (n - max) + ' next.' : '');
        go.replaceChildren(ic(kind === 'home' ? 'send' : 'check', 16), listing() && n > 1 ? 'Book ' + Math.min(n, max || n) + ' people' : kind === 'home' ? 'Request home service' : agent ? 'Book for my customer' : 'Book my place');
      };
      const cell = (p, key, label, attrs) => { const x = h('input', { 'aria-label': label, placeholder: label, ...attrs }); x.value = p[key] || ''; x.addEventListener('input', () => { p[key] = x.value; }); return h('div', { class: 'ig' }, x); };
      const fillBtn = (p, after) => h('button', { type: 'button', class: 'btn sm fill ' + (p.form ? 'out' : ''), on: { click: () => { const w = String(p.name || '').trim().split(/\s+/); ENROL.open(p.form || { surname: w[0] || '', firstname: w[1] || '', othernames: w.slice(2).join(' '), phone: p.phone || '' }, f => { p.form = f; p.name = [f.surname, f.firstname, f.othernames].filter(Boolean).join(' '); p.phone = f.phone || p.phone || ''; after(p); }); } } }, p.form ? '✓ Form filled (edit)' : 'Fill enrolment form');
      const drawRows = () => {
        put(table, rows.map((p, i) => h('div', { class: 'prow_' }, h('b', {}, String(i + 1)), cell(p, 'name', 'Full name', { maxlength: 80 }), cell(p, 'phone', 'Phone (optional)', { type: 'tel', maxlength: 14 }), cell(p, 'note', 'Note (optional)', { maxlength: 100 }), fillBtn(p, drawRows),
          h('button', { type: 'button', class: 'sq', 'aria-label': 'Remove person ' + (i + 1), on: { click: () => { rows.splice(i, 1); drawRows(); } } }, ic('x', 15))))); count();
      };
      file.onchange = async () => {
        const f = file.files[0]; if (!f) return; put(skipped);
        if (f.size > 1048576) { put(skipped, h('p', { class: 'msg' }, 'That file is too large. The limit is 1 MB.')); file.value = ''; return; }
        info.textContent = 'Reading your list…';
        const x = await api('book/list', { dataUrl: await readAsDataUrl(f) }); file.value = '';
        if (!x.ok) { put(skipped, h('p', { class: 'msg' }, x.msg || 'Could not read the file.')); return count(); }
        rows = x.people; drawRows();
        if (x.skipped.length) put(skipped, h('p', { class: 'msg' }, x.skipped.length + ' line(s) were left out: ' + x.skipped.slice(0, 8).map(s => 'row ' + s.row + ' (' + s.why + ')').join(', ') + '. Fix them in your file or add them below.'));
      };
      put(listBox, h('label', { class: 'lbl' }, agent ? 'Your customers' : 'People coming'),
        h('p', { class: 'mut', style: 'margin:0 0 8px;font-size:13px' }, 'Upload our Excel template with everyone’s enrolment details, or add names one by one and tap “Fill enrolment form” beside each.'),
        h('div', { class: 'pacts' }, h('a', { class: 'btn out sm', href: '/api/book/template', download: '' }, ic('file', 15), 'Get the list template'), h('button', { class: 'btn out sm', type: 'button', on: { click: () => { rows.push({ name: '', phone: '', note: '' }); drawRows(); } } }, ic('plus', 15), 'Add a person')),
        file, skipped, table, info);

      const sync = () => {
        who_ = who.value;
        const g = group(), own = g || who.value === 'self';
        if (own) { name.value = name.value || r.me.name; phone.value = phone.value || r.me.phone; email.value = email.value || r.me.email; }
        else { if (name.value === r.me.name) name.value = ''; if (phone.value === r.me.phone) phone.value = ''; if (agent && email.value === r.me.email) email.value = ''; }
        nameL.textContent = agent ? (g ? 'Your name (agent)' : 'Customer’s full name') : g ? 'Contact person' : 'Full name';
        phoneL.textContent = agent ? (g ? 'Your phone number' : 'Customer’s phone number') : 'Phone number';
        countCell.style.display = g && !r.lists ? '' : 'none'; listBox.style.display = listing() ? '' : 'none';
        put(formBox, formPanel(r.form, g)); count();
      };
      const me = {}, single = h('div'), bulk = h('div', { class: 'mban' }, ic('file', 18), h('div', {}, h('b', {}, 'Enrolling many people?'), h('div', {}, 'Upload one Excel list with everyone’s enrolment details.')), h('button', { type: 'button', class: 'btn sm', on: { click: () => { who.value = 'group'; who.onchange(); listBox.scrollIntoView({ behavior: 'smooth' }); } } }, 'Bulk upload'));
      const paintSingle = () => put(single, h('div', { class: 'mban' }, ic('file', 18), h('div', {}, h('b', {}, 'Enrolment form'), h('div', {}, me.form ? 'Saved for ' + me.name + '.' : 'Fill it online in 3 short steps.')), fillBtn(me, paintSingle)));
      who.onchange = () => { sync(); single.style.display = group() || !r.lists ? 'none' : ''; bulk.style.display = group() || !r.lists ? 'none' : ''; };

      let extra;
      if (kind === 'office') {
        const dsel = h('select', { 'aria-label': 'Date' }, h('option', { value: '' }, 'Choose a date…'), r.days.map(d => { const o = h('option', { value: d.day }, d.label); o.disabled = !!d.holiday; return o; })), slots = h('div', { class: 'mtiles', style: 'margin-top:10px' });
        dsel.onchange = () => { day = dsel.value; slot = ''; const d = d_(); put(slots, d ? d.slots.map(s => h('button', { type: 'button', class: 'mtile', disabled: !s.left, 'data-s': s.slot, on: { click: () => { slot = s.slot; slots.querySelectorAll('.mtile').forEach(b => b.classList.toggle('on', b.dataset.s === slot)); count(); } } }, h('div', {}, h('b', {}, s.label), h('small', {}, s.left ? s.left + ' place' + (s.left === 1 ? '' : 's') + ' left' : 'Full')), h('span', { class: 'rd' }))) : []); count(); };
        extra = h('div', { class: 'fcell wide' }, h('label', { class: 'lbl' }, 'Date and time'), r.days.length ? [h('div', { class: 'ig' }, ic('clock'), dsel), slots] : h('p', { class: 'msg' }, 'No dates are open right now. Please check back soon or choose home service.'));
      } else {
        const lga = h('input', { placeholder: 'e.g. your neighbourhood in Port Harcourt', maxlength: 60 }), addr = h('textarea', { class: 'ta', rows: 2, maxlength: 200, placeholder: 'House number, street and a landmark' });
        extra = h('div', { class: 'fcell wide' }, h('div', { class: 'mban' }, ic('pin', 18), h('div', {}, h('b', {}, 'Port Harcourt, Rivers State only. '), 'We visit a limited number of places. Call or WhatsApp us to check that we cover yours.', contact(r.phone))), h('div', { class: 'fgrid' }, field('Area in Port Harcourt', h('div', { class: 'ig' }, ic('pin'), lga), { wide: true }), field('Full address to visit', addr, { wide: true })));
        extra.lga = lga; extra.addr = addr;
      }
      put(form, h('h3', { class: 'mh' }, ic('user', 17), kind === 'office' ? 'Book a visit to our office' : 'Book a home visit'),
        h('div', { class: 'fgrid' }, field('Who is this for?', h('div', { class: 'ig' }, ic('users'), who)), countCell,
          h('div', { class: 'fcell' }, nameL, h('div', { class: 'ig' }, ic('user'), name)), h('div', { class: 'fcell' }, phoneL, h('div', { class: 'ig' }, ic('phone'), phone)),
          field('Email (optional)', h('div', { class: 'ig' }, ic('mail'), email), { wide: true }), listBox, extra, field('Note (optional)', note, { wide: true })),
        formBox, single, bulk, msg, go);
      drawRows(); paintSingle(); who.onchange();
      go.onclick = async () => {
        msg.className = 'msg'; msg.textContent = '';
        if (kind === 'office' && (!day || !slot)) { msg.textContent = 'Choose a date and a time.'; return; }
        const used = rows.filter(p => (p.name + p.phone + p.note).trim());
        if (listing() && used.length < 2) { msg.textContent = 'Add at least two people to your list, or choose a single booking.'; return; }
        if (r.lists && listing() && used.some(p => !p.form)) { msg.textContent = 'Fill the enrolment form for every person (' + used.filter(p => !p.form).length + ' still to fill), or upload the Excel template with all details.'; return; }
        if (r.lists && !group() && !me.form) { msg.textContent = 'Please fill the enrolment form first.'; return; }
        const max = maxNow();
        if (listing() && max < 1) { msg.textContent = 'That time is full. Please choose another.'; return; }
        const now = listing() ? used.slice(0, max) : [], later = listing() ? used.slice(max) : [];
        go.disabled = true; const x = await api('book/submit', { op, kind, who: who.value, name: name.value, phone: phone.value, email: email.value, people: group() ? people.value : 1, persons: listing() || !me.form ? now : [me], note: note.value, day, slot, lga: extra.lga ? extra.lga.value : '', address: extra.addr ? extra.addr.value : '' }); go.disabled = false;
        if (!x.ok) { msg.textContent = x.msg || 'Could not book. Please try again.'; return; }
        op = opId(); rows = later; done(x, now.length > 1 || (group() && !r.lists)); loadMine(); refresh();
      };
    }
    const refresh = async () => { const i = await api('book/info'); if (i.ok) r.days = i.days; };
    function done(x, many) {
      put(form, h('div', { class: 'vp-ok' }, ic('check', 40), h('h3', {}, agent ? 'Agent booking received' : 'Booking received'), h('p', { class: 'mut' }, 'We will confirm it and notify you.'), h('div', { class: 'refrow' }, h('span', { class: 'mut' }, 'Reference'), h('code', { class: 'mono' }, x.ref), copyBtn(x.ref))),
        rows.length ? h('div', { class: 'mban' }, ic('users', 18), h('div', {}, h('b', {}, rows.length + ' people still need a place. '), 'Choose another time for them below.')) : null,
        formPanel(r.form, many),
        x.visit ? pass(x.visit, x) : h('div', { class: 'vp-ok' }, h('p', {}, 'Now call or WhatsApp us to agree the time and confirm we cover your area.'), contact(x.phone, x.wa)),
        h('button', { class: 'btn' + (rows.length ? '' : ' out'), type: 'button', on: { click: async () => { await refresh(); if (!rows.length) who_ = agent ? 'other' : 'self'; draw(); } } }, rows.length ? 'Book the remaining ' + rows.length : 'Book another'));
      form.scrollIntoView({ behavior: 'smooth' });
    }
    async function loadMine() {
      const y = await api('book/mine'); if (!y.ok) return;
      const title = agent ? 'My agent bookings' : 'My bookings';
      if (!y.rows.length) return put(mine, h('h3', { style: 'margin:0 0 8px' }, title), h('p', { class: 'mut', style: 'margin:0' }, 'Your bookings will appear here.'));
      const t = h('table', { class: 'tbl' }, h('tr', {}, ['Reference', 'When / where', agent ? 'Customer' : 'Person', 'Status', ''].map(x => h('th', {}, x))));
      y.rows.forEach(b => t.append(h('tr', {}, h('td', {}, h('code', { class: 'mono' }, b.ref)), h('td', {}, b.kind === 'office' ? [h('b', {}, b.dayLabel), h('div', { class: 'mut' }, b.slot)] : [h('b', {}, 'Home service'), h('div', { class: 'mut' }, b.place)]), h('td', {}, b.persons.length ? nameList(b.persons) : b.name, h('div', { class: 'mut' }, b.people + (b.people === 1 ? ' person' : ' people'))), h('td', {}, badge(b), b.note ? h('div', { class: 'mut', style: 'font-size:12px;margin-top:4px;max-width:220px' }, b.note) : null),
        h('td', { style: 'display:flex;gap:8px;flex-wrap:wrap' }, y.wa && y.wa[b.ref] ? h('a', { class: 'btn out sm', href: y.wa[b.ref] }, 'Chat on WhatsApp') : null, b.canCancel ? h('button', { class: 'btn out sm', type: 'button', on: { click: async () => { if (!await askOK('Cancel booking ' + b.ref + '?')) return; const z = await api('book/cancel', { ref: b.ref }); toast(z.msg); if (z.ok) { loadMine(); refresh(); } } } }, 'Cancel') : null))));
      put(mine, y.visit ? pass(y.visit) : null, h('h3', { style: 'margin:12px 0' }, title), r.form ? h('p', {}, h('a', { class: 'btn out sm', href: '/api/book/form', download: r.form.name }, ic('file', 15), 'Download enrolment form')) : null, t);
    }
    draw(); loadMine();
  }

  /* ---------- admin ---------- */
  async function admin(m) {
    m.append(crumb(['Dashboard'], ['Admin'], ['Enrolment Bookings']), titleRow('pin', 'Enrolment Bookings', 'Admin'));
    const head = h('div'), list = h('div', { class: 'cd pad ov' }), formCard = h('div', { class: 'cd pad', style: 'margin-top:20px' }), set = h('div', { class: 'cd pad', style: 'margin-top:20px' }); m.append(head, list, formCard, set);
    async function formAdmin(data) {
      const z = await api('admin/book/form', data || {}); if (data) toast(z.msg || 'Could not save the form.'); if (!z.ok) return;
      const f = z.form, file = h('input', { type: 'file', accept: '.pdf,.doc,.docx', 'aria-label': 'Choose the enrolment form' });
      file.onchange = async () => { const x = file.files[0]; if (!x) return; if (x.size > 3 * 1048576) { toast('That file is larger than 3 MB. Save it as a smaller PDF and try again.'); file.value = ''; return; } file.disabled = true; await formAdmin({ name: x.name, dataUrl: await readAsDataUrl(x) }); file.disabled = false; };
      put(formCard, h('h3', { style: 'margin:0 0 6px' }, 'Enrolment form'), h('p', { class: 'mut', style: 'margin:0 0 12px;max-width:720px' }, 'Upload the blank form (PDF or Word, up to 3 MB). Customers and agents download it from the booking page. A new upload replaces the old one.'),
        f ? h('p', {}, h('b', {}, f.name), h('span', { class: 'mut' }, ' · ' + kb(f.size) + ' · uploaded ' + fmt(f.at))) : h('p', { class: 'msg' }, 'No form uploaded yet.'), file,
        f ? h('div', { class: 'pacts', style: 'margin-top:12px' }, h('a', { class: 'btn out sm', href: '/api/book/form', download: f.name }, 'Download'), h('button', { class: 'btn out sm', type: 'button', style: 'color:var(--er)', on: { click: async () => { if (await askOK('Remove the enrolment form? Nobody will be able to download it.')) formAdmin({ remove: 1 }); } } }, 'Remove')) : null);
    }
    let filter = 'open', by = 'all';
    async function load() {
      const r = await api('admin/book/list', { filter, by }); if (!r.ok) return put(list, h('p', { class: 'msg' }, r.msg || 'Could not load. Run supabase/13-enrol-bookings.sql in Supabase first.'));
      const c = r.counts || {}, tabs = [['open', 'Open', (c.new || 0) + (c.confirmed || 0)], ['today', 'Today', r.today], ['tomorrow', 'Tomorrow', r.tomorrow], ['done', 'Completed', c.done || 0], ['cancelled', 'Cancelled', c.cancelled || 0], ['all', 'All', '']];
      put(head, h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin:0 0 14px;align-items:center' }, tabs.map(([k, l, n]) => h('button', { type: 'button', class: 'btn sm ' + (filter === k ? '' : 'out'), on: { click: () => { filter = k; load(); } } }, l + (n !== '' ? ' (' + n + ')' : ''))), h('a', { class: 'btn out sm', style: 'margin-left:auto', href: '/api/admin/book/export', download: '' }, ic('file', 15), 'Download all (CSV)'), h('a', { class: 'btn out sm', href: '/api/admin/book/forms?type=pdf', download: '' }, 'Filled forms (PDF)'), h('a', { class: 'btn out sm', href: '/api/admin/book/forms?type=xlsx', download: '' }, 'Filled forms (Excel)')),
        h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin:0 0 14px;align-items:center' }, h('b', { style: 'font-size:13px' }, 'Booked by:'), [['all', 'Everyone'], ['agent', 'Agents'], ['customer', 'Customers']].map(([k, l]) => h('button', { type: 'button', class: 'btn sm ' + (by === k ? '' : 'out'), on: { click: () => { by = k; load(); } } }, l))));
      if (!r.rows.length) return put(list, emptyBox('pin', 'No bookings here', 'Bookings from customers and agents appear here.'));
      const t = h('table', { class: 'tbl' }, h('tr', {}, ['Reference', 'When / where', 'Person', 'People', 'Status', 'Booked by', ''].map(x => h('th', {}, x))));
      r.rows.forEach(b => t.append(h('tr', {}, h('td', {}, h('code', { class: 'mono' }, b.ref)), h('td', {}, b.kind === 'office' ? [h('b', {}, b.dayLabel), h('div', { class: 'mut' }, b.slot)] : [h('b', {}, 'Home service'), h('div', { class: 'mut' }, b.place)]), h('td', {}, b.name, h('div', { class: 'mut' }, b.phone)), h('td', {}, b.people), h('td', {}, badge(b)), h('td', { class: 'mut' }, h('span', { class: 'badge ' + (b.byAgent ? '' : 'y') }, b.byAgent ? 'Agent' : 'Customer'), h('div', {}, b.uemail)), h('td', { style: 'display:flex;gap:8px;flex-wrap:wrap' }, h('a', { class: 'btn out sm', href: '/api/admin/book/forms?type=pdf&ref=' + encodeURIComponent(b.ref), download: '' }, 'Form PDF'), h('a', { class: 'btn out sm', href: '/api/admin/book/forms?type=xlsx&ref=' + encodeURIComponent(b.ref), download: '' }, 'Excel'), b.status === 'new' ? h('button', { class: 'btn sm', type: 'button', on: { click: async () => { if (!await askOK('Confirm booking ' + b.ref + ' for ' + b.name + '?')) return; const z = await api('admin/book/update', { id: b.id, action: 'confirm' }); toast(z.msg); if (z.ok) load(); } } }, 'Confirm') : null, h('button', { class: 'btn out sm', type: 'button', on: { click: () => open(b) } }, 'Open')))));
      put(list, t);
    }
    function open(b) {
      const row = (k, v) => v ? h('div', { class: 'jrow' }, h('span', { class: 'mut' }, k), h('b', {}, v)) : null;
      const act = async (action, ask) => { const note = await askText(ask, ''); if (note === null) return; const z = await api('admin/book/update', { id: b.id, action, note }); toast(z.msg); if (z.ok) { box.remove(); load(); } };
      const bar = h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin-top:14px' });
      if (b.status === 'new') bar.append(h('button', { class: 'btn sm', type: 'button', on: { click: () => act('confirm', 'Message to the customer (optional), e.g. which gate or who to ask for.') } }, 'Confirm'));
      if (b.status === 'new' || b.status === 'confirmed') bar.append(h('button', { class: 'btn out sm', type: 'button', on: { click: () => act('done', 'Note (optional)') } }, 'Mark completed'), h('button', { class: 'btn out sm', type: 'button', on: { click: () => act('noshow', 'Note (optional)') } }, 'Did not come'), h('button', { class: 'btn out sm', type: 'button', style: 'color:var(--er)', on: { click: () => act('cancel', 'Why is it cancelled? The customer will see this.') } }, 'Cancel'));
      const copy = [b.ref, b.name, b.phone, b.kind === 'office' ? b.dayLabel + ' ' + b.slot : b.place].join(' | ');
      const box = modal('Booking ' + b.ref, h('div', {}, row('Booking from', b.byAgent ? 'Agent' : 'Customer'), row('Status', b.statusText), row('Type', b.kind === 'office' ? 'Office visit' : 'Home service'), row('Date', b.dayLabel), row('Time', b.slot), row('Place', b.place), row(b.byAgent && b.persons.length ? 'Agent contact' : 'Name', b.name), row('Phone', b.phone), row('Email', b.email), row('People', String(b.people) + ' (' + b.who + ')'), row('Customer note', b.bookerNote), row('Booked by', b.uname ? b.uname + ' · ' + b.uemail + (b.uphone ? ' · ' + b.uphone : '') + (b.byAgent ? ' (agent)' : '') : b.uemail), row('Our note', b.adminNote), nameList(b.persons), h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin-top:12px' }, copyBtn(b.phone, 'Copy phone'), copyBtn(copy, 'Copy details'), b.persons.length ? copyBtn(b.persons.map((p, i) => [i + 1 + '.', p.name, p.phone, p.note].filter(Boolean).join(' ')).join('\n'), 'Copy names') : null, b.phone ? h('a', { class: 'btn out sm', href: 'https://wa.me/234' + b.phone.slice(1), target: '_blank', rel: 'noopener' }, 'WhatsApp them') : null), bar));
    }
    async function settings() {
      const r = await api('admin/book/settings'); if (!r.ok) return; const c = r.cfg;
      const on = h('input', { type: 'checkbox' }), office = h('textarea', { class: 'ta', rows: 2, maxlength: 300, placeholder: 'Full address of your enrolment office' }), hours = h('input', { maxlength: 120 }), cap = h('input', { type: 'number', min: 1, max: 500 }), days = h('input', { type: 'number', min: 1, max: 60 }), lead = h('input', { type: 'number', min: 0, max: 14 }), agentNote = h('textarea', { class: 'ta', rows: 2, maxlength: 400, placeholder: 'Optional message shown to agents only' }), note = h('textarea', { class: 'ta', rows: 2, maxlength: 400, placeholder: 'Optional message shown to customers only' });
      on.checked = c.on; office.value = c.office; const tel = h('input', { type: 'tel', maxlength: 11 }); tel.value = c.phone; hours.value = c.hours; cap.value = c.cap; days.value = c.days; lead.value = c.lead; agentNote.value = c.agentNote; note.value = c.note;
      const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], closed = DAYS.map((d, i) => { const k = h('input', { type: 'checkbox' }); k.checked = c.closed.includes(i); return [d, i, k]; }), slots = Object.entries(r.slots).map(([k, l]) => { const x = h('input', { type: 'checkbox' }); x.checked = c.slots.includes(k); return [k, l, x]; });
      const chk = (l, k) => h('label', { style: 'display:inline-flex;gap:6px;align-items:center;margin:0 14px 6px 0;font-size:13.5px' }, k, l), save = h('button', { class: 'btn', type: 'button' }, 'Save booking settings'), msg = h('div', { class: 'msg' });
      let off = [...c.holidays]; const pick = h('input', { type: 'date', 'aria-label': 'Public holiday date' }), chips = h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin:8px 0 0' }); pick.min = new Date().toLocaleDateString('en-CA');
      const paintOff = () => put(chips, off.length ? off.map(d => h('button', { type: 'button', class: 'btn out sm', 'aria-label': 'Remove holiday ' + d, on: { click: () => { off = off.filter(x => x !== d); paintOff(); } } }, new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) + '  ✕')) : h('span', { class: 'mut' }, 'No holidays added.'));
      const holidayBox = h('div', { class: 'fcell wide', style: 'margin:12px 0' }, h('b', {}, 'Public holidays (no booking)'), h('p', { class: 'mut', style: 'margin:2px 0 8px;font-size:13px' }, 'Pick a date, tap Add, then Save booking settings.'),
        h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' }, h('div', { class: 'ig' }, pick), h('button', { type: 'button', class: 'btn sm', on: { click: () => { if (pick.value && !off.includes(pick.value)) { off.push(pick.value); off.sort(); } pick.value = ''; paintOff(); } } }, 'Add holiday')), chips); paintOff();
      save.onclick = async () => { const z = await api('admin/book/settings', { save: 1, cfg: { on: on.checked, office: office.value, phone: tel.value, hours: hours.value, cap: cap.value, days: days.value, lead: lead.value, closed: closed.filter(x => x[2].checked).map(x => x[1]), slots: slots.filter(x => x[2].checked).map(x => x[0]), note: note.value, agentNote: agentNote.value, holidays: off } }); msg.className = 'msg' + (z.ok ? ' good' : ''); msg.textContent = z.ok ? 'Saved. ' + (z.warn || '') : z.msg || 'Could not save.'; };
      put(set, h('h3', { style: 'margin:0 0 6px' }, 'Booking settings'), h('p', { class: 'mut', style: 'margin:0 0 14px;max-width:720px' }, 'Home service customers call or WhatsApp the enrolment number below. You get an email for every booking.'),
        chk('Booking is open', on), holidayBox, h('div', { class: 'fgrid', style: 'margin-top:12px' }, field('Office address (shown only after an office booking)', office, { wide: true }), field('Enrolment phone and WhatsApp', h('div', { class: 'ig' }, tel)), field('Opening days and hours (text)', h('div', { class: 'ig' }, hours)), field('People per time slot', h('div', { class: 'ig' }, cap)), field('How many days ahead can people book', h('div', { class: 'ig' }, days)), field('Earliest booking: days from today', h('div', { class: 'ig' }, lead))),
        h('div', { style: 'margin:6px 0 12px;display:flex;flex-wrap:wrap;align-items:center;gap:2px 0' }, h('b', { style: 'font-size:13px;margin-right:10px' }, 'Closed on: '), closed.map(([d, i, k]) => chk(d, k))), h('div', { style: 'margin:0 0 12px;display:flex;flex-wrap:wrap;align-items:center;gap:2px 0' }, h('b', { style: 'font-size:13px;margin-right:10px' }, 'Time slots offered: '), slots.map(([k, l, x]) => chk(l, x))),
        field('Message for customers', note, { wide: true }), field('Message for agents', agentNote, { wide: true }), h('div', { style: 'margin-top:12px' }, save), msg);
    }
    load(); formAdmin(); settings();
  }
  return { page, admin, navItems, tiles };
})();
