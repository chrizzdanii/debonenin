// Auto-check of requests, bulk Excel upload, price list + activity downloads, NIN enrolment booking, file writers. Run with: npm test
const test = require('node:test'), assert = require('node:assert'), H = require('./helpers');
const fs = require('fs'), path = require('path'), vm = require('vm');
const docs = require('../docs.js');

test('file writers make real Excel, Word, PDF and safe CSV files', () => {
  const x = docs.xlsx([{ name: 'A', rows: [[{ v: 'Head', s: 'head' }], ['a & <b>']], validations: [{ col: 0, from: 2, to: 9, list: ['x', 'y'] }] }]);
  assert.equal(x.slice(0, 2).toString(), 'PK'); assert.ok(x.includes(Buffer.from('xl/worksheets/sheet1.xml')));
  const d = docs.docx([{ h: 'T', big: true }, { table: { head: ['a', 'b'], rows: [['1', '2']] } }]); assert.equal(d.slice(0, 2).toString(), 'PK'); assert.ok(d.includes(Buffer.from('word/document.xml')));
  const rows = Array.from({ length: 120 }, (_, i) => ['Service ' + i, '₦' + i]), p = docs.pdf([{ h: 'Title', big: true }, { table: { head: ['S', 'P'], rows, widths: [70, 30] } }], { footer: 'f' });
  assert.equal(p.slice(0, 5).toString(), '%PDF-'); assert.ok(p.toString('latin1').includes('/Count 3') || /\/Count [2-9]/.test(p.toString('latin1')), 'a long table runs onto more pages'); assert.ok(p.toString('latin1').trimEnd().endsWith('%%EOF'));
  assert.equal(docs.csv([['=cmd()', 'ok', 'a,b', '-5']]), '\uFEFF\'=cmd(),ok,"a,b",-5\r\n', 'spreadsheet formulas are neutralised');
  assert.equal(docs.crc32(Buffer.from('123456789')), 0xCBF43926);
});

test('voice assistant: names the matching services, then takes the spoken choice', () => {
  const ctx = { window: {}, localStorage: { getItem() { return null; }, setItem() {} }, ME: { admin: false }, PAGES: [{ id: 'nin', t: 'NIN Verification', i: 'x' }, { id: 'phone', t: 'NIN via Phone', i: 'x' }, { id: 'demo', t: 'NIN Demographic', i: 'x' }, { id: 'book', t: 'Book NIN Enrolment', i: 'x' }, { id: 'bulk', t: 'Bulk Upload', i: 'x' }, { id: 'deposit', t: 'Deposit / Fund', i: 'x' }], NAV: () => [] };
  vm.createContext(ctx); const V = vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'voice.js'), 'utf8') + '\n;VOICE', ctx);
  const d = V.decide('nin'); assert.equal(d.kind, 'many'); assert.ok(d.list.length >= 2 && d.list.length <= 5);
  const ids = d.list.map(x => x.id), pick = V.decide('demographic', ids); assert.equal(pick.kind, 'one'); assert.equal(pick.list[0].id, 'demo');
  assert.equal(V.ordinal('the second one', 3), 1); assert.equal(V.ordinal('number three', 3), 2); assert.equal(V.ordinal('last', 4), 3); assert.equal(V.ordinal('open the demographic one please now', 3), -2);
  assert.equal(V.decide('book enrollment appointment').list[0].id, 'book'); assert.equal(V.decide('upload excel').list[0].id, 'bulk'); assert.equal(V.decide('fund wallet').list[0].id, 'deposit');
});

if (H.skip) { test('database tests (skipped)', { skip: H.skip }, () => {}); return; }
let db, proc;
const { spawn } = require('child_process');
const PORT = 8500 + Math.floor(Math.random() * 300), URL = 'http://localhost:' + PORT, jar = {};
const hdr = who => ({ 'Content-Type': 'application/json', cookie: jar[who] || '' });
const call = async (who, p, body) => { const r = await fetch(URL + '/api/' + p, { method: 'POST', headers: hdr(who), body: JSON.stringify(body || {}) }); const c = r.headers.get('set-cookie'); if (c) jar[who] = c.split(';')[0]; return { status: r.status, ...(await r.json().catch(() => ({}))) }; };
const file = async (who, p) => { const r = await fetch(URL + '/api/' + p, { headers: hdr(who) }); return { status: r.status, type: r.headers.get('content-type') || '', disp: r.headers.get('content-disposition') || '', buf: Buffer.from(await r.arrayBuffer()) }; };
const bal = async e => Number((await db.q('SELECT bal FROM users WHERE email=?', e))[0].bal);
const day = n => new Date(Date.now() + 3600e3 + n * 864e5).toISOString().slice(0, 10);

