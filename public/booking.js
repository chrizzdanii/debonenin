/* DEBONE Digital Hub - NIN enrolment booking (#/book) and the admin screen (#/a/bookings).
   Server side: booking.js. Loaded before app.js; uses its helpers (h, ic, N, api, crumb, titleRow, emptyBox, toast, fmt, modal, askOK, askText ...). */
window.BOOKING = (() => {
  const put = (el, ...kids) => el.replaceChildren(...kids.flat(9).filter(x => x != null && x !== false));
  const opId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('');
  const navItems = () => [['book', 'Book NIN Enrolment', 'pin']];
  const tiles = () => [{ id: 'book', t: 'Book NIN Enrolment', i: 'pin', hot: 1, tab: 'NIN Agency' }, { id: 'book', t: 'Book NIN Enrolment', i: 'pin', hot: 0, tab: 'Identity' }];
  const badge = (b) => h('span', { class: 'badge ' + (b.status === 'done' || b.status === 'confirmed' ? '' : b.status === 'cancelled' || b.status === 'noshow' ? 'r' : 'y') }, b.statusText);
  const field = (label, el, o = {}) => h('div', { class: 'fcell' + (o.wide ? ' wide' : '') }, h('label', { class: 'lbl' }, label), el);
  const inp = (a) => h('div', { class: 'ig' }, h('input', { autocomplete: 'off', ...a }));
  const WA = '<path d="M20.5 3.5A11 11 0 0 0 3.2 17l-1.2 4.4 4.5-1.2A11 11 0 1 0 20.5 3.5z"/>';

  async function page(m) {
    m.append(crumb(['Dashboard'], ['Book NIN Enrolment']), titleRow('pin', 'Book NIN Enrolment', 'Skip the queue'));
    const box = h('div'); m.append(box);
    const r = await api('book/info');
    if (!r.ok) return box.append(h('div', { class: 'cd pad', style: 'max-width:620px' }, emptyBox('clock', 'Being set up', r.msg || 'Booking is not available yet. Please check back soon.')));
    if (!r.on) return box.append(h('div', { class: 'cd pad', style: 'max-width:620px' }, emptyBox('clock', 'Booking is closed for now', 'Please check back soon, or message us on WhatsApp.')));
    let kind = 'office', slot = '', day = '', op = opId();
    const intro = h('div', { class: 'cd pad mcard' }, h('h3', { class: 'mh' }, ic('pin', 17), 'Enrol for your NIN without the long queue'),
      h('p', { class: 'mut', style: 'margin:0 0 12px;font-size:13.5px;line-height:1.55' }, 'Choose a time to visit our office, or let us come to you. ' + (r.agent ? 'As an agent you can book for your customers too: just enter their name and phone number. ' : '') + 'We confirm every booking and remind you the day before.'),
      r.note ? h('div', { class: 'mban', style: 'margin-top:12px' }, ic('help', 18), h('div', {}, r.note)) : null,
      r.office ? h('div', { class: 'mfee' }, h('div', {}, h('b', {}, 'Our office'), h('small', {}, r.office + (r.hours ? ' · ' + r.hours : '')))) : (r.hours ? h('div', { class: 'mfee' }, h('div', {}, h('b', {}, 'Opening days'), h('small', {}, r.hours))) : null));
    const tiles_ = h('div', { class: 'mtiles', style: 'margin-top:14px;grid-template-columns:repeat(auto-fit,minmax(230px,1fr))' });
    const mk = (k, t, s) => { const b = h('button', { type: 'button', class: 'mtile', 'data-k': k, on: { click: () => { kind = k; paint(); draw(); } } }, h('div', {}, h('b', {}, t), h('small', {}, s)), h('span', { class: 'rd' })); return b; };
    tiles_.append(mk('office', 'Visit our office', 'Pick a date and time. Limited places each slot, so you are attended to quickly.'), mk('home', 'Home service', 'We come to you. You will continue on WhatsApp to agree a time.'));
    const paint = () => tiles_.querySelectorAll('.mtile').forEach(b => b.classList.toggle('on', b.dataset.k === kind));
    intro.append(tiles_); paint();
    const form = h('div', { class: 'cd pad mcard' }), mine = h('div', { class: 'cd pad ov', style: 'margin-top:20px' });
    box.append(intro, form, mine);

    function draw() {
      slot = ''; day = '';
      const who = h('select', { 'aria-label': 'Who is this for' }, Object.entries(r.who).map(([k, v]) => h('option', { value: k }, v)));
      who.value = r.agent ? 'other' : 'self';
      const name = h('input', { autocomplete: 'name', placeholder: 'Full name of the person', maxlength: 80 }), phone = h('input', { type: 'tel', inputmode: 'numeric', placeholder: '080xxxxxxxx', maxlength: 14, autocomplete: 'tel' }), email = h('input', { type: 'email', placeholder: 'Optional', maxlength: 120 }), people = h('input', { type: 'number', min: 1, max: kind === 'office' ? Math.min(r.cap, 20) : 30, value: 1 });
      const note = h('textarea', { class: 'ta', rows: 2, maxlength: 300, placeholder: 'Anything we should know (optional): a child, an elderly person, difficulty with fingerprints …' });
      const sync = () => { if (who.value === 'self') { name.value = name.value || r.me.name; phone.value = phone.value || r.me.phone; email.value = email.value || r.me.email; } if (who.value !== 'group') people.value = 1; people.disabled = who.value !== 'group' && who.value !== 'other'; if (who.value === 'other' && !r.agent) people.disabled = true; };
      who.onchange = () => { if (who.value !== 'self' && name.value === r.me.name) { name.value = ''; phone.value = phone.value === r.me.phone ? '' : phone.value; } sync(); }; sync();
      const msg = h('div', { class: 'msg', role: 'alert' }), go = h('button', { class: 'btn', type: 'button' }, ic(kind === 'home' ? 'send' : 'check', 16), kind === 'home' ? 'Book and continue on WhatsApp' : 'Book my place');
      let extra;
      if (kind === 'office') {
        const dsel = h('select', { 'aria-label': 'Date' }, h('option', { value: '' }, 'Choose a date…'), r.days.map(d => h('option', { value: d.day }, d.label))), slots = h('div', { class: 'mtiles', style: 'margin-top:10px' });
        dsel.onchange = () => { day = dsel.value; slot = ''; const d = r.days.find(x => x.day === day); put(slots, d ? d.slots.map(s => h('button', { type: 'button', class: 'mtile', disabled: !s.left, 'data-s': s.slot, on: { click: () => { slot = s.slot; slots.querySelectorAll('.mtile').forEach(b => b.classList.toggle('on', b.dataset.s === slot)); } } }, h('div', {}, h('b', {}, s.label), h('small', {}, s.left ? s.left + ' place' + (s.left === 1 ? '' : 's') + ' left' : 'Full')), h('span', { class: 'rd' }))) : []); };
        extra = h('div', { class: 'fcell wide' }, h('label', { class: 'lbl' }, 'Date and time'), r.days.length ? [h('div', { class: 'ig' }, ic('clock'), dsel), slots] : h('p', { class: 'msg' }, 'No dates are open right now. Please check back soon or choose home service.'));
      } else {
        const state = h('select', { 'aria-label': 'State' }, h('option', { value: '' }, 'Choose a state…'), r.states.map(s => h('option', { value: s }, s))), lga = h('input', { placeholder: 'Local government area', maxlength: 60 }), addr = h('textarea', { class: 'ta', rows: 2, maxlength: 200, placeholder: 'House number, street, area and a landmark' });
        extra = h('div', { class: 'fcell wide' }, h('div', { class: 'fgrid' }, field('State', h('div', { class: 'ig' }, ic('pin'), state)), field('Local government area', h('div', { class: 'ig' }, lga)), field('Full address to visit', addr, { wide: true })));
        extra.state = state; extra.lga = lga; extra.addr = addr;
      }
      put(form, h('h3', { class: 'mh' }, ic('user', 17), kind === 'office' ? 'Book a visit to our office' : 'Book a home visit'),
        h('div', { class: 'fgrid' }, field('Who is this for?', h('div', { class: 'ig' }, ic('users'), who)), field('Number of people', h('div', { class: 'ig' }, people)), field(who.value === 'group' ? 'Contact person' : 'Full name', h('div', { class: 'ig' }, ic('user'), name)), field('Phone number', h('div', { class: 'ig' }, ic('phone'), phone)), field('Email (optional)', h('div', { class: 'ig' }, ic('mail'), email), { wide: true }), extra, field('Note (optional)', note, { wide: true })),
        r.bring ? h('div', { class: 'mban' }, ic('file', 18), h('div', {}, h('b', {}, 'What to bring. '), r.bring)) : null, msg, go);
      go.onclick = async () => {
        msg.className = 'msg'; msg.textContent = '';
        if (kind === 'office' && (!day || !slot)) { msg.textContent = 'Choose a date and a time.'; return; }
        go.disabled = true; const x = await api('book/submit', { op, kind, who: who.value, name: name.value, phone: phone.value, email: email.value, people: people.value, note: note.value, day, slot, state: extra.state ? extra.state.value : '', lga: extra.lga ? extra.lga.value : '', address: extra.addr ? extra.addr.value : '' }); go.disabled = false;
        if (!x.ok) { msg.textContent = x.msg || 'Could not book. Please try again.'; return; }
        op = opId(); done(x); loadMine();
      };
    }
    function done(x) {
      let timer = null, left = 6; const stay = h('button', { class: 'btn out', type: 'button' }, 'Stay here');
      const wa = x.wa ? h('a', { class: 'btn', href: x.wa, style: 'background:#25d366;color:#fff' }, h('span', { class: 'ic', html: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">' + WA + '</svg>' }), 'Open WhatsApp now') : null, count = h('p', { class: 'mut', style: 'margin:8px 0 0' });
      put(form, h('div', { style: 'text-align:center;padding:10px 0' }, h('div', { class: 'ci', style: 'margin:0 auto 12px;color:var(--ok)' }, ic('check', 44)), h('h3', { style: 'margin:0 0 6px' }, 'Booking received'),
        h('p', { class: 'mut', style: 'margin:0 0 12px' }, x.what || ''), h('div', { class: 'refrow', style: 'justify-content:center;gap:10px' }, h('span', { class: 'mut' }, 'Reference'), h('code', { class: 'mono' }, x.ref), copyBtn(x.ref)),
        x.kind === 'home' ? h('div', { style: 'margin-top:14px' }, h('p', { style: 'margin:0 0 10px' }, x.wa ? 'One more step: chat with us on WhatsApp so we can agree a time for the visit.' : 'Our team will call you shortly to agree a time for the visit.'), wa ? h('div', { style: 'display:flex;gap:10px;justify-content:center;flex-wrap:wrap' }, wa, stay) : null, count)
          : h('p', { style: 'margin:14px 0 0' }, 'We will confirm your slot shortly and remind you the day before. You can see or cancel it below.'),
        h('div', { style: 'margin-top:16px' }, h('button', { class: 'btn out', type: 'button', on: { click: () => { clearInterval(timer); draw(); } } }, 'Book another'))));
      if (x.wa) { const tick = () => { count.textContent = 'Opening WhatsApp in ' + left + ' seconds…'; if (left-- <= 0) { clearInterval(timer); location.href = x.wa; } }; stay.onclick = () => { clearInterval(timer); count.textContent = ''; stay.remove(); }; tick(); timer = setInterval(() => { if (!form.isConnected) { clearInterval(timer); return; } tick(); }, 1000); }
    }
    async function loadMine() {
      const y = await api('book/mine'); if (!y.ok) return;
      if (!y.rows.length) return put(mine, h('h3', { style: 'margin:0 0 8px' }, 'My bookings'), h('p', { class: 'mut', style: 'margin:0' }, 'Your bookings will appear here.'));
      const t = h('table', { class: 'tbl' }, h('tr', {}, ['Reference', 'When / where', 'Person', 'Status', ''].map(x => h('th', {}, x))));
      y.rows.forEach(b => t.append(h('tr', {}, h('td', {}, h('code', { class: 'mono' }, b.ref)), h('td', {}, b.kind === 'office' ? [h('b', {}, b.dayLabel), h('div', { class: 'mut' }, b.slot)] : [h('b', {}, 'Home service'), h('div', { class: 'mut' }, b.place)]), h('td', {}, b.name, h('div', { class: 'mut' }, b.people + (b.people === 1 ? ' person' : ' people'))), h('td', {}, badge(b), b.note ? h('div', { class: 'mut', style: 'font-size:12px;margin-top:4px;max-width:220px' }, b.note) : null),
        h('td', { style: 'display:flex;gap:8px;flex-wrap:wrap' }, y.wa && y.wa[b.ref] ? h('a', { class: 'btn out sm', href: y.wa[b.ref] }, 'Chat on WhatsApp') : null, b.canCancel ? h('button', { class: 'btn out sm', type: 'button', on: { click: async () => { if (!await askOK('Cancel booking ' + b.ref + '?')) return; const z = await api('book/cancel', { ref: b.ref }); toast(z.msg); if (z.ok) { loadMine(); if (kind === 'office') api('book/info').then(i => { if (i.ok) r.days = i.days; }); } } } }, 'Cancel') : null))));
      put(mine, h('h3', { style: 'margin:0 0 12px' }, 'My bookings'), t);
    }
    draw(); loadMine();
  }

  /* ---------- admin ---------- */
  async function admin(m) {
    m.append(crumb(['Dashboard'], ['Admin'], ['Enrolment Bookings']), titleRow('pin', 'Enrolment Bookings', 'Admin'));
    const head = h('div'), list = h('div', { class: 'cd pad ov' }), set = h('div', { class: 'cd pad', style: 'margin-top:20px' }); m.append(head, list, set);
    let filter = 'open';
    async function load() {
      const r = await api('admin/book/list', { filter }); if (!r.ok) return put(list, h('p', { class: 'msg' }, r.msg || 'Could not load. Run supabase/13-enrol-bookings.sql in Supabase first.'));
      const c = r.counts || {}, tabs = [['open', 'Open', (c.new || 0) + (c.confirmed || 0)], ['today', 'Today', r.today], ['tomorrow', 'Tomorrow', r.tomorrow], ['done', 'Completed', c.done || 0], ['cancelled', 'Cancelled', c.cancelled || 0], ['all', 'All', '']];
      put(head, h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin:0 0 14px;align-items:center' }, tabs.map(([k, l, n]) => h('button', { type: 'button', class: 'btn sm ' + (filter === k ? '' : 'out'), on: { click: () => { filter = k; load(); } } }, l + (n !== '' ? ' (' + n + ')' : ''))), h('a', { class: 'btn out sm', style: 'margin-left:auto', href: '/api/admin/book/export', download: '' }, ic('file', 15), 'Download all (CSV)')));
      if (!r.rows.length) return put(list, emptyBox('pin', 'No bookings here', 'Bookings from customers and agents appear here.'));
      const t = h('table', { class: 'tbl' }, h('tr', {}, ['Reference', 'When / where', 'Person', 'People', 'Status', 'Booked by', ''].map(x => h('th', {}, x))));
      r.rows.forEach(b => t.append(h('tr', {}, h('td', {}, h('code', { class: 'mono' }, b.ref)), h('td', {}, b.kind === 'office' ? [h('b', {}, b.dayLabel), h('div', { class: 'mut' }, b.slot)] : [h('b', {}, 'Home service'), h('div', { class: 'mut' }, b.place)]), h('td', {}, b.name, h('div', { class: 'mut' }, b.phone)), h('td', {}, b.people), h('td', {}, badge(b)), h('td', { class: 'mut' }, b.uemail + (b.byAgent ? ' (agent)' : '')), h('td', {}, h('button', { class: 'btn out sm', type: 'button', on: { click: () => open(b) } }, 'Open')))));
      put(list, t);
    }
    function open(b) {
      const row = (k, v) => v ? h('div', { class: 'jrow' }, h('span', { class: 'mut' }, k), h('b', {}, v)) : null;
      const act = async (action, ask) => { const note = await askText(ask, ''); if (note === null) return; const z = await api('admin/book/update', { id: b.id, action, note }); toast(z.msg); if (z.ok) { box.remove(); load(); } };
      const bar = h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin-top:14px' });
      if (b.status === 'new') bar.append(h('button', { class: 'btn sm', type: 'button', on: { click: () => act('confirm', 'Message to the customer (optional), e.g. which gate or who to ask for.') } }, 'Confirm'));
      if (b.status === 'new' || b.status === 'confirmed') bar.append(h('button', { class: 'btn out sm', type: 'button', on: { click: () => act('done', 'Note (optional)') } }, 'Mark completed'), h('button', { class: 'btn out sm', type: 'button', on: { click: () => act('noshow', 'Note (optional)') } }, 'Did not come'), h('button', { class: 'btn out sm', type: 'button', style: 'color:var(--er)', on: { click: () => act('cancel', 'Why is it cancelled? The customer will see this.') } }, 'Cancel'));
      const copy = [b.ref, b.name, b.phone, b.kind === 'office' ? b.dayLabel + ' ' + b.slot : b.place].join(' | ');
      const box = modal('Booking ' + b.ref, h('div', {}, row('Status', b.statusText), row('Type', b.kind === 'office' ? 'Office visit' : 'Home service'), row('Date', b.dayLabel), row('Time', b.slot), row('Place', b.place), row('Name', b.name), row('Phone', b.phone), row('Email', b.email), row('People', String(b.people) + ' (' + b.who + ')'), row('Customer note', b.bookerNote), row('Booked by', b.uname ? b.uname + ' · ' + b.uemail + (b.uphone ? ' · ' + b.uphone : '') + (b.byAgent ? ' (agent)' : '') : b.uemail), row('Our note', b.adminNote), h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin-top:12px' }, copyBtn(b.phone, 'Copy phone'), copyBtn(copy, 'Copy details'), b.phone ? h('a', { class: 'btn out sm', href: 'https://wa.me/234' + b.phone.slice(1), target: '_blank', rel: 'noopener' }, 'WhatsApp them') : null), bar));
    }
    async function settings() {
      const r = await api('admin/book/settings'); if (!r.ok) return; const c = r.cfg;
      const on = h('input', { type: 'checkbox' }), office = h('textarea', { class: 'ta', rows: 2, maxlength: 300, placeholder: 'Full address of your enrolment office' }), hours = h('input', { maxlength: 120 }), cap = h('input', { type: 'number', min: 1, max: 500 }), days = h('input', { type: 'number', min: 1, max: 60 }), lead = h('input', { type: 'number', min: 0, max: 14 }), bring = h('textarea', { class: 'ta', rows: 3, maxlength: 800 }), note = h('textarea', { class: 'ta', rows: 2, maxlength: 400, placeholder: 'Optional message shown on the booking page' });
      on.checked = c.on; office.value = c.office; hours.value = c.hours; cap.value = c.cap; days.value = c.days; lead.value = c.lead; bring.value = c.bring; note.value = c.note;
      const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], closed = DAYS.map((d, i) => { const k = h('input', { type: 'checkbox' }); k.checked = c.closed.includes(i); return [d, i, k]; }), slots = Object.entries(r.slots).map(([k, l]) => { const x = h('input', { type: 'checkbox' }); x.checked = c.slots.includes(k); return [k, l, x]; });
      const chk = (l, k) => h('label', { style: 'display:inline-flex;gap:6px;align-items:center;margin:0 14px 6px 0;font-size:13.5px' }, k, l), save = h('button', { class: 'btn', type: 'button' }, 'Save booking settings'), msg = h('div', { class: 'msg' });
      save.onclick = async () => { const z = await api('admin/book/settings', { save: 1, cfg: { on: on.checked, office: office.value, hours: hours.value, cap: cap.value, days: days.value, lead: lead.value, closed: closed.filter(x => x[2].checked).map(x => x[1]), slots: slots.filter(x => x[2].checked).map(x => x[0]), bring: bring.value, note: note.value } }); msg.className = 'msg' + (z.ok ? ' good' : ''); msg.textContent = z.ok ? 'Saved.' : z.msg || 'Could not save.'; };
      put(set, h('h3', { style: 'margin:0 0 6px' }, 'Booking settings'), h('p', { class: 'mut', style: 'margin:0 0 14px;max-width:720px' }, 'Home service sends the customer to your WhatsApp number' + (r.whatsapp ? '.' : ' (set your WhatsApp number in Settings first, otherwise we tell them you will call).') + ' You get an email for every booking.'),
        chk('Booking is open', on), h('div', { class: 'fgrid', style: 'margin-top:12px' }, field('Office address (shown to customers)', office, { wide: true }), field('Opening days and hours (text)', h('div', { class: 'ig' }, hours)), field('People per time slot', h('div', { class: 'ig' }, cap)), field('How many days ahead can people book', h('div', { class: 'ig' }, days)), field('Earliest booking: days from today', h('div', { class: 'ig' }, lead))),
        h('div', { style: 'margin:6px 0 12px;display:flex;flex-wrap:wrap;align-items:center;gap:2px 0' }, h('b', { style: 'font-size:13px;margin-right:10px' }, 'Closed on: '), closed.map(([d, i, k]) => chk(d, k))), h('div', { style: 'margin:0 0 12px;display:flex;flex-wrap:wrap;align-items:center;gap:2px 0' }, h('b', { style: 'font-size:13px;margin-right:10px' }, 'Time slots offered: '), slots.map(([k, l, x]) => chk(l, x))),
        field('What customers should bring', bring, { wide: true }), field('Extra message on the booking page', note, { wide: true }), h('div', { style: 'margin-top:12px' }, save), msg);
    }
    load(); settings();
  }
  return { page, admin, navItems, tiles };
})();
