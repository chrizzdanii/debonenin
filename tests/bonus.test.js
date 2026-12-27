const test = require('node:test'), assert = require('node:assert'), H = require('./helpers');
if (H.skip) { test('database tests (skipped)', { skip: H.skip }, () => {}); return; }
const { spawn } = require('child_process'), path = require('path');
const PORT = 7400 + Math.floor(Math.random() * 200), URL = 'http://localhost:' + PORT, jars = {};
let db, proc;
const call = async (who, p, body) => {
  const r = await fetch(URL + '/api/' + p, { method: 'POST', headers: { 'Content-Type': 'application/json', cookie: Object.entries(jars[who] || {}).map(x => x.join('=')).join('; ') }, body: JSON.stringify(body || {}) });
  for (const c of r.headers.getSetCookie()) { const [k, v] = c.split(';')[0].split(/=(.*)/); (jars[who] ||= {})[k] = v; }
  return r.json();
};
const reg = async (who, email) => { const r = await call(who, 'register', { name: 'Ada Obi', email, pass: 'secret123', agree: true, phone: H.phone() }); assert.equal(r.ok, true, who + ': ' + r.msg); };
const bal = async who => (await call(who, 'me')).user.bal;
test.before(async () => {
  db = await H.newDb({ bonus: true });
  proc = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT, DATABASE_URL: db.url, ADMIN_EMAIL: 'boss@test.com', CRON_SECRET: 'test-cron' }, stdio: 'ignore' });
  for (let i = 0; i < 120; i++) { try { if ((await fetch(URL + '/health')).ok) break; } catch {} await new Promise(r => setTimeout(r, 200)); }
});
test.after(async () => { proc.kill(); await db.drop(); });
test('new users get the bonus once per person and cannot send it away', async () => {
  await reg('a', 'ada.obi@gmail.com'); assert.equal(await bal('a'), 100);
  assert.equal((await call('b', 'register', { email: 'adaobi+2@gmail.com', pass: 'secret123', agree: true, phone: H.phone() })).ok, false, 'same Gmail');
  jars.c = { dvd: jars.a.dvd }; await reg('c', 'other@test.com'); assert.equal(await bal('c'), 0, 'same device');
  await reg('boss', 'boss@test.com');
  await call('boss', 'admin/bonus/give'); assert.equal(await bal('a'), 100);
  const s = await call('a', 'p2p/send', { to: 'other@test.com', amount: 100, pass: 'secret123', opId: 'x'.repeat(20) });
  assert.equal(s.ok, false);
  const t = await call('a', 'p2p/send', { to: 'other@test.com', amount: 100, pass: 'secret123', opId: 'y'.repeat(20) });
  assert.match(t.msg, /cannot be sent/);
  assert.equal(await bal('a'), 100);
});
test('unfinished payments are listed however old they are', async () => {
  await db.q("INSERT INTO pay(ref,uid,amt,charged,status,at) SELECT 'OLD1',id,500,500,'pending',now() - interval '400 days' FROM users WHERE email='ada.obi@gmail.com'");
  assert.equal((await call('boss', 'admin/unpaid/get')).count, 1);
});
test('the scheduled job runs the reminder step without errors', async () => {
  const r = await fetch(URL + '/api/cron/jobs', { headers: { authorization: 'Bearer test-cron' } });
  assert.equal((await r.json()).unpaid, 0); // no email service in tests, so nothing is sent
});
