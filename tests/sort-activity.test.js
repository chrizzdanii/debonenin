// User sorting/filtering and the recent activity popup.
const test = require('node:test'), assert = require('node:assert'), H = require('./helpers');
if (H.skip) { test('database tests (skipped)', { skip: H.skip }, () => {}); return; }
let db;
const { spawn } = require('child_process'), path = require('path');
const PORT = 6300 + Math.floor(Math.random() * 200), URL = 'http://localhost:' + PORT;
const jar = {}; let proc;
const call = async (who, p, body) => {
  const r = await fetch(URL + '/api/' + p, { method: 'POST', headers: { 'Content-Type': 'application/json', cookie: jar[who] || '' }, body: JSON.stringify(body || {}) });
  const c = r.headers.get('set-cookie'); if (c) jar[who] = c.split(';')[0];
  return { status: r.status, ...(await r.json().catch(() => ({}))) };
};
const reg = (who, email) => call(who, 'register', { name: who, email, pass: 'secret123', agree: true, phone: H.phone() });
const uid = async email => (await db.q('SELECT id FROM users WHERE email=?', email))[0].id;
const status = async email => (await db.q('SELECT agent_status s FROM users WHERE email=?', email))[0].s;

test.before(async () => {
  db = await H.newDb({ autoApprove: false });
  proc = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT, DATABASE_URL: db.url, ADMIN_EMAIL: 'boss@test.com', VP_API_KEY: 'test', VP_BASE: 'http://127.0.0.1:9/', PAYSTACK_SECRET: 'sk_test_x', BASE_URL: URL } });
  for (let i = 0; i < 120; i++) { try { if ((await fetch(URL + '/health')).ok) break; } catch {} await new Promise(r => setTimeout(r, 200)); }
  await reg('admin', 'boss@test.com'); await reg('amy', 'amy@test.com'); await reg('ben', 'ben@test.com');
});
test.beforeEach(async () => { await db.x('DELETE FROM rate'); });
test.after(async () => { proc.kill(); await db.drop(); });

test('users can be sorted and filtered; bad input falls back safely', async () => {
  const a = await uid('amy@test.com'), b = await uid('ben@test.com');
  await db.x("UPDATE users SET bal=900 WHERE email='amy@test.com'");
  await db.x("UPDATE users SET last_seen=now() - interval '2 days' WHERE email='amy@test.com'");
  await db.x('INSERT INTO pay(ref,uid,amt,status) VALUES(?,?,?,?)', 'R1', a, 5000, 'pending');
  const list = async body => (await call('admin', 'admin/users', body)).rows.map(r => r.id);
  assert.equal((await list({ sort: 'balance', dir: 'desc' }))[0], a);
  assert.equal((await list({ sort: 'active', dir: 'asc' }))[0], a);
  assert.deepEqual(await list({ show: 'unfinished' }), [a]);
  assert.ok(!(await list({ show: 'online' })).includes(a)); assert.ok((await list({ show: 'online' })).includes(b));
  assert.equal((await list({ sort: 'id; DROP TABLE users', show: '__proto__', dir: 'x' })).length, 3);
});

test('activity shows only real events, without personal details, and can be switched off', async () => {
  const a = await uid('amy@test.com'), boss = await uid('boss@test.com');
  assert.deepEqual((await call('x', 'activity')).rows, [], 'nothing happened, so nothing is shown');
  await db.x("INSERT INTO pay(ref,uid,amt,status,at) VALUES('R2',?,5000,'paid',now() - interval '1 hour'),('R3',?,7000,'paid',now() - interval '1 hour'),('R4',?,8000,'pending',now() - interval '1 hour')", a, boss, a);
  await db.x("INSERT INTO tx(uid,svc,amt,status,at) VALUES(?,'NIN Verification 12345678901',-200,'success',now() - interval '1 hour')", a);
  assert.equal((await call('admin', 'admin/activity', { on: true })).on, true); // also clears the short cache
  const rows = (await call('x', 'activity')).rows, text = JSON.stringify(rows);
  assert.deepEqual(rows.map(r => r.text).sort(), ['Someone added \u20a65,000 to their wallet', 'Someone completed a NIN verification']);
  assert.doesNotMatch(text, /amy|12345678901|test\.com/);
  assert.equal((await call('amy', 'admin/activity', { on: false })).status, 403);
  await call('admin', 'admin/activity', { on: false }); assert.deepEqual((await call('x', 'activity')).rows, []);
});

test('office records need a real recent date and a receipt, and never expose the receipt', async () => {
  await call('admin', 'admin/activity', { on: true });
  const d = new Date().toISOString().slice(0, 10);
  const x = await call('admin', 'admin/activity/office', { lines: d + ', photo, 20000, SECRET1\n' + d + ', photo, 100, SECRET1\n01/01/2020, photo, 5, B2\n' + d + ', lottery, 5, B3\n' + d + ', photo, 5,' });
  assert.equal(x.added, 1); assert.equal(x.bad.length, 4);
  const out = JSON.stringify((await call('x', 'activity')).rows);
  assert.match(out, /photo service \(\u20a620,000\)/); assert.doesNotMatch(out, /SECRET1/);
  assert.equal((await call('amy', 'admin/activity/office', {})).status, 403);
  assert.equal((await call('admin', 'admin/activity/office', { remove: 'SECRET1' })).rows.length, 0);
});

test('a request that succeeds shows within a minute, without the request details', async () => {
  const a = await uid('amy@test.com');
  await db.x("INSERT INTO reqs(uid,svc,label,status,input,checked) VALUES(?,'ipe','IPE Clearance','completed','PRIVATE-TRACKING',now() - interval '40 seconds')", a);
  await call('admin', 'admin/activity', { on: true });
  const out = JSON.stringify((await call('x', 'activity')).rows);
  assert.match(out, /got an IPE clearance/); assert.doesNotMatch(out, /PRIVATE/);
});

test('own messages show as announcements; wording posing as customer activity is refused', async () => {
  await call('admin', 'admin/activity', { on: true });
  const x = await call('admin', 'admin/activity/messages', { lines: 'NIN slips available\nSomeone paid 5000\nAda just paid 20,000' });
  assert.deepEqual(x.list, ['NIN slips available']); assert.equal(x.bad.length, 2);
  assert.ok((await call('x', 'activity')).rows.some(r => r.msg && r.text === 'NIN slips available'));
});

test('office records can be uploaded as a spreadsheet, including Excel day numbers', async () => {
  const serial = Math.floor(Date.now() / 864e5) + 25569;
  const csv = 'Date,Service,Amount,Receipt number\n' + serial + ',photo,"20,000",F1\n\n' + serial + ',nope,5,F2\n';
  const x = await call('admin', 'admin/activity/office', { file: 'data:text/csv;base64,' + Buffer.from(csv).toString('base64') });
  assert.equal(x.ok, true); assert.equal(x.added, 0 + x.rows.filter(r => r.ref === 'F1').length); assert.equal(x.added, 1); assert.equal(x.bad.length, 1);
});
