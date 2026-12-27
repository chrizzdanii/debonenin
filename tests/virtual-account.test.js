/* A customer's own account number: created only with consent, and a transfer to it credits the wallet exactly once. */
const test = require('node:test'), assert = require('node:assert/strict'), H = require('./helpers'), path = require('path'), http = require('http'), crypto = require('crypto'), { spawn } = require('child_process');
if (H.skip) { test('database tests (skipped)', { skip: H.skip }, () => {}); return; }
let db, proc, fake; const tx = {}, jar = {}, KEY = 'sk_test_dva';
const PORT = 8700 + Math.floor(Math.random() * 90), FP = PORT + 100, URL = 'http://localhost:' + PORT;
const call = async (who, p, body) => { const r = await fetch(URL + '/api/' + p, { method: 'POST', headers: { 'Content-Type': 'application/json', cookie: jar[who] || '' }, body: JSON.stringify(body || {}) }); const c = r.headers.get('set-cookie'); if (c) jar[who] = c.split(';')[0]; return r.json(); };
const hook = async (ref, sig) => { const body = JSON.stringify({ event: 'charge.success', data: { reference: ref, channel: 'dedicated_nuban' } }); return (await fetch(URL + '/api/paystack/webhook', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-paystack-signature': sig || crypto.createHmac('sha512', KEY).update(body).digest('hex') }, body })).status; };
const bal = async () => Number((await db.q("SELECT bal FROM users WHERE email='ada@test.com'"))[0].bal);
const paid = (code) => ({ status: 'success', channel: 'dedicated_nuban', currency: 'NGN', amount: 500000, fees: 5000, customer: { customer_code: code } });
test.before(async () => {
  fake = http.createServer((req, res) => {
    const send = data => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ status: true, data })); };
    if (req.url === '/customer') return send({ customer_code: 'CUS_ada' });
    if (req.url === '/dedicated_account') return send({ bank: { name: 'Test Bank' }, account_number: '9930000737', account_name: 'DEBONE/ADA OBI' });
    send(tx[req.url.split('/').pop()] || {});
  });
  await new Promise(r => fake.listen(FP, r));
  db = await H.newDb();
  proc = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT, DATABASE_URL: db.url, ADMIN_EMAIL: 'boss@test.com', PAYSTACK_SECRET: KEY, PS_BASE: 'http://127.0.0.1:' + FP }, stdio: 'ignore' });
  for (let i = 0; i < 120; i++) { try { if ((await fetch(URL + '/health')).ok) break; } catch {} await new Promise(r => setTimeout(r, 200)); }
  for (const [w, name] of [['boss', 'Boss Admin'], ['ada', 'Ada Obi']]) await call(w, 'register', { name, email: w + '@test.com', pass: 'secret123', agree: true, phone: H.phone() });
});
test.after(async () => { proc.kill(); fake.close(); await db.drop(); });

test('off until the admin turns it on, and only created with consent', async () => {
  assert.equal((await call('ada', 'va/create', { consent: true })).ok, false);
  assert.equal((await call('boss', 'admin/va', { on: true })).on, true);
  assert.equal((await call('ada', 'va/create', {})).ok, false);
  const r = await call('ada', 'va/create', { consent: true });
  assert.equal(r.account && r.account.number, '9930000737', JSON.stringify(r));
});

test('a confirmed transfer credits the wallet once; bad signature or unknown customer credits nothing', async () => {
  tx.T1 = paid('CUS_ada'); tx.T2 = paid('CUS_somebody_else'); tx.T3 = { ...paid('CUS_ada'), status: 'failed' };
  assert.equal(await hook('T1', 'wrong'), 401); assert.equal(await bal(), 0);
  await Promise.all([hook('T1'), hook('T1')]); await hook('T1'); assert.equal(await bal(), 5000);
  await hook('T2'); await hook('T3'); assert.equal(await bal(), 5000);
  await call('boss', 'admin/va', { fee: 'customer' }); tx.T4 = paid('CUS_ada'); await hook('T4'); assert.equal(await bal(), 9950, 'the charge is taken from the customer only when the admin chooses that');
});

test('profile details are saved, and changing the phone needs the password', async () => {
  assert.equal((await call('ada', 'profile', { phone: '08011112222' })).ok, false);
  const r = await call('ada', 'profile', { phone: '08011112222', current: 'secret123', gender: 'female', dob: '1990-05-01', state: '', city: 'Ikeja', address: '1 Test Road' });
  assert.equal(r.ok, true, r.msg);
  const g = await call('ada', 'profile/get');
  assert.deepEqual([g.phone, g.profile.city, g.profile.dob], ['08011112222', 'Ikeja', '1990-05-01']);
  assert.equal((await call('ada', 'profile', { dob: '2000-02-31' })).ok, false);
});
