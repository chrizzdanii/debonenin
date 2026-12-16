// Professional features: password reset, email verification, notifications, tickets, receipts and statements, referrals,
// delete/export my data, announcements, maintenance mode, system page and backup.
const test = require('node:test'), assert = require('node:assert'), H = require('./helpers');
if (H.skip) { test('database tests (skipped)', { skip: H.skip }, () => {}); return; }
const { spawn } = require('child_process'), http = require('http'), path = require('path'), crypto = require('crypto');
let db, proc, fake; const jar = {}, ips = {};
const PORT = 7700 + Math.floor(Math.random() * 200), FAKE = PORT + 400, URL = 'http://localhost:' + PORT;
const BREVO = []; // every email the site tries to send arrives here (a fake Brevo)
const ipFor = who => ips[who] || (ips[who] = '10.8.' + Object.keys(ips).length + '.1');
const call = async (who, p, body) => { const r = await fetch(URL + '/api/' + p, { method: 'POST', headers: { 'Content-Type': 'application/json', cookie: jar[who] || '', 'X-Forwarded-For': ipFor(who) }, body: JSON.stringify(body || {}) }); const c = r.headers.get('set-cookie'); if (c) jar[who] = c.split(';')[0]; return r.json(); };
const reg = (who, extra = {}) => call(who, 'register', { email: who + '@test.com', pass: 'secret123', agree: true, phone: H.phone(), name: who + ' Tester', ...extra });
const lastMail = to => [...BREVO].reverse().find(m => m.to[0].email === to);
const tokenFrom = m => (/[?&](?:reset|verify)=([a-f0-9]{64})/.exec(m.htmlContent) || [])[1];
const uid = async who => (await db.q('SELECT id FROM users WHERE email=?', who + '@test.com'))[0].id;
// authenticator code, same maths the server uses
const b32d = s => { let bits = ''; for (const ch of s) bits += 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(ch).toString(2).padStart(5, '0'); const out = []; for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2)); return Buffer.from(out); };
const code = (secret, step) => { const b = Buffer.alloc(8); b.writeBigUInt64BE(BigInt(step)); const h = crypto.createHmac('sha1', b32d(secret)).update(b).digest(); const o = h[19] & 15; return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0'); };
test.before(async () => {
  db = await H.newDb({ autoApprove: false });
  fake = http.createServer((req, res) => { let b = ''; req.on('data', d => b += d); req.on('end', () => { let j = {}; try { j = JSON.parse(b); } catch {} res.setHeader('Content-Type', 'application/json');
    if (req.url.includes('/smtp/email')) { BREVO.push(j); return res.end('{"messageId":"x"}'); }
    if (req.url.includes('bvn_retrieval.php')) return res.end(JSON.stringify({ success: true, data: { status: 'completed', phone: j.phone, first_name: 'Aisha', last_name: 'Bello', bvn: '22212345678', bvns: ['22212345678'] } }));
    res.end('{"status":"error"}'); }); }).listen(FAKE);
  proc = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT, DATABASE_URL: db.url, ADMIN_EMAIL: 'boss@test.com', VP_API_KEY: 'test', VP_BASE: 'http://127.0.0.1:' + FAKE + '/', BASE_URL: URL, BREVO_API_KEY: 'k', MAIL_FROM: 'DEBONE <hello@test.com>', MAIL_API_BASE: 'http://127.0.0.1:' + FAKE } });
  for (let i = 0; i < 120; i++) { try { if ((await fetch(URL + '/health')).ok) break; } catch {} await new Promise(r => setTimeout(r, 200)); }
  await reg('boss');
});
test.after(async () => { proc.kill(); fake.close(); await db.drop(); });
const fund = async (who, n) => (await call('boss', 'admin/wallet/fund', { id: await uid(who), amount: n, note: 'test funding', opId: 'op-' + Math.random().toString(36).slice(2, 12) }));
const order = who => call(who, 'run', { service: 'bvn_retrieval', f: { phone: '0801111' + String(Math.floor(1000 + Math.random() * 8999)), slip_type: 'none' } });

