// Bank transfer on/off switch, neutral wording when it is off, and the owner's email for every successful payment. Run with: npm test
const test = require('node:test'), assert = require('node:assert'), H = require('./helpers');
if (H.skip) { test('database tests (skipped)', { skip: H.skip }, () => {}); return; }
const { spawn } = require('child_process'), http = require('http'), path = require('path');
const PORT = 6100 + Math.floor(Math.random() * 90), FAKE = PORT + 100, MPORT = PORT + 200, URL = 'http://localhost:' + PORT;
let db, proc, fake, mailSrv; const jar = {}, mails = [], paid = {};
const call = async (who, p, body) => { const r = await fetch(URL + '/api/' + p, { method: 'POST', headers: { 'Content-Type': 'application/json', cookie: jar[who] || '' }, body: JSON.stringify(body || {}) }); const c = r.headers.get('set-cookie'); if (c) jar[who] = c.split(';')[0]; return { status: r.status, ...(await r.json().catch(() => ({}))) }; };
const wait = async (fn, ms = 6000) => { const t = Date.now(); while (Date.now() - t < ms) { const v = fn(); if (v) return v; await new Promise(r => setTimeout(r, 100)); } return null; };
test.before(async () => {
  db = await H.newDb({ autoApprove: false });
  fake = http.createServer((req, res) => { let b = ''; req.on('data', d => b += d); req.on('end', () => { res.setHeader('Content-Type', 'application/json');
    if (req.url === '/transaction/initialize') { const j = JSON.parse(b); paid[j.reference] = { amount: j.amount, status: 'abandoned' }; return res.end(JSON.stringify({ status: true, data: { authorization_url: 'https://pay.test/' + j.reference } })); }
    const m = req.url.match(/verify\/(.+)$/), t = m && paid[m[1]]; res.end(JSON.stringify(t ? { status: true, data: { status: t.status, amount: t.amount, currency: 'NGN' } } : { status: false })); }); }).listen(FAKE);
  mailSrv = http.createServer((req, res) => { let b = ''; req.on('data', d => b += d); req.on('end', () => { try { const j = JSON.parse(b); mails.push({ to: j.to[0].email, subject: j.subject, html: j.htmlContent }); } catch {} res.setHeader('Content-Type', 'application/json'); res.end('{}'); }); });
  await new Promise(r => mailSrv.listen(MPORT, r));
  proc = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT, DATABASE_URL: db.url, ADMIN_EMAIL: 'boss@test.com', VP_API_KEY: 'test', VP_BASE: 'http://127.0.0.1:9/', PAYSTACK_SECRET: 'sk_test_x', PAYSTACK_ENABLED: '1', PS_BASE: 'http://127.0.0.1:' + FAKE, BASE_URL: URL, BREVO_API_KEY: 'k', MAIL_FROM: 'DEBONE <hello@test.com>', MAIL_API_BASE: 'http://127.0.0.1:' + MPORT } });
  for (let i = 0; i < 120; i++) { try { if ((await fetch(URL + '/health')).ok) break; } catch {} await new Promise(r => setTimeout(r, 200)); }
  for (const [w, n] of [['boss', 'Boss Admin'], ['ann', 'Ann Obi']]) assert.equal((await call(w, 'register', { name: n, email: w + '@test.com', pass: 'secret123', agree: true, phone: H.phone() })).ok, true);
  await db.x("INSERT INTO settings(k,v) VALUES('bank1_bank','OPay'),('bank1_name','Test Business'),('bank1_number','8012345678') ON CONFLICT (k) DO NOTHING");
});
test.after(async () => { if (proc) proc.kill(); if (fake) fake.close(); if (mailSrv) mailSrv.close(); if (db) await db.drop(); });

test('bank transfer is on by default and only the admin can switch it', async () => {
  assert.equal((await call('ann', 'me')).bankOn, true);
  assert.equal((await call('ann', 'admin/banktransfer', { on: false })).status, 403);
  assert.equal((await call('ann', 'transfer/create', { amount: 1000 })).ok, true);
});
test('turning bank transfer off: customers cannot start one, the app says bankOn false, and the wording never names Paystack', async () => {
  const off = await call('boss', 'admin/banktransfer', { on: false }); assert.equal(off.ok, true);
  assert.equal((await call('ann', 'me')).bankOn, false);
  const t = await call('ann', 'transfer/create', { amount: 1000 }); assert.equal(t.ok, false); assert.ok(!/paystack/i.test(t.msg));
  const p = await call('ann', 'pay/init', { amount: 2000 }); assert.equal(p.ok, true); assert.ok(p.url.startsWith('https://pay.test/'));
  assert.equal((await call('boss', 'admin/bank')).bankOn, false);
});
test('the admin cannot leave customers with no way to pay', async () => {
  const x = await call('boss', 'admin/paystack', { on: false }); assert.equal(x.ok, false); assert.ok(/bank transfer/i.test(x.msg));
  assert.equal((await call('boss', 'admin/banktransfer', { on: true })).ok, true);
  assert.equal((await call('boss', 'admin/paystack', { on: false })).ok, true);
  const b = await call('boss', 'admin/banktransfer', { on: false }); assert.equal(b.ok, false);
  const p = await call('ann', 'pay/init', { amount: 2000 }); assert.equal(p.ok, false);
  await call('boss', 'admin/paystack', { on: true }); await call('boss', 'admin/banktransfer', { on: false });
});
test('every successful payment emails the owner once, with who paid and how much', async () => {
  const r = await call('ann', 'pay/init', { amount: 5000 }), ref = r.url.split('/').pop(); paid[ref].status = 'success';
  assert.equal((await call('ann', 'pay/verify', { ref })).status, 'paid');
  assert.equal((await call('ann', 'pay/verify', { ref })).status, 'paid');
  const m = await wait(() => mails.find(x => x.to === 'boss@test.com' && /Payment received/.test(x.subject)));
  assert.ok(m, 'owner emailed'); assert.ok(/Ann Obi/.test(m.subject) && /5,000/.test(m.subject));
  await new Promise(r => setTimeout(r, 800));
  assert.equal(mails.filter(x => x.to === 'boss@test.com' && /Payment received/.test(x.subject)).length, 1, 'one email, not one per check');
});
