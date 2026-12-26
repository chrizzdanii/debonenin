/* DEBONE Digital Hub - NIN enrolment booking.
   Customers and agents (who can book for their own customers) book a NIN enrolment in one of two ways:
     1. Visit our office: pick a date and a time slot. Each slot holds a limited number of people (set by the admin), so nobody queues for hours.
     2. Home service: fill in where to come, then the page opens WhatsApp with the details already typed, so the chat starts in one tap.
   Login is compulsory (it is the same account as the rest of the site), so every booking has an owner we can email and remind.
   The admin gets an email and an in-app alert for every booking, manages them in Admin -> Enrolment Bookings, sets the office address,
   opening days, slot size and WhatsApp number there, and can download the list as a spreadsheet.
   The day before a visit the customer gets a reminder (sent by the scheduled job in server.js).
   Needs supabase/13-enrol-bookings.sql; until it is run these pages say "being set up" and nothing else is affected. */
'use strict';
const crypto = require('crypto');
const Mailer = require('./mailer');
const { automationCfg } = require('./auto.js');
const docs = require('./docs.js');
const EF = require('./public/enrol-fields.js');
const { readFile } = require('./bulk-invites.js').parse; // the same .xlsx / .csv reader the invitation upload uses

module.exports = function mountBooking({ app, auth, adm, wrap, limit, q, all, run, audit, getSet, setSet, tellUser, alertAdmin, proGate, normPhone, STATES, getWhatsapp, express }) {
  const esc = Mailer.esc;
  const SLOTS = { morning: 'Morning (9am to 12 noon)', midday: 'Midday (12 noon to 2pm)', afternoon: 'Afternoon (2pm to 5pm)' };
  const WHO = { self: 'Myself', other: 'Someone else', child: 'A child', group: 'A group of people' };
  const STATUS = { new: 'Received', confirmed: 'Confirmed', done: 'Completed', cancelled: 'Cancelled', noshow: 'Did not come' };
  const OFFICE = '179 Old Refinery Road, Elelenwo, Port Harcourt, Rivers State', PHONE = '08035988889';
  const visit = c => ({ address: c.office, phone: c.phone, hours: c.hours });
  const DEFAULTS = { on: true, office: OFFICE, phone: PHONE, hours: 'Monday to Saturday, 9am to 5pm', cap: 12, days: 14, lead: 1, closed: [0], slots: ['morning', 'midday', 'afternoon'], note: '', agentNote: '' };

  /* ---------- is the database ready, settings ---------- */
  let OK = false, checkedAt = 0;
  const check = async () => { try { await q('SELECT status FROM enrol_bookings LIMIT 1'); OK = true; } catch { OK = false; } checkedAt = Date.now(); if (OK) await checkList(); return OK; };
  /* lists of names need supabase/14-enrol-lists.sql. Without it, single bookings carry on as before. */
  let LISTS = false, listAt = 0;
  const checkList = async () => { try { await q('SELECT persons FROM enrol_bookings LIMIT 1'); LISTS = true; } catch { LISTS = false; } listAt = Date.now(); return LISTS; };
  const listsOn = async () => LISTS || (Date.now() - listAt > 30000 && (await checkList()));
  const MAX_LIST = 200, MAX_FORM = 3 * 1024 * 1024;
  const people_ = v => { try { const a = JSON.parse(v || '[]'); return Array.isArray(a) ? a : []; } catch { return []; } };
  const listPhone = v => { let d = String(v || '').replace(/\D/g, ''); if (/^[789]\d{9}$/.test(d)) d = '0' + d; return d; }; // Excel drops the leading zero
  function cleanPerson(p) { // -> { person } or { bad }
    let form = null; if (p && p.form) { const r = EF.check(p.form); if (r.bad) return { bad: r.bad }; form = r.form; p = { ...p, name: [form.surname, form.firstname, form.othernames].filter(Boolean).join(' ').slice(0, 80), phone: form.phone || p.phone }; }
    const name = txt(p && p.name, 80), raw = txt(p && p.phone, 30), note = txt(p && p.note, 100);
    if (name.length < 3 || !/\p{L}/u.test(name)) return { bad: 'Enter the full name' };
    const phone = raw ? normPhone(listPhone(raw)) : '';
    if (raw && !phone) return { bad: 'Phone number is not valid (leave it empty if there is none)' };
    return { person: { name, phone: phone || '', note, ...(form ? { form } : {}) } };
  }
  const formInfo = async () => { try { const m = JSON.parse((await getSet('book_form_info')) || 'null'); return m && m.name ? m : null; } catch { return null; } };
  const ready = async () => OK || (Date.now() - checkedAt > 30000 && (await check()));
  const need = wrap(async (req, res, next) => (await ready()) ? next() : res.json({ ok: false, off: true, msg: 'Enrolment booking is being set up. Please try again later.' }));
  const txt = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
  const lines = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f<>]/g, '').replace(/\r/g, '').trim().slice(0, n);
  async function conf() {
    let c = {}; try { const j = JSON.parse((await getSet('book_cfg')) || '{}'); if (j && typeof j === 'object' && !Array.isArray(j)) c = j; } catch {}
    const int = (v, d, lo, hi) => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n >= lo && n <= hi ? n : d; };
    const slots = Array.isArray(c.slots) ? c.slots.filter(s => SLOTS[s]) : DEFAULTS.slots;
    return { on: c.on !== false, office: lines(c.office, 300) || OFFICE, phone: String(c.phone || '').replace(/\D/g, '').slice(0, 11) || PHONE, hours: txt(c.hours == null ? DEFAULTS.hours : c.hours, 120), cap: int(c.cap, DEFAULTS.cap, 1, 500), days: int(c.days, DEFAULTS.days, 1, 60), lead: int(c.lead, DEFAULTS.lead, 0, 14),
      closed: Array.isArray(c.closed) ? c.closed.map(Number).filter(n => n >= 0 && n <= 6) : DEFAULTS.closed, slots: slots.length ? slots : DEFAULTS.slots, holidays: (Array.isArray(c.holidays) ? c.holidays : []).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)), note: lines(c.note, 400), agentNote: lines(c.agentNote, 400) };
  }
  const lagos = (add = 0) => new Date(Date.now() + 3600e3 + add * 864e5).toISOString().slice(0, 10); // today (or later) in Nigeria, as YYYY-MM-DD
  const wday = d => new Date(d + 'T12:00:00Z').getUTCDay();
  const dayLabel = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-NG', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const dateStr = v => v instanceof Date ? v.getFullYear() + '-' + String(v.getMonth() + 1).padStart(2, '0') + '-' + String(v.getDate()).padStart(2, '0') : String(v || '').slice(0, 10); // a database date arrives as a Date at local midnight
  const ACTIVE = "status IN ('new','confirmed')";

  async function availability(c) { // [{ day, label, slots: [{ slot, label, left }] }] for the days we are open
    const from = lagos(c.lead), to = lagos(c.lead + c.days);
    const used = {}; (await all("SELECT day, slot, COALESCE(SUM(people),0)::int n FROM enrol_bookings WHERE kind='office' AND " + ACTIVE + ' AND day >= ? AND day <= ? GROUP BY day, slot', from, to)).forEach(r => { used[dateStr(r.day) + '|' + r.slot] = r.n; });
    const out = [];
    for (let i = c.lead; i <= c.lead + c.days; i++) { const d = lagos(i); if (c.closed.includes(wday(d))) continue; const off = c.holidays.includes(d); out.push({ day: d, holiday: off, label: dayLabel(d) + (off ? ' (public holiday)' : ''), slots: c.slots.map(s => ({ slot: s, label: SLOTS[s], left: off ? 0 : Math.max(0, c.cap - (used[d + '|' + s] || 0)) })) }); }
    return out;
  }
  const waNumber = async c => { let n = c.phone; if (/^0\d{10}$/.test(n)) n = '234' + n.slice(1); return n.length >= 10 ? n : ''; };

  /* ---------- customer / agent ---------- */
  const isAgent = u => !!(u.ownAgent ?? u.agent) && !u.admin;
  const maxFor = (c, u, kind) => kind === 'home' ? 30 : isAgent(u) ? Math.min(c.cap, MAX_LIST) : Math.min(c.cap, 20);

  /* the blank enrolment form the admin uploaded */
  app.get('/api/book/form', auth, limit('bookform', 60, 10 * 60e3), wrap(async (req, res) => {
    let f = null; try { f = JSON.parse((await getSet('book_form')) || 'null'); } catch {}
    if (!f || !f.data) return res.status(404).type('text/plain').send('The enrolment form is not available yet. Please check back soon.');
    res.set('Cache-Control', 'no-store'); res.set('X-Content-Type-Options', 'nosniff'); res.set('Content-Disposition', 'attachment; filename="' + f.name + '"'); res.type(f.type).send(Buffer.from(f.data, 'base64'));
  }));
  app.get('/api/book/template', auth, (req, res) => {
    res.set('Content-Disposition', 'attachment; filename="DEBONE-list-of-people.csv"'); res.type('text/csv; charset=utf-8').send(docs.csv([[...EF.FIELDS.map(f => f[0] === 'dob' ? 'Date of birth (DD/MM/YYYY)' : f[1]), 'Note']]));
  });
  app.post('/api/book/list', auth, proGate, limit('booklist', 30, 10 * 60e3), express.json({ limit: '2mb' }), wrap(async (req, res) => {
    const m = /^data:[^,]*;base64,([A-Za-z0-9+\/=]+)$/.exec(String((req.body || {}).dataUrl || ''));
    if (!m) return res.json({ ok: false, msg: 'Choose an Excel (.xlsx) or CSV file.' });
    const buf = Buffer.from(m[1], 'base64'); if (buf.length > 1024 * 1024) return res.json({ ok: false, msg: 'That file is too large. The limit is 1 MB.' });
    let rows; try { rows = readFile(buf); } catch (e) { return res.json({ ok: false, msg: e.user || 'We could not read that file. Please upload an .xlsx or .csv file.' }); }
    let head = -1, names = [0], ph = 1, nt = 2;
    for (let r = 0; r < Math.min(rows.length, 15); r++) {
      const cells = rows[r].map(x => String(x || '').trim().toLowerCase()), n = cells.map((x, i) => /name/.test(x) ? i : -1).filter(i => i >= 0);
      if (n.length) { head = r; names = n; ph = cells.findIndex(x => /phone|mobile|gsm|tel/.test(x)); nt = cells.findIndex(x => /note|remark|comment/.test(x)); break; }
    }
    const cols = EF.FIELDS.map(f => head < 0 ? -1 : rows[head].findIndex(x => String(x || '').trim().toLowerCase().startsWith(f[1].toLowerCase()))), full = cols[0] >= 0 && cols[1] >= 0; // the full enrolment template
    const people = [], skipped = [], seen = new Set();
    for (let r = head + 1; r < rows.length; r++) {
      const row = rows[r]; if (!row.some(x => String(x || '').trim())) continue;
      let form; if (full) { form = Object.fromEntries(EF.FIELDS.map((f, i) => [f[0], cols[i] >= 0 ? String(row[cols[i]] || '').trim() : ''])); if (/^\d{5}$/.test(form.dob)) form.dob = new Date(Date.UTC(1899, 11, 30) + form.dob * 864e5).toISOString().slice(0, 10); } // Excel stores typed dates as day numbers
      const v = cleanPerson({ form, name: names.map(i => row[i] || '').join(' '), phone: ph >= 0 ? row[ph] : '', note: nt >= 0 ? row[nt] : '' });
      const key = v.person && (v.person.name.toLowerCase() + '|' + v.person.phone);
      if (v.bad || seen.has(key)) { skipped.push({ row: r + 1, why: v.bad || 'Listed twice' }); continue; }
      if (people.length >= MAX_LIST) { skipped.push({ row: r + 1, why: 'Only ' + MAX_LIST + ' people can be uploaded at once' }); continue; }
      seen.add(key); people.push(v.person);
    }
    if (!people.length) return res.json({ ok: false, msg: 'We found no names in that file. Use the list template: Full name, Phone number, Note.' });
    res.json({ ok: true, people, skipped: skipped.slice(0, 50) });
  }));
  app.post('/api/book/info', auth, proGate, need, wrap(async (req, res) => {
    const c = await conf();
    res.json({ ok: true, on: c.on, phone: c.phone, hours: c.hours, note: isAgent(req.user) ? c.agentNote : c.note, cap: c.cap, max: { office: maxFor(c, req.user, 'office'), home: maxFor(c, req.user, 'home') }, isAgent: isAgent(req.user), lists: await listsOn(), form: await formInfo(), slots: SLOTS, who: WHO, states: STATES, agent: !!(req.user.agent || req.user.admin || req.user.staff), me: { name: req.user.name || '', phone: req.user.phone || '', email: req.user.email }, days: c.on ? await availability(c) : [], whatsapp: !!(await waNumber(c)) });
  }));

  const waText = b => 'Hello DEBONE, I booked a NIN enrolment home service on the website.\nReference: ' + b.ref + '\nName: ' + b.name + '\nPhone: ' + b.phone + '\nPeople: ' + b.people + (b.by_agent ? ' (agent booking)' : '') + '\nLocation: ' + [b.address, b.lga, b.state].filter(Boolean).join(', ') + (b.note ? '\nNote: ' + b.note : '') + '\nPlease confirm a time for the visit.';
  app.post('/api/book/submit', auth, proGate, limit('bookmake', 30, 60 * 60e3), express.json({ limit: '600kb' }), need, wrap(async (req, res) => {
    const c = await conf(), b = req.body || {}, u = req.user; if (!c.on) return res.json({ ok: false, msg: 'Booking is closed for now. Please check back soon.' });
    const kind = b.kind === 'home' ? 'home' : b.kind === 'office' ? 'office' : ''; if (!kind) return res.json({ ok: false, msg: 'Choose office visit or home service.' });
    const who = WHO[b.who] ? b.who : 'self', name = txt(b.name, 80), phone = normPhone(b.phone), email = txt(b.email, 120).toLowerCase(), note = txt(b.note, 300);
    let persons = [];
    if (Array.isArray(b.persons) && b.persons.length) {
      if (who !== 'group' && b.persons.length > 1) return res.json({ ok: false, msg: 'A list of names is only for a group booking.' });
      if (!(await listsOn())) return res.json({ ok: false, msg: 'Booking with a list of names is being set up. Please try again later.' });
      if (b.persons.length > MAX_LIST) return res.json({ ok: false, msg: 'A list can hold up to ' + MAX_LIST + ' people.' });
      for (let i = 0; i < b.persons.length; i++) { const v = cleanPerson(b.persons[i]); if (v.bad) return res.json({ ok: false, msg: 'Person ' + (i + 1) + ': ' + v.bad + '.' }); persons.push(v.person); }
    }
    const people = persons.length || Math.floor(Number(b.people) || 1), max = maxFor(c, u, kind), agentBooking = isAgent(u);
    if (name.length < 3 || !/\p{L}/u.test(name)) return res.json({ ok: false, msg: 'Enter the full name of the person (or the contact person for a group).' });
    if (!phone) return res.json({ ok: false, msg: 'Enter a valid Nigerian phone number (11 digits).' });
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return res.json({ ok: false, msg: 'That email address does not look right. Leave it empty if you do not have one.' });
    if (people < 1 || people > max) return res.json({ ok: false, msg: 'Number of people must be from 1 to ' + max + '.' });
    if (who === 'group' && people < 2) return res.json({ ok: false, msg: 'A group is two people or more.' });
    if (who !== 'group' && people > 1 && who !== 'other') return res.json({ ok: false, msg: 'For more than one person, choose "A group of people".' });
    let day = null, slot = null, state = '', lga = '', address = '';
    if (kind === 'office') {
      day = String(b.day || ''); slot = String(b.slot || '');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !c.slots.includes(slot)) return res.json({ ok: false, msg: 'Choose a date and a time.' });
      if (c.holidays.includes(day)) return res.json({ ok: false, msg: 'That day is a public holiday. Please pick another date.' });
      if (day < lagos(c.lead) || day > lagos(c.lead + c.days) || c.closed.includes(wday(day))) return res.json({ ok: false, msg: 'We are not taking bookings for that date. Please pick another.' });
    } else {
      state = 'Rivers'; lga = txt(b.lga, 60); address = txt(b.address, 200);
      if (lga.length < 2) return res.json({ ok: false, msg: 'Enter your area in Port Harcourt.' });
      if (address.length < 8) return res.json({ ok: false, msg: 'Enter the full address we should come to.' });
    }
    const op = /^[a-f0-9]{8,40}$/i.test(String(b.op || '')) ? String(b.op).toLowerCase() : null;
    if (op) { const dup = await q('SELECT ref,kind,status FROM enrol_bookings WHERE uid=? AND op=?', u.id, op); if (dup) return res.json({ ok: true, ref: dup.ref, kind: dup.kind, repeat: true, phone: c.phone, visit: dup.kind === 'office' ? visit(c) : null, wa: dup.kind === 'home' ? await waLink(dup.ref) : '' }); }
    const split = persons.length > 0; // a long list may be shared over several time slots, under the same contact number
    const same = split && kind === 'home' ? null : await q("SELECT ref FROM enrol_bookings WHERE uid=? AND phone=? AND " + ACTIVE + (kind === 'office' ? ' AND day=?' + (split ? ' AND slot=?' : '') : " AND kind='home'") + ' LIMIT 1', u.id, phone, ...(kind === 'office' ? split ? [day, slot] : [day] : []));
    if (same) return res.json({ ok: false, msg: 'You already have a booking for this phone number' + (kind === 'office' ? ' on that day' : '') + ' (' + same.ref + '). Open My Bookings to see it, or cancel it first.' });
    const ref = 'BK' + crypto.randomBytes(4).toString('hex').toUpperCase();
    await run('INSERT INTO enrol_bookings(ref,uid,by_agent,kind,name,phone,email,people,who,day,slot,state,lga,address,note,op) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)', ref, u.id, !!(u.ownAgent ?? u.agent), kind, name, phone, email || null, people, who, day, slot, state || null, lga || null, address || null, note || null, op);
    if (persons.length) await run('UPDATE enrol_bookings SET persons=? WHERE ref=?', JSON.stringify(persons), ref);
    if (kind === 'office') { // the slot is full if this booking pushed it over: undo and say so (two people booking the last place at once)
      const n = (await q("SELECT COALESCE(SUM(people),0)::int n FROM enrol_bookings WHERE kind='office' AND " + ACTIVE + ' AND day=? AND slot=?', day, slot)).n;
      if (n > c.cap) { await run('DELETE FROM enrol_bookings WHERE ref=?', ref); return res.json({ ok: false, msg: 'Sorry, that time just filled up (' + Math.max(0, c.cap - (n - people)) + ' place(s) left). Please choose another time.' }); }
    }
    // the place is reserved and the limit was checked, so an office visit needs nobody to press Confirm
    const auto = kind === 'office' && (await automationCfg(getSet)).booking;
    if (auto) await run("UPDATE enrol_bookings SET status='confirmed', upd=now() WHERE ref=? AND status='new'", ref);
    const what = kind === 'office' ? 'Office visit on ' + dayLabel(day) + ', ' + SLOTS[slot] : 'Home service at ' + [address, lga, state].join(', ');
    await audit(u.email, 'enrol_booking', ref + ' ' + kind + ' ' + (day || state));
    await alertAdmin('booking', 'New ' + (agentBooking ? 'AGENT' : 'customer') + ' enrolment booking ' + ref + ': ' + (kind === 'office' ? dayLabel(day) : 'home service'), { title: agentBooking ? 'New agent enrolment booking' : 'New customer enrolment booking', intro: (u.name || u.email) + (agentBooking ? ' (agent)' : ' (customer)') + ' booked a NIN enrolment for ' + people + ' ' + (people === 1 ? 'person' : 'people') + '.', lines: ['Reference: ' + ref, what, (agentBooking && persons.length ? 'Agent contact: ' : 'Name: ') + name + ' · Phone: ' + phone, persons.length ? persons.length + ' names are on the list in Enrolment Bookings.' : '', note ? 'Note: ' + note : '', kind === 'home' ? 'They are being sent to WhatsApp to chat with you.' : 'Open Enrolment Bookings in the admin to confirm it.'], hash: '/a/bookings', req });
    const formed = await formInfo(), title = auto ? 'Booking confirmed' : agentBooking ? 'Agent booking received' : 'Booking received';
    const formLine = persons.some(p => p.form) ? 'We have your filled enrolment form. You do not need to download or print anything.' : 'Our team will help you complete the enrolment form.';
    await tellUser(u.id, 'order', title, 'We received your ' + (agentBooking ? 'agent ' : '') + 'NIN enrolment booking (' + ref + ') for ' + people + ' ' + (people === 1 ? 'person' : 'people') + '. ' + what + '.', '#/book', auto ? 'Your NIN enrolment booking is confirmed' : 'We received your NIN enrolment booking',
      { title, intro: agentBooking ? 'We received the enrolment booking you made as an agent.' : 'Thank you. We received your NIN enrolment booking.', lines: ['Reference: ' + esc(ref), esc(what), 'People: ' + people, (agentBooking && persons.length ? 'Agent contact: ' : 'Name: ') + esc(name), ...persons.map((p, i) => (i + 1) + '. ' + esc(p.name)).slice(0, 50), persons.length > 50 ? 'And ' + (persons.length - 50) + ' more, listed on your booking page.' : '', formLine, kind === 'office' ? 'We will confirm your slot shortly. You will get a reminder the day before.' : 'Our team will chat with you on WhatsApp to agree a time.', kind === 'office' ? 'Office: ' + esc(c.office) : '', 'Call or WhatsApp: ' + c.phone, kind === 'office' ? 'Map: https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(c.office) : ''] });
    res.json({ ok: true, ref, kind, what, phone: c.phone, visit: kind === 'office' ? visit(c) : null, wa: kind === 'home' ? await waLink(ref) : '' });
  }));
  async function waLink(ref) {
    const c = await conf(), n = await waNumber(c), b = await q('SELECT * FROM enrol_bookings WHERE ref=?', ref); if (!n || !b) return '';
    return 'https://wa.me/' + n + '?text=' + encodeURIComponent(waText(b));
  }
  const mineView = r => ({ ref: r.ref, kind: r.kind, name: r.name, phone: r.phone, people: r.people, who: WHO[r.who] || '', day: r.day ? dateStr(r.day) : '', dayLabel: r.day ? dayLabel(dateStr(r.day)) : '', slot: r.slot ? SLOTS[r.slot] : '', place: r.kind === 'home' ? [r.address, r.lga, r.state].filter(Boolean).join(', ') : '', status: r.status, statusText: STATUS[r.status] || r.status, note: r.admin_note || '', persons: people_(r.persons), byAgent: !!r.by_agent, at: r.at, canCancel: r.status === 'new' || r.status === 'confirmed' });
  app.post('/api/book/mine', auth, proGate, need, wrap(async (req, res) => {
    const c = await conf(); const rows = (await all('SELECT * FROM enrol_bookings WHERE uid=? ORDER BY id DESC LIMIT 50', req.user.id)).map(mineView);
    res.json({ ok: true, phone: c.phone, visit: rows.some(r => r.kind === 'office' && r.canCancel) ? visit(c) : null, rows, wa: await Promise.all((await all("SELECT ref FROM enrol_bookings WHERE uid=? AND kind='home' AND " + ACTIVE + ' ORDER BY id DESC LIMIT 5', req.user.id)).map(async r => [r.ref, await waLink(r.ref)])).then(Object.fromEntries) });
  }));
  app.post('/api/book/cancel', auth, proGate, limit('bookcancel', 30, 60 * 60e3), need, wrap(async (req, res) => {
    const r = await run("UPDATE enrol_bookings SET status='cancelled', upd=now() WHERE ref=? AND uid=? AND " + ACTIVE, String(req.body.ref || ''), req.user.id);
    if (!r.changes) return res.json({ ok: false, msg: 'This booking cannot be cancelled any more.' });
    await alertAdmin('booking', 'Booking cancelled: ' + String(req.body.ref).slice(0, 12), { title: 'A booking was cancelled', intro: (req.user.name || req.user.email) + ' cancelled booking ' + esc(String(req.body.ref).slice(0, 12)) + '.', lines: ['The place is free again.'], hash: '/a/bookings', req });
    res.json({ ok: true, msg: 'Booking cancelled.' });
  }));

  const bringLine = async () => 'Please come with your identity documents.';

  /* ---------- admin ---------- */
  app.post('/api/admin/book/form', adm, limit('bookformset', 20, 10 * 60e3), express.json({ limit: '5mb' }), wrap(async (req, res) => {
    const b = req.body || {};
    if (b.remove) { await setSet('book_form', ''); await setSet('book_form_info', ''); await audit(req.user.email, 'enrol_form', 'removed'); return res.json({ ok: true, form: null, msg: 'Form removed.' }); }
    if (!b.dataUrl) return res.json({ ok: true, form: await formInfo() });
    const m = /^data:[^,]*;base64,([A-Za-z0-9+\/=]+)$/.exec(String(b.dataUrl));
    if (!m) return res.json({ ok: false, msg: 'Choose a PDF or Word file.' });
    const buf = Buffer.from(m[1], 'base64'), ext = (/\.(pdf|docx|doc)$/i.exec(String(b.name || '')) || [])[1]?.toLowerCase();
    const good = ext === 'pdf' ? buf.subarray(0, 4).toString() === '%PDF' : ext === 'docx' ? buf.length > 4 && buf.readUInt32LE(0) === 0x04034b50 : ext === 'doc' ? buf.length > 4 && buf.readUInt32BE(0) === 0xD0CF11E0 : false;
    if (!good) return res.json({ ok: false, msg: 'Choose a real PDF or Word file (.pdf, .docx or .doc).' });
    if (buf.length > MAX_FORM) return res.json({ ok: false, msg: 'That file is larger than 3 MB. Save it as a smaller PDF and try again.' });
    const name = String(b.name).replace(/\.[^.]*$/, '').replace(/[^A-Za-z0-9 _()-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'DEBONE-enrolment-form';
    const info = { name: name + '.' + ext, size: buf.length, at: new Date().toISOString() };
    const type = { pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', doc: 'application/msword' }[ext];
    await setSet('book_form', JSON.stringify({ name: info.name, type, data: m[1] })); await setSet('book_form_info', JSON.stringify(info));
    await audit(req.user.email, 'enrol_form', info.name);
    res.json({ ok: true, form: info, msg: 'Form uploaded. Customers and agents can download it now.' });
  }));
  const SEL = 'SELECT b.*, u.name uname, u.email uemail, u.phone uphone FROM enrol_bookings b JOIN users u ON u.id=b.uid';
  const aView = r => ({ ...mineView(r), id: r.id, uname: r.uname, uemail: r.uemail, uphone: r.uphone, email: r.email || '', state: r.state || '', lga: r.lga || '', address: r.address || '', bookerNote: r.note || '', adminNote: r.admin_note || '' });
  app.post('/api/admin/book/list', adm, need, wrap(async (req, res) => {
    const f = String(req.body.filter || 'open'), today = lagos(), tomorrow = lagos(1), STS = ['new', 'confirmed', 'done', 'cancelled', 'noshow'];
    const [where, args] = f === 'today' ? ["b.kind='office' AND b.day=? AND b.status <> 'cancelled'", [today]] : f === 'tomorrow' ? ["b.kind='office' AND b.day=? AND b.status <> 'cancelled'", [tomorrow]] : f === 'open' ? ["b.status IN ('new','confirmed')", []] : STS.includes(f) ? ['b.status=?', [f]] : ['TRUE', []];
    const by = req.body.by === 'agent' ? ' AND b.by_agent = true' : req.body.by === 'customer' ? ' AND b.by_agent = false' : '';
    const rows = await all(SEL + ' WHERE (' + where + ')' + by + " ORDER BY (b.status IN ('new','confirmed')) DESC, b.day NULLS LAST, b.slot, b.id DESC LIMIT 300", ...args);
    const cnt = Object.fromEntries((await all('SELECT status, COUNT(*)::int n FROM enrol_bookings GROUP BY status')).map(r => [r.status, r.n]));
    const td = (await q("SELECT COALESCE(SUM(people),0)::int n FROM enrol_bookings WHERE kind='office' AND day=? AND " + ACTIVE, today)).n, tm = (await q("SELECT COALESCE(SUM(people),0)::int n FROM enrol_bookings WHERE kind='office' AND day=? AND " + ACTIVE, tomorrow)).n;
    res.json({ ok: true, rows: rows.map(aView), counts: cnt, today: td, tomorrow: tm });
  }));
  app.post('/api/admin/book/update', adm, limit('bookupd', 120, 10 * 60e3), need, wrap(async (req, res) => {
    const id = Number(req.body.id) || 0, action = String(req.body.action || ''), note = txt(req.body.note, 400), to = { confirm: 'confirmed', done: 'done', cancel: 'cancelled', noshow: 'noshow' }[action];
    if (!to) return res.json({ ok: false, msg: 'Unknown action.' });
    const b = await q('SELECT * FROM enrol_bookings WHERE id=?', id); if (!b) return res.json({ ok: false, msg: 'Booking not found.' });
    const from = { confirmed: ['new'], done: ['new', 'confirmed'], cancelled: ['new', 'confirmed'], noshow: ['new', 'confirmed'] }[to];
    const r = await run('UPDATE enrol_bookings SET status=?, admin_note=?, upd=now() WHERE id=? AND status = ANY(?)', to, note || b.admin_note || null, id, from);
    if (!r.changes) return res.json({ ok: false, msg: 'This booking is already ' + (STATUS[b.status] || b.status).toLowerCase() + '.' });
    await audit(req.user.email, 'enrol_booking_' + to, b.ref);
    const c = await conf(), when = b.kind === 'office' ? dayLabel(dateStr(b.day)) + ', ' + SLOTS[b.slot] : 'home service';
    if (to === 'confirmed') await tellUser(b.uid, 'order', 'Booking confirmed', 'Your NIN enrolment booking ' + b.ref + ' is confirmed: ' + when + '.' + (note ? ' ' + note : ''), '#/book', 'Your NIN enrolment booking is confirmed',
      { title: 'Booking confirmed', intro: 'Good news. Your NIN enrolment booking is confirmed.', lines: ['Reference: ' + esc(b.ref), esc(when), b.kind === 'office' ? 'Office: ' + esc(c.office) : '', 'Call or WhatsApp: ' + c.phone, note ? esc(note) : '', await bringLine(b)] });
    else if (to === 'cancelled') await tellUser(b.uid, 'order', 'Booking cancelled', 'Your NIN enrolment booking ' + b.ref + ' was cancelled.' + (note ? ' ' + note : ' Please book another time.'), '#/book', 'Your NIN enrolment booking was cancelled',
      { title: 'Booking cancelled', intro: 'We had to cancel your NIN enrolment booking ' + esc(b.ref) + '.', lines: [note ? esc(note) : 'Please book another date. We are sorry for the trouble.'] });
    else if (to === 'done') await tellUser(b.uid, 'order', 'Enrolment completed', 'Your NIN enrolment (' + b.ref + ') is completed. Thank you for choosing us.' + (note ? ' ' + note : ''), '#/book', 'Your NIN enrolment is completed', { title: 'Enrolment completed', intro: 'Your NIN enrolment is completed. Thank you for choosing DEBONE.', lines: [note ? esc(note) : 'Keep your slip safe. You can validate, print or modify your NIN from your dashboard.'] });
    res.json({ ok: true, msg: 'Updated.' });
  }));
  app.post('/api/admin/book/settings', adm, need, wrap(async (req, res) => {
    let warn = '';
    if (req.body.save) {
      const b = req.body.cfg || {}, cur = await conf(), next = { ...cur, on: b.on !== false && b.on !== 0, office: lines(b.office, 300), phone: String(b.phone || '').replace(/\D/g, '').slice(0, 11), hours: txt(b.hours, 120), cap: Math.min(500, Math.max(1, Math.floor(Number(b.cap)) || cur.cap)), days: Math.min(60, Math.max(1, Math.floor(Number(b.days)) || cur.days)), lead: Math.min(14, Math.max(0, Number.isFinite(Math.floor(Number(b.lead))) ? Math.floor(Number(b.lead)) : cur.lead)), closed: (Array.isArray(b.closed) ? b.closed : cur.closed).map(Number).filter(n => n >= 0 && n <= 6), slots: (Array.isArray(b.slots) ? b.slots : cur.slots).filter(s => SLOTS[s]), note: lines(b.note, 400), agentNote: lines(b.agentNote, 400), holidays: [...new Set(Array.isArray(b.holidays) ? b.holidays : cur.holidays)].filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= lagos()).sort().slice(0, 100) };
      if (!next.slots.length) return res.json({ ok: false, msg: 'Keep at least one time slot open.' });
      await setSet('book_cfg', JSON.stringify(next)); await audit(req.user.email, 'enrol_settings', 'cap ' + next.cap + ', days ' + next.days + ', holidays ' + next.holidays.length);
      if (next.holidays.length) { const n = Number((await q("SELECT COUNT(*) n FROM enrol_bookings WHERE kind='office' AND status IN ('new','confirmed') AND day IN (" + next.holidays.map(() => '?').join(',') + ')', ...next.holidays)).n); if (n) warn = n + ' existing booking(s) fall on a holiday. Please contact those people to choose another date.'; }
    }
    res.json({ ok: true, warn, cfg: await conf(), slots: SLOTS, whatsapp: !!(await waNumber(await conf())) });
  }));
  app.get('/api/admin/book/forms', adm, limit('bookforms', 60, 10 * 60e3), need, wrap(async (req, res) => {
    const ref = String(req.query.ref || ''), rows = await all(SEL + " WHERE " + (ref ? 'b.ref=?' : "b.status IN ('new','confirmed')") + ' ORDER BY b.id DESC LIMIT 1000', ...(ref ? [ref] : []));
    const list = rows.flatMap(b => people_(b.persons).filter(p => p.form).map(p => ({ b, f: p.form })));
    if (!list.length) return res.status(404).type('text/plain').send('No filled enrolment forms here yet.');
    const val = (f, k) => k === 'dob' && f.dob ? f.dob.split('-').reverse().join('/') : String(f[k] || '').toUpperCase(), when = b => b.day ? dateStr(b.day).split('-').reverse().join('/') : '';
    const pdf = req.query.type === 'pdf', name = 'DEBONE-enrolment-forms-' + (ref.replace(/\W/g, '') || 'open');
    const buf = pdf ? docs.pdf(list.flatMap(({ b, f }, i) => [...(i ? [{ page: true }] : []), { h: 'NATIONAL IDENTIFICATION NUMBER (NIN) ENROLMENT FORM' }, { p: 'Booking reference: ' + b.ref }, { gap: true },
      { table: { head: ['Field', 'Details'], widths: [32, 68], rows: [...EF.FIELDS.map(x => [(x[0] === 'height' ? 'HEIGHT (CM)' : x[1].toUpperCase()), val(f, x[0])]), ['DATE OF ENROLMENT', when(b)]] } }]), { footer: 'DEBONE Digital Hub' })
      : docs.xlsx([{ name: 'Enrolment forms', rows: [['Reference', ...EF.FIELDS.map(x => x[1]), 'Date of enrolment'], ...list.map(({ b, f }) => [b.ref, ...EF.FIELDS.map(x => val(f, x[0])), when(b)])] }]);
    await audit(req.user.email, 'enrol_forms_download', (ref || 'open bookings') + ' · ' + list.length);
    res.set('Cache-Control', 'no-store'); res.set('Content-Disposition', 'attachment; filename="' + name + (pdf ? '.pdf"' : '.xlsx"'));
    res.type(pdf ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').send(buf);
  }));
  app.get('/api/admin/book/export', adm, limit('bookexp', 20, 10 * 60e3), need, wrap(async (req, res) => {
    const rows = await all(SEL + ' ORDER BY b.id DESC LIMIT 5000');
    const buf = docs.csv([['Reference', 'Status', 'Type', 'Date', 'Time', 'Name', 'Phone', 'Email', 'People', 'For', 'State', 'LGA', 'Address', 'Booked by', 'Agent booking', 'Note', 'Admin note', 'Created', 'Names on the list'],
      ...rows.map(r => [r.ref, STATUS[r.status], r.kind === 'home' ? 'Home service' : 'Office visit', r.day ? dateStr(r.day) : '', r.slot ? SLOTS[r.slot] : '', r.name, r.phone, r.email || '', r.people, WHO[r.who], r.state || '', r.lga || '', r.address || '', r.uemail, r.by_agent ? 'Yes' : 'No', r.note || '', r.admin_note || '', new Date(r.at).toISOString(), people_(r.persons).map((p, i) => (i + 1) + '. ' + p.name + (p.phone ? ' ' + p.phone : '') + (p.note ? ' (' + p.note + ')' : '')).join('; ')])]);
    await audit(req.user.email, 'export_bookings', rows.length + ' rows');
    res.set('Cache-Control', 'no-store'); res.set('Content-Disposition', 'attachment; filename="DEBONE-enrolment-bookings-' + lagos() + '.csv"'); res.type('text/csv; charset=utf-8').send(buf);
  }));

  /* the day before a visit: a reminder to the customer (called by the scheduled job; each booking is reminded once) */
  async function remind() {
    if (!(await ready())) return { sent: 0 };
    const c = await conf(); let sent = 0;
    for (const b of await all("SELECT * FROM enrol_bookings WHERE kind='office' AND day=? AND " + ACTIVE + ' AND remind=false LIMIT 40', lagos(1))) {
      if (!(await run('UPDATE enrol_bookings SET remind=true WHERE id=? AND remind=false', b.id)).changes) continue;
      const when = dayLabel(dateStr(b.day)) + ', ' + SLOTS[b.slot];
      await tellUser(b.uid, 'order', 'Reminder: your NIN enrolment is tomorrow', 'Reminder: ' + when + (c.office ? ' at ' + c.office : '') + ' (booking ' + b.ref + ').', '#/book', 'Reminder: your NIN enrolment is tomorrow',
        { title: 'See you tomorrow', intro: 'A quick reminder about your NIN enrolment booking.', lines: ['Reference: ' + esc(b.ref), esc(when), 'Office: ' + esc(c.office), 'Call or WhatsApp: ' + c.phone, await bringLine(b), 'Cannot come? Open My Bookings and cancel so someone else can have the place.'] }).catch(() => {}); sent++;
    }
    return { sent };
  }
  async function cleanup() { try { if (await ready()) await run("UPDATE enrol_bookings SET email=NULL, address=NULL, note=NULL WHERE status IN ('done','cancelled','noshow') AND upd < now() - interval '180 days' AND (email IS NOT NULL OR address IS NOT NULL OR note IS NOT NULL)"); if (await listsOn()) await run("UPDATE enrol_bookings SET persons=NULL WHERE status IN ('done','cancelled','noshow') AND upd < now() - interval '180 days' AND persons IS NOT NULL"); } catch {} }
  return { check, ready, remind, cleanup };
};