test('sign-up sends a welcome email with a confirm link, and the link confirms the email', async () => {
  assert.equal((await reg('amaka')).ok, true);
  const m = lastMail('amaka@test.com'); assert.ok(m, 'welcome email sent'); assert.match(m.subject, /Welcome/);
  assert.equal((await call('amaka', 'me')).emailVerified, false);
  const t = tokenFrom(m); assert.ok(t);
  assert.equal((await call('anon', 'email/verify', { token: 'f'.repeat(64) })).ok, false);
  assert.equal((await call('anon', 'email/verify', { token: t })).ok, true);
  assert.equal((await call('amaka', 'me')).emailVerified, true);
  assert.equal((await call('anon', 'email/verify', { token: t })).ok, false); // a link works once
});
test('forgot password: same answer for unknown emails, one-time link, new password works, old one dies, devices signed out', async () => {
  const a = await call('x1', 'pw/forgot', { email: 'nobody@test.com' }), b = await call('x2', 'pw/forgot', { email: 'amaka@test.com' });
  assert.equal(a.ok, true); assert.equal(a.msg, b.msg); // an outsider cannot tell which emails have accounts
  assert.equal(BREVO.filter(x => x.to[0].email === 'nobody@test.com').length, 0);
  const m = lastMail('amaka@test.com'); assert.match(m.subject, /Reset/); const t = tokenFrom(m); assert.ok(t);
  assert.equal((await call('amaka', 'me')).ok, true);
  assert.equal((await call('x3', 'pw/reset', { token: t, pass: 'short' })).ok, false);
  assert.equal((await call('x3', 'pw/reset', { token: 'a'.repeat(64), pass: 'brandnew123' })).ok, false);
  assert.equal((await call('x3', 'pw/reset', { token: t, pass: 'brandnew123' })).ok, true);
  assert.equal((await call('x3', 'pw/reset', { token: t, pass: 'another12345' })).ok, false);
  assert.equal((await call('amaka', 'me')).auth, false); // the old session was signed out
  assert.equal((await call('amaka', 'login', { email: 'amaka@test.com', pass: 'secret123' })).ok, false);
  assert.equal((await call('amaka', 'login', { email: 'amaka@test.com', pass: 'brandnew123' })).ok, true);
  assert.match(lastMail('amaka@test.com').subject, /password was changed/);
});
test('the reset link expires, and only its hash is stored', async () => {
  await call('x4', 'pw/forgot', { email: 'amaka@test.com' }); const t = tokenFrom(lastMail('amaka@test.com'));
  assert.ok(!(await db.q('SELECT hash FROM tokens')).map(r => r.hash).includes(t));
  await db.x("UPDATE tokens SET exp = now() - interval '1 minute' WHERE kind='reset'");
  assert.equal((await call('x4', 'pw/reset', { token: t, pass: 'brandnew456' })).ok, false);
});
test('funding creates a notification and an email; unread count and mark-as-read work', async () => {
  await call('boss', 'login', { email: 'boss@test.com', pass: 'secret123' });
  const f = await fund('amaka', 5000); assert.equal(f.ok, true, f.msg);
  const n = await call('amaka', 'notifs'); assert.ok(n.rows.some(r => /funded/i.test(r.title)), JSON.stringify(n.rows.map(r => r.title))); assert.ok(n.unread >= 1);
  assert.ok(BREVO.some(m => /added to your DEBONE wallet/.test(m.subject)));
  assert.equal((await call('amaka', 'notifs/read', { all: true })).unread, 0); assert.equal((await call('amaka', 'me')).unread, 0);
});
test('receipts and statements: only your own, with totals', async () => {
  const o = await order('amaka'); assert.equal(o.ok, true, o.msg);
  const h = (await call('amaka', 'history')).rows; assert.ok(h.length >= 2);
  const row = (await db.q("SELECT id,amt FROM tx WHERE uid=? AND status='success' ORDER BY id DESC LIMIT 1", await uid('amaka')))[0];
  const r = await call('amaka', 'receipt', { id: row.id }); assert.equal(r.ok, true); assert.match(r.receipt.no, /^DV\d{8}$/); assert.equal(r.receipt.amt, row.amt); assert.equal(r.receipt.email, 'amaka@test.com');
  await reg('bimbo'); assert.equal((await call('bimbo', 'receipt', { id: row.id })).ok, false); // nobody else can open it
  const s = await call('amaka', 'statement', {}); assert.equal(s.ok, true); assert.ok(s.rows.length >= 2); assert.equal(s.totals.in, 5000); assert.ok(s.totals.out > 0); assert.ok(s.rows.every(x => /^DV\d{8}$/.test(x.no)));
  assert.equal((await call('amaka', 'statement', { from: '2020-01-01', to: '2020-01-31' })).rows.length, 0);
});
test('low wallet balance alert is raised once a day', async () => {
  const id = await uid('amaka'); await db.x('UPDATE users SET bal=2000 WHERE id=?', id); await db.x('DELETE FROM notifs WHERE uid=?', id);
  assert.equal((await order('amaka')).ok, true); assert.equal((await call('amaka', 'notifs')).rows.filter(r => /Low wallet/.test(r.title)).length, 1);
  await db.x('UPDATE users SET bal=2000 WHERE id=?', id); assert.equal((await order('amaka')).ok, true);
  assert.equal((await call('amaka', 'notifs')).rows.filter(r => /Low wallet/.test(r.title)).length, 1, 'not repeated within a day');
});
test('referrals: code, one-time bonus on the first completed order, no self-referral, bonus off by default', async () => {
  const mine = await call('amaka', 'referral'); assert.match(mine.code, /^[A-Z2-9]{8}$/); assert.match(mine.link, /ref=/); assert.equal(mine.bonus, 0);
  const set = await call('boss', 'admin/announce/set', { referral_bonus: 150, low_bal: 500 }); assert.equal(set.ok, true);
  assert.equal((await reg('chidi', { ref: mine.code })).ok, true);
  assert.equal((await db.q('SELECT referred_by FROM users WHERE email=?', 'chidi@test.com'))[0].referred_by, await uid('amaka'));
  const before = (await db.q('SELECT bal FROM users WHERE email=?', 'amaka@test.com'))[0].bal;
  await db.x("UPDATE users SET bal=9000 WHERE email='chidi@test.com'"); assert.equal((await call('chidi', 'referral')).rows.length, 0);
  assert.equal((await order('chidi')).ok, true);
  assert.equal((await db.q('SELECT bal FROM users WHERE email=?', 'amaka@test.com'))[0].bal, before + 150);
  assert.ok((await db.q("SELECT 1 FROM tx WHERE uid=? AND svc='Referral bonus' AND amt=150", await uid('amaka'))).length === 1);
  assert.equal((await order('chidi')).ok, true); assert.equal((await db.q("SELECT COUNT(*)::int n FROM tx WHERE uid=? AND svc='Referral bonus'", await uid('amaka')))[0].n, 1, 'paid once only');
  const view = await call('amaka', 'referral'); assert.equal(view.rows.length, 1); assert.equal(view.rows[0].paid, true); assert.equal(view.earned, 150);
  assert.ok((await call('amaka', 'notifs')).rows.some(r => /Referral bonus/.test(r.title)));
  assert.equal((await reg('self', { ref: 'ZZZZZZZZ' })).ok, true); assert.equal((await db.q('SELECT referred_by FROM users WHERE email=?', 'self@test.com'))[0].referred_by, null); // unknown code is ignored
});
test('referral anti-farming: a first order below the minimum pays no bonus, and the invitee can still be paid later', async () => {
  const mine = await call('amaka', 'referral');
  assert.equal((await call('boss', 'admin/announce/set', { referral_bonus: 150, low_bal: 500, referral_min: 100000 })).ok, true);
  assert.equal((await reg('farm1', { ref: mine.code })).ok, true);
  await db.x("UPDATE users SET bal=9000 WHERE email='farm1@test.com'");
  const before = (await db.q('SELECT bal FROM users WHERE email=?', 'amaka@test.com'))[0].bal;
  assert.equal((await order('farm1')).ok, true);
  assert.equal((await db.q('SELECT bal FROM users WHERE email=?', 'amaka@test.com'))[0].bal, before, 'small order pays nothing');
  assert.equal((await db.q('SELECT ref_paid FROM users WHERE email=?', 'farm1@test.com'))[0].ref_paid, 0, 'not marked paid, so a real order later still counts');
  assert.equal((await call('boss', 'admin/announce/set', { referral_bonus: 150, low_bal: 500, referral_min: 0 })).ok, true);
  assert.equal((await order('farm1')).ok, true);
  assert.equal((await db.q('SELECT bal FROM users WHERE email=?', 'amaka@test.com'))[0].bal, before + 150);
  await call('boss', 'admin/announce/set', { referral_bonus: 0, low_bal: 500, referral_min: 300 });
});
test('support tickets: customer writes, admin replies, customer is notified and emailed, replies reopen, privacy between customers', async () => {
  assert.equal((await call('amaka', 'tickets/new', { subject: 'x', body: 'short' })).ok, false);
  const n = await call('amaka', 'tickets/new', { subject: 'Data not delivered', category: 'A failed or wrong order', body: 'I paid for 1GB on 08011112222 but it did not arrive.' }); assert.equal(n.ok, true);
  assert.ok(BREVO.some(m => /Support ticket #/.test(m.subject) && m.to[0].email === 'boss@test.com'));
  assert.equal((await call('bimbo', 'tickets/get', { id: n.id })).ok, false);
  assert.equal((await call('amaka', 'tickets/list')).rows.length, 1);
  const list = await call('boss', 'admin/tickets/list', { status: 'open' }); assert.equal(list.rows.length, 1); assert.equal(list.open, 1);
  assert.equal((await call('amaka', 'admin/tickets/list')).ok, false); assert.equal((await call('bimbo', 'admin/tickets/reply', { id: n.id, body: 'hi there' })).ok, false);
  assert.equal((await call('boss', 'admin/tickets/reply', { id: n.id, body: 'Sorry about that. It is being refunded now.' })).ok, true);
  const t = await call('amaka', 'tickets/get', { id: n.id }); assert.equal(t.ticket.status, 'answered'); assert.equal(t.msgs.length, 2); assert.equal(t.msgs[1].staff, 1);
  assert.ok((await call('amaka', 'notifs')).rows.some(r => /Support replied/.test(r.title))); assert.ok(BREVO.some(m => /Reply to your support ticket/.test(m.subject) && m.to[0].email === 'amaka@test.com'));
  assert.equal((await call('amaka', 'tickets/reply', { id: n.id, body: 'Thank you, received.' })).ok, true); assert.equal((await call('amaka', 'tickets/get', { id: n.id })).ticket.status, 'open');
  assert.equal((await call('amaka', 'tickets/close', { id: n.id })).ok, true); assert.equal((await call('amaka', 'tickets/get', { id: n.id })).ticket.status, 'closed');
});
test('two-step login works for a normal customer too', async () => {
  const s = await call('bimbo', '2fa/setup'); assert.ok(/^[A-Z2-7]{32}$/.test(s.secret));
  const step = () => Math.floor(Date.now() / 30000);
  assert.equal((await call('bimbo', '2fa/enable', { code: code(s.secret, step()) })).ok, true);
  await call('bimbo', 'logout');
  const noCode = await call('bimbo', 'login', { email: 'bimbo@test.com', pass: 'secret123' }); assert.equal(noCode.needCode, true);
  assert.equal((await call('bimbo', 'login', { email: 'bimbo@test.com', pass: 'secret123', code: code(s.secret, step() + 1) })).ok, true);
});
test('announcement and maintenance mode: shown to everyone, paid actions blocked for customers only, funding stays open', async () => {
  assert.equal((await call('amaka', 'admin/announce/set', { announce_on: true, announce_text: 'x' })).ok, false);
  assert.equal((await call('boss', 'admin/announce/set', { announce_on: true, announce_text: '' })).ok, false);
  assert.equal((await call('boss', 'admin/announce/set', { announce_on: true, announce_text: 'MTN data is slow today.', announce_kind: 'warn', maint_on: true, maint_msg: 'Back at 5pm.', referral_bonus: 150, low_bal: 500 })).ok, true);
  const pub = await call('anon', 'public'); assert.equal(pub.announce.text, 'MTN data is slow today.'); assert.equal(pub.announce.kind, 'warn'); assert.equal(pub.maintenance.msg, 'Back at 5pm.');
  assert.equal((await call('amaka', 'me')).maintenance.msg, 'Back at 5pm.');
  const blocked = await order('amaka'); assert.equal(blocked.ok, false); assert.equal(blocked.maintenance, true); assert.equal(blocked.msg, 'Back at 5pm.');
  const vb = await call('amaka', 'vtu/buy', { kind: 'data' }); assert.equal(vb.maintenance, true);
  assert.equal((await call('amaka', 'history')).ok, true); assert.equal((await call('amaka', 'notifs')).ok, true);
  await call('boss', 'login', { email: 'boss@test.com', pass: 'secret123' }); await db.x("UPDATE users SET bal=5000 WHERE email='boss@test.com'");
  const adminOrder = await order('boss'); assert.notEqual(adminOrder.maintenance, true, 'the admin can still test the site');
  assert.equal((await call('boss', 'admin/announce/set', { announce_on: false, announce_text: '', maint_on: false, referral_bonus: 150, low_bal: 500 })).ok, true);
  await db.x("UPDATE users SET bal=5000 WHERE email='amaka@test.com'"); assert.equal((await order('amaka')).ok, true); assert.equal((await call('anon', 'public')).maintenance, null);
});
test('system page, test email and backup are admin-only; the backup never holds passwords', async () => {
  for (const p of ['admin/system', 'admin/mailtest', 'admin/backup']) assert.equal((await call('amaka', p)).ok, false, p + ' must be refused');
  const sys = await call('boss', 'admin/system'); assert.equal(sys.ok, true); assert.equal(sys.mail.ready, true); assert.equal(sys.mail.provider, 'brevo'); assert.equal(sys.proReady, true); assert.ok(sys.counts.users >= 5);
  const mt = await call('boss', 'admin/mailtest'); assert.equal(mt.ok, true); assert.ok(BREVO.some(m => /test email/.test(m.subject)));
  const bk = await call('boss', 'admin/backup'); assert.equal(bk.ok, true); const raw = JSON.stringify(bk.data);
  assert.ok(bk.data.users.length >= 5); assert.ok(bk.data.wallet_history.length > 3); assert.ok(!/"pass"/.test(raw)); assert.ok(!raw.includes('$2a$') && !raw.includes('$2b$'));
  assert.ok((await db.q("SELECT 1 FROM admin_log WHERE action='backup_downloaded'")).length === 1);
});
test('export my data, then delete my account (blocked while money remains, wrong password refused)', async () => {
  const ex = await call('chidi', 'account/export'); assert.equal(ex.ok, true); assert.equal(ex.data.profile.email, 'chidi@test.com'); assert.ok(ex.data.wallet_history.length >= 1); assert.ok(!JSON.stringify(ex.data).includes('$2'));
  assert.equal((await call('chidi', 'account/delete', { pass: 'wrong', confirm: 'DELETE' })).ok, false);
  const withMoney = await call('chidi', 'account/delete', { pass: 'secret123', confirm: 'DELETE' }); assert.equal(withMoney.ok, false); assert.match(withMoney.msg, /wallet still holds/);
  await db.x("UPDATE users SET bal=0 WHERE email='chidi@test.com'");
  assert.equal((await call('chidi', 'account/delete', { pass: 'secret123', confirm: 'nope' })).ok, false);
  const id = await uid('chidi'); const del = await call('chidi', 'account/delete', { pass: 'secret123', confirm: 'DELETE' }); assert.equal(del.ok, true);
  const u = (await db.q('SELECT name,email,phone,active,deleted_at FROM users WHERE id=?', id))[0]; assert.equal(u.name, 'Deleted user'); assert.match(u.email, /@deleted\.invalid$/); assert.equal(u.phone, null); assert.equal(u.active, 0); assert.ok(u.deleted_at);
  assert.ok((await db.q('SELECT 1 FROM tx WHERE uid=?', id)).length >= 1, 'money records are kept');
  assert.equal((await call('chidi', 'login', { email: 'chidi@test.com', pass: 'secret123' })).ok, false);
  assert.equal((await reg('chidi2', { email: 'chidi@test.com' })).ok, true, 'the email can be used again by a new account');
  assert.equal((await call('boss', 'account/delete', { pass: 'secret123', confirm: 'DELETE' })).ok, false, 'the admin account is protected');
});
test('an unknown page shows the branded 404 page', async () => {
  const r = await fetch(URL + '/no-such-page'); assert.equal(r.status, 404); assert.match(await r.text(), /Page not found/);
  assert.equal((await fetch(URL + '/api/nothing-here', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).status, 404);
});
