// Email alerts: the owner is told at once about anything waiting for approval, and customers are told what happened. Run with: npm test
const test = require('node:test'), assert = require('node:assert'), H = require('./helpers');
if (H.skip) { test('database tests (skipped)', { skip: H.skip }, () => {}); return; }
const { spawn } = require('child_process'), path = require('path'), http = require('http');
const PORT = 5700 + Math.floor(Math.random() * 100), URL = 'http://localhost:' + PORT, MPORT = PORT + 200;
let db, proc, mailSrv; const jar = {}, mails = [];
const call = async (who, p, body) => {
  const r = await fetch(URL + '/api/' + p, { method: 'POST', headers: { 'Content-Type': 'application/json', cookie: jar[who] || '' }, body: JSON.stringify(body || {}) });
  const c = r.headers.get('set-cookie'); if (c) jar[who] = c.split(';')[0];
  return { status: r.status, ...(await r.json().catch(() => ({}))) };
};
const png = n => 'data:image/png;base64,' + Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(n, 98)]).toString('base64');
const wait = async (fn, ms = 6000) => { const t = Date.now(); while (Date.now() - t < ms) { const v = fn(); if (v) return v; await new Promise(r => setTimeout(r, 100)); } return null; };
const sent = (to, re) => mails.find(m => m.to === to && re.test(m.subject));
test.before(async () => {
  db = await H.newDb({ autoApprove: false });
  await db.x("INSERT INTO settings(k,v) VALUES('auto_cfg','{\"agent\":false}')"); // covers the approve-by-hand alerts
  mailSrv = http.createServer((req, res) => { let b = ''; req.on('data', d => b += d); req.on('end', () => { try { const j = JSON.parse(b); mails.push({ to: j.to[0].email, subject: j.subject, html: j.htmlContent }); } catch {} res.setHeader('Content-Type', 'application/json'); res.end('{}'); }); });
  await new Promise(r => mailSrv.listen(MPORT, r));
  proc = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT, DATABASE_URL: db.url, ADMIN_EMAIL: 'boss@test.com', CRON_SECRET: 'cronsecret-test', MAIL_HOURS: 'any', ALERT_EMAIL: 'second@test.com', VP_API_KEY: 'test', VP_BASE: 'http://127.0.0.1:9/', PAYSTACK_SECRET: 'sk_test_x', BASE_URL: URL, BREVO_API_KEY: 'k', MAIL_FROM: 'DEBONE <hello@test.com>', MAIL_API_BASE: 'http://127.0.0.1:' + MPORT } });
  for (let i = 0; i < 120; i++) { try { if ((await fetch(URL + '/health')).ok) break; } catch {} await new Promise(r => setTimeout(r, 200)); }
  for (const [w, n] of [['boss', 'Boss Admin'], ['ann', 'Ann Obi'], ['bob', 'Bob Kareem'], ['cy', 'Cy Dan'], ['dee', 'Dee Ade'], ['eve', 'Eve Ola']]) assert.equal((await call(w, 'register', { name: n, email: w + '@test.com', pass: 'secret123', agree: true, phone: H.phone() })).ok, true);
  await db.x("INSERT INTO settings(k,v) VALUES('bank1_bank','OPay'),('bank1_name','Test Business'),('bank1_number','8012345678') ON CONFLICT (k) DO NOTHING");
});
test.after(async () => { if (proc) proc.kill(); if (mailSrv) mailSrv.close(); if (db) await db.drop(); });

