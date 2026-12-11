// Admin deducts money from any wallet, including their own. Run with: npm test
const test = require('node:test'), assert = require('node:assert'), H = require('./helpers');
if (H.skip) { test('database tests (skipped)', { skip: H.skip }, () => {}); return; }
let db;
const { spawn } = require('child_process'), path = require('path');
const PORT = 4100 + Math.floor(Math.random() * 200), URL = 'http://localhost:' + PORT;
const jar = {}; let proc;
const call = async (who, p, body) => {
  const r = await fetch(URL + '/api/' + p, { method: 'POST', headers: { 'Content-Type': 'application/json', cookie: jar[who] || '' }, body: JSON.stringify(body || {}) });
  const c = r.headers.get('set-cookie'); if (c) jar[who] = c.split(';')[0];
  return { status: r.status, ...(await r.json().catch(() => ({}))) };
};
const BANK = { accounts: [{ bank: 'OPay', name: 'Test Business', number: '8012345678' }, { bank: '', name: '', number: '' }] };
const op = () => 'op' + Math.random().toString(16).slice(2) + Date.now().toString(16);
const uid = async email => (await db.q('SELECT id FROM users WHERE email=?', email))[0].id;
const balOf = async email => (await db.q('SELECT bal FROM users WHERE email=?', email))[0].bal;

test.before(async () => {
  db = await H.newDb();
  proc = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT, DATABASE_URL: db.url, ADMIN_EMAIL: 'boss@test.com', VP_API_KEY: 'test', VP_BASE: 'http://127.0.0.1:9/', PAYSTACK_SECRET: 'sk_test_x', BASE_URL: URL } });
  for (let i = 0; i < 120; i++) { try { if ((await fetch(URL + '/health')).ok) break; } catch {} await new Promise(r => setTimeout(r, 200)); }
  await call('admin', 'register', { name: 'Boss', email: 'boss@test.com', pass: 'secret123', agree: true, phone: H.phone() });
  await call('ann', 'register', { name: 'Ann', email: 'ann@test.com', pass: 'secret123', agree: true, phone: H.phone() });
  await call('bob', 'register', { name: 'Bob', email: 'bob@test.com', pass: 'secret123', agree: true, phone: H.phone() });
  await call('admin', 'admin/bank/save', BANK);
});
test.after(async () => { proc.kill(); await db.drop(); });

test('admin can deduct from a customer, never below zero, never twice, never for a non-admin', async () => {
  const id = await uid('ann@test.com');
  assert.equal((await call('admin', 'admin/wallet/fund', { id, amount: 5000, note: 'WhatsApp receipt', opId: op() })).ok, true);
  assert.equal((await call('ann', 'admin/wallet/deduct', { id, amount: 100, note: 'sneaky', opId: op() })).status, 403);
  for (const amount of [0, -5, 1.5, 'abc', 1000001]) assert.equal((await call('admin', 'admin/wallet/deduct', { id, amount, note: 'Funded by mistake', opId: op() })).ok, false);
  assert.equal((await call('admin', 'admin/wallet/deduct', { id, amount: 100, note: '', opId: op() })).ok, false); // a reason is required
  const o = op();
  const r = await call('admin', 'admin/wallet/deduct', { id, amount: 2000, note: 'Funded by mistake', opId: o });
  assert.equal(r.ok, true); assert.equal(r.bal, 3000); assert.equal(await balOf('ann@test.com'), 3000);
  assert.equal((await call('admin', 'admin/wallet/deduct', { id, amount: 2000, note: 'Funded by mistake', opId: o })).ok, false); // same screen retried
  assert.equal(await balOf('ann@test.com'), 3000);
  const over = await call('admin', 'admin/wallet/deduct', { id, amount: 999999, note: 'Too much', opId: op() });
  assert.equal(over.ok, false); assert.equal(await balOf('ann@test.com'), 3000); // balance never goes negative
});

test('admin can deduct from their own wallet, and the ledger stays balanced', async () => {
  const me = await uid('boss@test.com');
  await db.x('UPDATE users SET bal=bal+? WHERE id=?', 4000, me); await db.x('INSERT INTO tx(uid,svc,amt,status) VALUES(?,?,?,?)', me, 'test credit', 4000, 'credited');
  const before = await balOf('boss@test.com');
  const r = await call('admin', 'admin/wallet/deduct', { id: me, amount: 1500, note: 'Sent to myself by mistake', opId: op() });
  assert.equal(r.ok, true); assert.equal(await balOf('boss@test.com'), before - 1500);
  const s = await call('admin', 'admin/stats', {});
  const sumBal = (await db.q('SELECT COALESCE(SUM(bal),0) n FROM users'))[0].n, sumTx = (await db.q('SELECT COALESCE(SUM(amt),0) n FROM tx'))[0].n;
  assert.equal(Number(sumBal) - Number(sumTx), 0); assert.equal(Number(s.ledger), Number(sumBal)); // every naira removed has a matching record, so the books still balance
  const log = await db.q("SELECT 1 x FROM admin_log WHERE action='deduct_wallet'"); assert.ok(log.length >= 2);
});
