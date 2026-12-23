const test = require('node:test'), assert = require('node:assert'), H = require('./helpers');
if (H.skip) { test('database tests (skipped)', { skip: H.skip }, () => {}); return; }
let db;
const { spawn } = require('child_process'), path = require('path');
const PORT = 8100 + Math.floor(Math.random() * 300), URL = 'http://localhost:' + PORT;
const jar = {}; let proc;
const hdr = who => ({ 'Content-Type': 'application/json', cookie: jar[who] || '' });
const call = async (who, p, body) => { const r = await fetch(URL + '/api/' + p, { method: 'POST', headers: hdr(who), body: JSON.stringify(body || {}) }); const c = r.headers.get('set-cookie'); if (c) jar[who] = c.split(';')[0]; return { status: r.status, ...(await r.json().catch(() => ({}))) }; };
const get = async (who, p) => { const r = await fetch(URL + '/api/' + p, { headers: hdr(who) }); return { status: r.status, type: r.headers.get('content-type'), ...(await r.json().catch(() => ({}))) }; };
const png = 'data:image/png;base64,' + Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('a'.repeat(400))]).toString('base64');
const NIN = '12345678901', op = () => 'op' + Math.random().toString(36).slice(2) + Date.now();
const NAMEF = { first: 'Ada', last: 'Obi', mid: '', nin: NIN };
const bal = async e => (await db.q('SELECT bal FROM users WHERE email=?', e))[0].bal;

test.before(async () => {
  db = await H.newDb();
  proc = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT, DATABASE_URL: db.url, ADMIN_EMAIL: 'boss@test.com', VP_API_KEY: 'test', VP_BASE: 'http://127.0.0.1:9/', PAYSTACK_SECRET: 'sk_test_x' }, stdio: 'ignore' });
  for (let i = 0; i < 120; i++) { try { if ((await fetch(URL + '/health')).ok) break; } catch {} await new Promise(r => setTimeout(r, 200)); }
  for (const [w, n] of [['admin', 'boss'], ['ann', 'ann'], ['bob', 'bob']]) await call(w, 'register', { name: n, email: n + '@test.com', pass: 'secret123', agree: true, phone: H.phone() });
  await db.x("UPDATE users SET bal=100000 WHERE email IN ('ann@test.com','bob@test.com')");
});

test.after(async () => { proc.kill(); await db.drop(); });

test('a booking keeps the filled form; only the admin can download it as PDF and Excel', async () => {
  const info = await call('ann', 'book/info', {}); assert.equal(info.ok, true, JSON.stringify(info));
  const day = info.days.find(d => d.slots.some(s => s.left > 0)), slot = day.slots.find(s => s.left > 0).slot;
  const form = { surname: 'Obi', firstname: 'Ada', dob: '1990-03-05', address: '12 Old Refinery Road', state: 'Rivers', phone: '08031234567', height: '165' };
  const r = await call('ann', 'book/submit', { kind: 'office', who: 'self', name: 'Ada Obi', phone: '08031234567', day: day.day, slot, persons: [{ name: 'Ada Obi', form }] });
  assert.equal(r.ok, true, r.msg);
  const dl = async (who, type) => fetch(URL + '/api/admin/book/forms?type=' + type + '&ref=' + r.ref, { headers: hdr(who) });
  const pdf = await dl('admin', 'pdf'); assert.equal(pdf.status, 200); const text = Buffer.from(await pdf.arrayBuffer()).toString('latin1');
  assert.ok(text.startsWith('%PDF') && text.includes('OBI') && text.includes('05/03/1990'));
  const x = await dl('admin', 'xlsx'); assert.equal(x.status, 200); assert.equal(Buffer.from(await x.arrayBuffer()).subarray(0, 2).toString(), 'PK');
  assert.notEqual((await dl('ann', 'pdf')).status, 200);
});

test('bulk upload reads every enrolment field from the template', async () => {
  const t = await (await fetch(URL + '/api/book/template', { headers: hdr('ann') })).text();
  assert.match(t, /Surname/);
  const csv = t.trim() + '\r\nObi,Ada,,05/03/1990,12 Old Refinery Road,Rivers,8031234567,,165,\r\nEze,Bola,,31/02/1990,12 Old Refinery Road,Rivers,,,,\r\n';
  const r = await call('ann', 'book/list', { dataUrl: 'data:text/csv;base64,' + Buffer.from(csv).toString('base64') });
  assert.equal(r.ok, true, r.msg); assert.equal(r.people.length, 1); assert.equal(r.people[0].form.dob, '1990-03-05'); assert.equal(r.people[0].phone, '08031234567');
  assert.match(r.skipped[0].why, /real date/);
});

test('a public holiday set by the admin cannot be booked', async () => {
  const info = await call('ann', 'book/info', {}); const day = info.days.find(d => !d.holiday).day;
  const { cfg } = await call('admin', 'admin/book/settings', {});
  assert.equal((await call('admin', 'admin/book/settings', { save: 1, cfg: { ...cfg, holidays: [day] } })).ok, true);
  const off = (await call('ann', 'book/info', {})).days.find(d => d.day === day);
  assert.equal(off.holiday, true); assert.ok(off.slots.every(s => s.left === 0));
  const r = await call('ann', 'book/submit', { kind: 'office', who: 'self', name: 'Ada Obi', phone: '08039999999', day, slot: cfg.slots[0] });
  assert.equal(r.ok, false); assert.match(r.msg, /public holiday/);
});