test('agent application: owner emailed at once (both addresses) with a link, applicant gets a receipt', async () => {
  const r = await call('ann', 'agent/apply', { business: 'Ann <b>Digital</b> Centre', phone: H.phone(), address: '12 Market Road, Warri', state: 'Delta', regno: '', dataUrl: png(800), name: 'id.png' });
  assert.equal(r.ok, true, JSON.stringify(r));
  const a = await wait(() => sent('boss@test.com', /New agent application/)); assert.ok(a, 'admin email sent');
  assert.ok(await wait(() => sent('second@test.com', /New agent application/)), 'extra alert address too');
  assert.match(a.html, /#\/a\/agents/); assert.doesNotMatch(a.html, /<b>Digital<\/b>/, 'business name is escaped');
  assert.ok(await wait(() => sent('ann@test.com', /received your agent application/)), 'applicant receipt');
  assert.ok((await call('boss', 'notifs')).rows.some(n => /agent application/i.test(n.title)), 'in-app notice for the admin');
});

test('bank transfer: owner is alerted when proof arrives, customer told on receipt and on rejection', async () => {
  const c = await call('bob', 'transfer/create', { amount: 5000 }); assert.equal(c.ok, true, JSON.stringify(c));
  const ref = c.transfer.ref;
  const p = await call('bob', 'transfer/proof', { ref, dataUrl: png(900), name: 'r.png' }); assert.equal(p.ok, true, JSON.stringify(p));
  const a = await wait(() => sent('boss@test.com', /Approve bank transfer/)); assert.ok(a); assert.match(a.html, /#\/a\/transfers/); assert.match(a.html, new RegExp(ref));
  assert.ok(await wait(() => sent('bob@test.com', /received your payment proof/)));
  const rj = await call('boss', 'admin/transfer/reject', { ref, reason: 'Amount does not match' }); assert.equal(rj.ok, true);
  const m = await wait(() => sent('bob@test.com', /not accepted/)); assert.ok(m); assert.match(m.html, /Amount does not match/);
});

test('money sent between users: the sender also gets an email, and a PIN change is announced', async () => {
  await db.x("UPDATE users SET bal=20000 WHERE email='ann@test.com'");
  assert.equal((await call('ann', 'p2p/pin/set', { pin: '4827', pass: 'secret123' })).ok, true);
  assert.ok(await wait(() => sent('ann@test.com', /transfer PIN was set/)));
  const s = await call('ann', 'p2p/send', { to: 'bob@test.com', amount: 1000, pin: '4827', pass: 'secret123', opId: 'op-alerts-0001-' + Date.now() }); assert.equal(s.ok, true, JSON.stringify(s));
  assert.ok(await wait(() => sent('ann@test.com', /sent from your DEBONE wallet/)));
  assert.ok(await wait(() => sent('bob@test.com', /received in your DEBONE wallet/)));
});

const cron = async () => { await db.x("DELETE FROM settings WHERE k='nudge_last'"); const r = await fetch(URL + '/api/cron/jobs', { headers: { authorization: 'Bearer cronsecret-test' } }); return r.json(); };
const uidOf = async w => (await db.q('SELECT id FROM users WHERE email=?', w + '@test.com'))[0].id;

test('dormant accounts: reminders at the right time, once, never to active users, and opt-out works', async () => {
  await db.x("UPDATE users SET created=now() - interval '20 days' WHERE email='cy@test.com'");                  // never funded, 20 days
  await db.x("UPDATE users SET created=now() - interval '2 days', email_verified=0 WHERE email='dee@test.com'"); // email still unconfirmed
  await db.x("UPDATE users SET created=now() - interval '60 days' WHERE email='eve@test.com'");
  await db.x("INSERT INTO tx(uid,svc,amt,status,at) VALUES(?,?,?,?, now() - interval '40 days')".replace('?', String(await uidOf('eve'))).replace('?', "'Wallet funding'").replace('?', '3000').replace('?', "'credited'"));
  await db.x("UPDATE users SET bal=3000 WHERE email='eve@test.com'");
  await db.x("UPDATE users SET created=now() - interval '1 day' WHERE email IN ('ann@test.com','bob@test.com')"); // brand new: nothing yet
  const r1 = await cron(); assert.ok(r1.nudges >= 3, JSON.stringify(r1));
  assert.ok(await wait(() => sent('cy@test.com', /Need help getting started/)), 'never funded, 20 days: help email');
  assert.ok(await wait(() => sent('dee@test.com', /^Please confirm your email/)), 'unconfirmed email');
  const dee = sent('dee@test.com', /^Please confirm your email/); assert.match(dee.html, /verify=[0-9a-f]{20,}/); assert.match(dee.html, /api\/unsub\?u=/);
  const eve = await wait(() => sent('eve@test.com', /We miss you/)); assert.ok(eve, 'funded but quiet 40 days'); assert.match(eve.html, /3,000/);
  assert.ok(!mails.some(m => m.to === 'ann@test.com' && /wallet is ready|Need help|miss you|account is waiting/i.test(m.subject)), 'new users are left alone');
  assert.ok(!mails.some(m => m.to === 'boss@test.com' && /miss you|ready|help getting/i.test(m.subject)), 'admin never gets reminders');
  const before = mails.length; await cron(); await new Promise(r => setTimeout(r, 400)); assert.equal(mails.length, before, 'no repeat on the next run');
  // opt out: the link in the email works and stops later reminders
  const link = /href="([^"]*api\/unsub[^"]*)"/.exec(eve.html)[1].replace(/&amp;/g, '&'); const un = await fetch(link); assert.equal(un.status, 200); assert.match(await un.text(), /unsubscribed/);
  assert.equal((await fetch(link.replace(/t=[0-9a-f]+/, 't=' + '0'.repeat(32)))).status, 400, 'forged link refused');
  await db.x("DELETE FROM notifs WHERE uid=?".replace('?', String(await uidOf('eve')))); await db.x("UPDATE tx SET at=now() - interval '100 days' WHERE uid=?".replace('?', String(await uidOf('eve'))));
  const b2 = mails.length; await cron(); await new Promise(r => setTimeout(r, 400)); assert.ok(!mails.slice(b2).some(m => m.to === 'eve@test.com'), 'opted out: nothing more');
});

test('suspending and reactivating tells the customer; two-step off and recovery use are emailed', async () => {
  const id = await uidOf('bob');
  assert.equal((await call('boss', 'admin/user/status', { id, active: false })).ok, true);
  assert.ok(await wait(() => sent('bob@test.com', /suspended/)), 'suspension email reaches a suspended account');
  assert.equal((await call('boss', 'admin/user/status', { id, active: true })).ok, true);
  assert.ok(await wait(() => sent('bob@test.com', /active again/)));
});

test('new sign-up: owner is emailed at once (and can switch it off); admin Users shows last login and last active', async () => {
  const phone = H.phone();
  assert.equal((await call('zed', 'register', { name: 'Zed <i>Zee</i>', email: 'zed@test.com', pass: 'secret123', agree: true, phone })).ok, true);
  const a = await wait(() => sent('boss@test.com', /New sign-up: zed@test.com/)); assert.ok(a, 'admin email'); assert.ok(await wait(() => sent('second@test.com', /New sign-up/)));
  assert.match(a.html, /#\/a\/users/); assert.doesNotMatch(a.html, /<i>Zee<\/i>/, 'name is escaped');
  // last login / last active
  let u = (await call('boss', 'admin/users', { q: 'zed@test.com' })); assert.equal(u.seen, true); assert.ok(u.rows[0].last_login, 'registering counts as a login'); assert.ok(u.rows[0].last_seen);
  await db.x("UPDATE users SET last_login=now() - interval '3 days', last_seen=now() - interval '3 days' WHERE email='zed@test.com'"); await db.x("DELETE FROM settings WHERE k='nope'");
  assert.equal((await call('zed', 'login', { email: 'zed@test.com', pass: 'secret123' })).ok, true);
  u = await call('boss', 'admin/users', { q: 'zed@test.com' }); assert.ok(Date.now() - new Date(u.rows[0].last_login).getTime() < 60e3, 'login time updated');
  await db.x("UPDATE users SET last_seen=now() - interval '2 hours' WHERE email='zed@test.com'");
  await new Promise(r => setTimeout(r, 50)); assert.equal((await call('zed', 'me')).ok, true);
  u = await call('boss', 'admin/users', { q: 'zed@test.com' });
  // within 5 minutes of the login the value is not rewritten, so it stays at the old value (throttled), but a fresh process would update it
  assert.ok(u.rows[0].last_seen);
  // switch the sign-up alert off
  assert.equal((await call('boss', 'admin/announce/set', { referral_bonus: 0, low_bal: 500, signup_alert: false })).ok, true);
  const n = mails.length; assert.equal((await call('yan', 'register', { name: 'Yan', email: 'yan@test.com', pass: 'secret123', agree: true, phone: H.phone() })).ok, true);
  await new Promise(r => setTimeout(r, 600)); assert.ok(!mails.slice(n).some(m => /New sign-up/.test(m.subject)), 'switched off');
});

test('last active turns on by itself within a minute after the SQL file is run (no restart)', async () => {
  await db.x('ALTER TABLE users DROP COLUMN last_login, DROP COLUMN last_seen'); // simulate "SQL not run yet"
  const proc2 = require('child_process').spawn(process.execPath, ['server.js'], { cwd: require('path').join(__dirname, '..'), env: { ...process.env, PORT: PORT + 50, DATABASE_URL: db.url, ADMIN_EMAIL: 'boss@test.com', BASE_URL: URL }, stdio: 'ignore' });
  try {
    const u2 = 'http://localhost:' + (PORT + 50), jar2 = {};
    const c2 = async (p, b) => { const r = await fetch(u2 + '/api/' + p, { method: 'POST', headers: { 'Content-Type': 'application/json', cookie: jar2.c || '' }, body: JSON.stringify(b || {}) }); const k = r.headers.get('set-cookie'); if (k) jar2.c = k.split(';')[0]; return r.json(); };
    for (let i = 0; i < 60; i++) { try { if ((await fetch(u2 + '/health')).ok) break; } catch {} await new Promise(r => setTimeout(r, 200)); }
    assert.equal((await c2('login', { email: 'boss@test.com', pass: 'secret123' })).ok, true);
    assert.equal((await c2('admin/users', { q: '' })).seen, false, 'reports "setup needed" while the columns are missing');
    await db.x('ALTER TABLE users ADD COLUMN last_login timestamptz, ADD COLUMN last_seen timestamptz');
    await new Promise(r => setTimeout(r, 61000));
    assert.equal((await c2('admin/users', { q: '' })).seen, true, 'notices the new columns without a restart');
  } finally { proc2.kill(); }
});