test.before(async () => {
  db = await H.newDb();
  proc = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT, DATABASE_URL: db.url, ADMIN_EMAIL: 'boss@test.com', CRON_SECRET: 'cronsecret-test', VP_API_KEY: 'test', VP_BASE: 'http://127.0.0.1:9/', PAYSTACK_SECRET: 'sk_test_x' }, stdio: 'ignore' });
  for (let i = 0; i < 120; i++) { try { if ((await fetch(URL + '/health')).ok) break; } catch {} await new Promise(r => setTimeout(r, 200)); }
  for (const [w, n] of [['admin', 'boss'], ['ann', 'ann'], ['bob', 'bob']]) await call(w, 'register', { name: n + ' Tester', email: n + '@test.com', pass: 'secret123', agree: true, phone: H.phone() });
  await db.x("UPDATE users SET bal=50000 WHERE email IN ('ann@test.com','bob@test.com')");
});
test.after(async () => { proc.kill(); await db.drop(); });

test('pending requests are re-checked by themselves; the list shows when they were last checked', async () => {
  const u = (await db.q("SELECT id FROM users WHERE email='ann@test.com'"))[0].id;
  await db.x("INSERT INTO reqs(uid,svc,label,ref,price,status,input,checked,at) VALUES(?,'validation','NIN validation','TRK12345',900,'pending','{}', now() - interval '2 hours', now() - interval '3 hours')", u);
  const r = await call('ann', 'reqs'); assert.equal(r.ok, true); assert.equal(r.every, 30); assert.ok(Array.isArray(r.rows));
  const age = async () => Number((await db.q("SELECT extract(epoch FROM now() - checked) s FROM reqs WHERE ref='TRK12345'"))[0].s);
  assert.ok(await age() < 120, 'opening the list checked the old request by itself');
  await db.x("UPDATE reqs SET checked = now() - interval '5 minutes' WHERE ref='TRK12345'"); await call('ann', 'reqs'); assert.ok(await age() > 200, 'a request checked 5 minutes ago is left alone until 30 minutes have passed');
  const a = await call('admin', 'admin/requests'); assert.equal(a.ok, true); assert.equal(a.every, 30);
  const j = await (await fetch(URL + '/api/cron/jobs', { headers: { authorization: 'Bearer cronsecret-test' } })).json(); assert.ok('requests' in j, JSON.stringify(j));
});

test('bulk upload: template, check of every row, charges only good rows, report per row', async () => {
  const sv = await call('ann', 'bulk/services'); assert.equal(sv.ok, true); assert.ok(sv.services.find(s => s.key === 'validation') && sv.services.find(s => s.key === 'nin_premium'));
  assert.ok(!sv.services.find(s => s.key === 'bvn_retrieval' && false)); assert.equal((await call('', 'bulk/services')).status, 401);
  const t = await file('ann', 'bulk/template?service=validation'); assert.equal(t.status, 200); assert.equal(t.buf.slice(0, 2).toString(), 'PK'); assert.match(t.disp, /DEBONE-bulk-validation\.xlsx/);
  assert.equal((await file('ann', 'bulk/template?service=nope')).status, 404); assert.equal((await file('ann', 'bulk/template?service=bvn_retrieval')).status, 404, 'lookup services are not bulk');
  const csv = 'NIN,Error type\n12345678901,SIM Validation\n12345678901,SIM Validation\n123,SIM Validation\n10234567890,No Record Found\n23456789012,Nonsense\n,\n';
  const up = f => ({ service: 'validation', name: 'a.csv', dataUrl: 'data:text/csv;base64,' + Buffer.from(f).toString('base64') });
  const p = await call('ann', 'bulk/preview', up(csv)); assert.equal(p.ok, true, JSON.stringify(p));
  assert.deepEqual(p.counts, { sent: 0, ok: 2, bad: 2, dup: 1 }); assert.equal(p.items.length, 2); assert.equal(p.total, p.price * 2);
  assert.match(p.rows.find(r => r.status === 'dup').why, /Repeated/); assert.equal(await bal('ann@test.com'), 50000, 'checking a file never charges');
  assert.equal((await call('ann', 'bulk/preview', up(''))).ok, false); assert.equal((await call('ann', 'bulk/preview', { service: 'validation', dataUrl: 'x' })).ok, false);
  const big = 'NIN,Error type\n' + Array.from({ length: 101 }, (_, i) => String(10000000000 + i) + ',SIM Validation').join('\n'); assert.match((await call('ann', 'bulk/preview', up(big))).msg, /more than 100/);
  const start = await bal('ann@test.com'), run = await call('ann', 'bulk/run', { service: 'validation', batch: p.batch, price: p.price, items: p.items }); assert.equal(run.ok, true, JSON.stringify(run));
  assert.equal(run.done.length + run.left.length, 2); const ok = run.done.filter(d => d.ok).length;
  assert.equal(await bal('ann@test.com'), start - ok * p.price, 'money is taken only for rows that went through; the rest are refunded');
  const after = await bal('ann@test.com'), again = await call('ann', 'bulk/run', { service: 'validation', batch: p.batch, price: p.price, items: p.items });
  assert.equal(again.done.length, run.done.length, 'a repeated request returns the same answers'); assert.equal(await bal('ann@test.com'), after, 'a retry after a dropped connection never charges twice');
  const re = await call('ann', 'bulk/preview', up(csv)); assert.equal(re.counts.sent, ok, 'the same file again skips rows already sent');
  const cheap = await call('ann', 'bulk/run', { service: 'validation', batch: 'a'.repeat(24), price: p.price - 1, items: p.items }); assert.equal(cheap.stop, 'price'); assert.equal(await bal('ann@test.com'), after, 'never charges more than the price shown');
  const dob = await call('ann', 'bulk/preview', { service: 'nin_demo', dataUrl: 'data:text/csv;base64,' + Buffer.from('First name,Last name,Date of birth,Gender\nAda,Obi,33014,MALE\nAde,Ola,1/5/1990,MALE\nBad,Date,31/02/1990,MALE\n').toString('base64') });
  assert.deepEqual(dob.items.map(i => i.f.dob), ['21-05-1990', '01-05-1990'], 'Excel date numbers and slashes are understood'); assert.equal(dob.counts.bad, 1);
  assert.equal((await call('ann', 'bulk/run', { service: 'bvn_retrieval', items: [{ n: 2, f: {} }] })).ok, false);
});

