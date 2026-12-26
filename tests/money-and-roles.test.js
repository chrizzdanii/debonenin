/* Provider that does not answer, each role seeing only its own guide and price list, and the admin's customer details. */
const test = require('node:test'), assert = require('node:assert/strict'), H = require('./helpers'), path = require('path'), http = require('http'), { spawn } = require('child_process');
if (H.skip) { test('database tests (skipped)', { skip: H.skip }, () => {}); return; }
let db, proc, fake, mode = 'drop';
const PORT = 8900 + Math.floor(Math.random() * 90), FP = PORT + 100, URL = 'http://localhost:' + PORT, jar = {};
const call = async (who, p, body) => { const r = await fetch(URL + '/api/' + p, { method: 'POST', headers: { 'Content-Type': 'application/json', cookie: jar[who] || '' }, body: JSON.stringify(body || {}) }); const c = r.headers.get('set-cookie'); if (c) jar[who] = c.split(';')[0]; return { status: r.status, ...(await r.json().catch(() => ({}))) }; };
const bal = async e => Number((await db.q('SELECT bal FROM users WHERE email=?', e))[0].bal);
const uid = async e => (await db.q('SELECT id FROM users WHERE email=?', e))[0].id;
test.before(async () => {
  fake = http.createServer((req, res) => { if (mode === 'drop') return req.socket.destroy(); res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ status: 'error', response_code: '07', message: 'Rate limit exceeded' })); }).listen(FP);
  db = await H.newDb({ autoApprove: false });
  proc = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT, DATABASE_URL: db.url, ADMIN_EMAIL: 'boss@test.com', VP_API_KEY: 'test', VP_BASE: 'http://127.0.0.1:' + FP + '/' }, stdio: 'ignore' });
  for (let i = 0; i < 120; i++) { try { if ((await fetch(URL + '/health')).ok) break; } catch {} await new Promise(r => setTimeout(r, 200)); }
  for (const n of ['boss', 'ann', 'agg']) await call(n, 'register', { name: n + ' Tester', email: n + '@test.com', pass: 'secret123', agree: true, phone: H.phone() });
  await db.x("UPDATE users SET bal=50000 WHERE email<>'boss@test.com'"); await db.x("UPDATE users SET agent_status='approved' WHERE email='agg@test.com'");
});
test.after(async () => { proc.kill(); fake.close(); await db.drop(); });

test('no answer from the provider: agency money is held, not refunded, and cannot be sent twice by bulk', async () => {
  const before = await bal('ann@test.com');
  for (const [service, f] of [['validation', { nin: '12345678901', error_type: 'sim' }], ['ipe', { trackingID: 'ABC123456789' }]]) { const r = await call('ann', 'run', { service, f }); assert.equal(r.submitted, true, JSON.stringify(r)); }
  const rows = await db.q('SELECT svc,status FROM reqs ORDER BY id'); assert.deepEqual(rows.map(r => r.status), ['review', 'pending']);
  assert.ok(await bal('ann@test.com') < before, 'held');
  const csv = 'NIN,Error type\n12345678901,SIM Validation\n';
  const p = await call('ann', 'bulk/preview', { service: 'validation', dataUrl: 'data:text/csv;base64,' + Buffer.from(csv).toString('base64') }); assert.equal(p.counts.sent, 1); assert.equal(p.items.length, 0);
});

test('a status check that itself fails never refunds the order', async () => {
  mode = 'limit'; const before = await bal('ann@test.com'), row = (await db.q("SELECT id FROM reqs WHERE status='pending'"))[0];
  const r = await call('boss', 'admin/req/check', { id: row.id }); assert.equal(r.status, 'pending', JSON.stringify(r)); assert.equal(await bal('ann@test.com'), before);
});

test('each role gets only its own guide and its own prices', async () => {
  const c = await call('ann', 'guide/mine'), a = await call('agg', 'guide/mine'), b = await call('boss', 'guide/mine');
  assert.deepEqual(Object.keys(c.parts), []); assert.deepEqual(Object.keys(a.parts), ['agent']); assert.deepEqual(Object.keys(b.parts), ['agent', 'staff']);
  const price = (me, k) => me.services.find(s => s.key === k);
  const mc = price(await call('ann', 'me'), 'nin_premium'), ma = price(await call('agg', 'me'), 'nin_premium');
  assert.ok(mc.price > ma.price); assert.equal(mc.agentPrice, mc.price); assert.equal(ma.indPrice, ma.price, 'an agent is not sent the customer price');
  for (const [who, label] of [['ann', 'Customer'], ['agg', 'Agent']]) { const r = await fetch(URL + '/api/prices/mine?fmt=pdf&role=agent', { headers: { cookie: jar[who] } }); assert.equal(r.status, 200); assert.match(r.headers.get('content-disposition'), new RegExp(label)); }
  assert.equal((await call('boss', 'admin/price', { key: 'nin_premium', price: 320, cost: 100, active: true })).ok, true);
  assert.ok((await call('ann', 'prices/info')).updated, 'the change date is recorded');
});

test('customer details are admin only and hold no secrets', async () => {
  const id = await uid('ann@test.com');
  assert.equal((await call('agg', 'admin/user/details', { id })).status, 403);
  const r = await call('boss', 'admin/user/details', { id }); assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.user.email, 'ann@test.com'); assert.ok(r.tx.length && r.requests.length === 2);
  assert.ok(!/"pass"|totp_secret|\$2[aby]\$/.test(JSON.stringify(r)));
});

test('one email, one account: capitals, Gmail dots and +tags are all the same address', async () => {
  const reg = (who, email) => call(who, 'register', { name: 'Dup Tester', email, pass: 'secret123', agree: true, phone: H.phone() });
  assert.equal((await reg('d1', 'john.doe@gmail.com')).ok, true);
  for (const [i, e] of ['John.Doe@Gmail.com', 'johndoe@gmail.com', 'john.doe+2@gmail.com', 'johndoe@googlemail.com'].entries()) assert.equal((await reg('d' + (i + 2), e)).ok, false, e);
  assert.equal((await reg('d9', 'john.doe@example.com')).ok, true);
  assert.equal((await reg('d10', 'johndoe@example.com')).ok, true, 'dots matter outside Gmail');
});