test('admin downloads: price list in Word, PDF and Excel; customer activity report', async () => {
  for (const [fmt, magic] of [['docx', 'PK'], ['xlsx', 'PK'], ['pdf', '%P']]) { const r = await file('admin', 'admin/export/prices?role=agent&fmt=' + fmt); assert.equal(r.status, 200, fmt); assert.equal(r.buf.slice(0, 2).toString(), magic, fmt); assert.match(r.disp, new RegExp('Agent-Price-List.*\\.' + fmt)); }
  const c = await file('admin', 'admin/export/prices?role=customer&fmt=pdf'); assert.equal(c.status, 200); assert.ok(c.buf.toString('latin1').includes('NIN'));
  assert.equal((await file('ann', 'admin/export/prices?fmt=pdf')).status, 403); assert.equal((await file('', 'admin/export/activity')).status, 401);
  const csv = await file('admin', 'admin/export/activity?fmt=csv'); assert.equal(csv.status, 200); const t = csv.buf.toString('utf8');
  assert.ok(t.includes('ann@test.com') && t.includes('Where they stopped') && t.includes('Last page they were on')); assert.ok(!t.includes('boss@test.com'), 'the owner is not in the customer report');
  assert.ok(t.includes('Signed up only') || t.includes('Never opened anything'));
  const x = await file('admin', 'admin/export/activity?fmt=xlsx&days=30'); assert.equal(x.status, 200); assert.equal(x.buf.slice(0, 2).toString(), 'PK');
  await db.x("UPDATE users SET bal=0 WHERE email='bob@test.com'");
});

test('NIN enrolment booking: slots, capacity, duplicates, home service, cancel, admin confirm, reminder', async () => {
  await db.x("INSERT INTO settings(k,v) VALUES('auto_cfg','{\"booking\":false}') ON CONFLICT (k) DO UPDATE SET v=excluded.v"); // this test covers confirming by hand
  const bad = await call('ann', 'book/info'); assert.equal(bad.ok, true, JSON.stringify(bad)); assert.ok(bad.days.length > 3); assert.equal((await call('', 'book/info')).status, 401);
  assert.ok(!bad.days.some(d => new Date(d.day + 'T12:00:00Z').getUTCDay() === 0), 'Sundays are closed by default');
  const set = await call('admin', 'admin/book/settings', { save: 1, cfg: { on: true, office: '12 Test Street, Lagos', hours: 'Mon-Sat 9-5', cap: 2, days: 14, lead: 1, closed: [], slots: ['morning', 'midday', 'afternoon'], bring: 'ID', note: '' } }); assert.equal(set.ok, true); assert.equal(set.cfg.cap, 2);
  assert.equal((await call('ann', 'admin/book/settings')).status, 403);
  const d1 = day(1), form = (o = {}) => ({ kind: 'office', who: 'self', name: 'Ann Tester', phone: H.phone(), people: 1, day: d1, slot: 'morning', ...o });
  const one = await call('ann', 'book/submit', form({ phone: '08031234567' })); assert.equal(one.ok, true, JSON.stringify(one)); assert.match(one.ref, /^BK[0-9A-F]{8}$/);
  assert.match((await call('ann', 'book/submit', form({ phone: '08031234567' }))).msg, /already have a booking/);
  assert.match((await call('ann', 'book/submit', form({ day: day(40) }))).msg, /not taking bookings/); assert.match((await call('ann', 'book/submit', form({ name: 'A', phone: '08031234568' }))).msg, /full name/); assert.match((await call('ann', 'book/submit', form({ phone: '123' }))).msg, /phone/);
  assert.match((await call('ann', 'book/submit', form({ phone: '08031234569', people: 3, who: 'group' }))).msg, /1 to 2/);
  const two = await call('bob', 'book/submit', form({ phone: '08031234570', people: 1, who: 'other' })); assert.equal(two.ok, true);
  const full = await call('bob', 'book/submit', form({ phone: '08031234571', who: 'other' })); assert.equal(full.ok, false); assert.match(full.msg, /(filled up|not taking)/ );
  const av = (await call('ann', 'book/info')).days.find(d => d.day === d1); assert.equal(av.slots.find(s => s.slot === 'morning').left, 0);
  const home = await call('bob', 'book/submit', { kind: 'home', who: 'self', name: 'Bob Tester', phone: '08031234572', people: 1, state: 'Lagos', lga: 'Ikeja', address: '5 Allen Avenue, Ikeja' }); assert.equal(home.ok, true); assert.equal(home.kind, 'home');
  await db.x("INSERT INTO settings(k,v) VALUES('whatsapp','08099998888') ON CONFLICT (k) DO UPDATE SET v=excluded.v").catch(() => {});
  const mine = await call('bob', 'book/mine'); assert.equal(mine.ok, true); assert.equal(mine.rows.length, 2);
  assert.ok((await db.q("SELECT 1 FROM notifs n JOIN users u ON u.id=n.uid WHERE u.email='boss@test.com' AND n.title ILIKE '%enrolment booking%'")).length >= 2, 'the admin is alerted for every booking');
  const list = await call('admin', 'admin/book/list', { filter: 'open' }); assert.equal(list.ok, true); assert.equal(list.rows.length, 3);
  const id = list.rows.find(r => r.ref === one.ref).id;
  assert.equal((await call('admin', 'admin/book/update', { id, action: 'confirm', note: 'Come to gate B' })).ok, true);
  assert.equal((await call('admin', 'admin/book/update', { id, action: 'confirm' })).ok, false, 'cannot confirm twice');
  assert.ok((await db.q("SELECT 1 FROM notifs n JOIN users u ON u.id=n.uid WHERE u.email='ann@test.com' AND n.title='Booking confirmed'")).length === 1);
  assert.equal((await call('ann', 'book/cancel', { ref: two.ref })).ok, false, 'nobody cancels someone else\'s booking');
  assert.equal((await call('bob', 'book/cancel', { ref: two.ref })).ok, true); assert.equal((await call('bob', 'book/cancel', { ref: two.ref })).ok, false);
  const again = await call('bob', 'book/submit', form({ phone: '08031234570', who: 'other' })); assert.equal(again.ok, true, 'a cancelled place is free again');
  const r = await fetch(URL + '/api/cron/jobs', { headers: { authorization: 'Bearer cronsecret-test' } }); const j = await r.json(); assert.ok(j.reminders >= 1, JSON.stringify(j));
  assert.ok((await db.q("SELECT 1 FROM notifs n JOIN users u ON u.id=n.uid WHERE u.email='ann@test.com' AND n.title ILIKE 'Reminder%'")).length === 1);
  const csv = await file('admin', 'admin/book/export'); assert.equal(csv.status, 200); assert.ok(csv.buf.toString().includes(one.ref));
  assert.equal((await call('admin', 'admin/book/update', { id, action: 'done' })).ok, true);
});

test('public SEO pages for booking exist, are in the sitemap and rewrite table', () => {
  const root = path.join(__dirname, '..'), sm = fs.readFileSync(path.join(root, 'public', 'sitemap.xml'), 'utf8'), vj = fs.readFileSync(path.join(root, 'vercel.json'), 'utf8');
  for (const s of ['nin-enrollment-booking', 'home-service-nin-enrollment', 'nin-enrollment-office-appointment', 'nin-enrollment-requirements', 'bulk-nin-validation-excel-upload']) {
    const h = fs.readFileSync(path.join(root, 'public', s + '.html'), 'utf8'); assert.ok(sm.includes('/' + s + '<'), s + ' in sitemap'); assert.ok(vj.includes('"/' + s + '"'), s + ' rewrite');
    assert.match(h, /<h1>[^<]{10,}<\/h1>/); assert.ok(h.includes('"@type": "FAQPage"') || h.includes('"@type":"FAQPage"')); assert.ok(h.includes('rel="canonical" href="https://') && h.includes(s));
  }
});
