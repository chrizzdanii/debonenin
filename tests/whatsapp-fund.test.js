// Receipt on WhatsApp + admin funds a wallet directly. Run with: npm test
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

test('sending the receipt on WhatsApp is refused until a WhatsApp number is set', async () => {
  const t = (await call('ann', 'transfer/create', { amount: 2000 })).transfer;
  const r = await call('ann', 'transfer/whatsapp', { ref: t.ref }); assert.equal(r.ok, false); assert.match(r.msg, /not set up/i);
  assert.equal((await call('admin', 'admin/settings', { whatsapp: '2348012345678' })).ok, true);
  await call('ann', 'transfer/cancel', { ref: t.ref });
});

test('WhatsApp receipt: order waits for the admin, belongs to its owner, and is credited exactly once', async () => {
  const t = (await call('ann', 'transfer/create', { amount: 3000 })).transfer;
  assert.equal((await call('bob', 'transfer/whatsapp', { ref: t.ref })).ok, false); // somebody else cannot touch it
  const r = await call('ann', 'transfer/whatsapp', { ref: t.ref }); assert.equal(r.ok, true); assert.equal(r.transfer.status, 'whatsapp_sent');
  assert.equal((await call('ann', 'transfer/whatsapp', { ref: t.ref })).transfer.status, 'whatsapp_sent'); // pressing twice is harmless
  assert.equal(await balOf('ann@test.com'), 0); // nothing is credited before the admin confirms
  assert.ok((await call('admin', 'admin/stats')).transfersPending >= 1);
  const list = (await call('admin', 'admin/transfers')).rows.find(x => x.ref === t.ref); assert.equal(list.status, 'whatsapp_sent'); assert.equal(list.has_proof, false); assert.ok(list.phone);
  assert.equal((await call('ann', 'admin/transfer/approve', { ref: t.ref })).status, 403); // the customer cannot approve
  const a = await call('admin', 'admin/transfer/approve', { ref: t.ref, amount: 3000 }); assert.equal(a.ok, true);
  assert.equal(await balOf('ann@test.com'), 3000);
  assert.equal((await call('admin', 'admin/transfer/approve', { ref: t.ref, amount: 3000 })).ok, false); // never twice
  assert.equal(await balOf('ann@test.com'), 3000);
});

test('a WhatsApp order can be rejected, cancelled, or switched to an uploaded receipt', async () => {
  const a = (await call('bob', 'transfer/create', { amount: 1500 })).transfer; await call('bob', 'transfer/whatsapp', { ref: a.ref });
  assert.equal((await call('admin', 'admin/transfer/reject', { ref: a.ref, reason: 'Nothing arrived on WhatsApp' })).ok, true);
  assert.equal((await call('bob', 'transfer/get', { ref: a.ref })).transfer.status, 'rejected');
  const b = (await call('bob', 'transfer/create', { amount: 1600 })).transfer; await call('bob', 'transfer/whatsapp', { ref: b.ref });
  assert.equal((await call('bob', 'transfer/cancel', { ref: b.ref })).ok, true);
  const c = (await call('bob', 'transfer/create', { amount: 1700 })).transfer; await call('bob', 'transfer/whatsapp', { ref: c.ref });
  const png = 'data:image/png;base64,' + Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('z'.repeat(400))]).toString('base64');
  assert.equal((await call('bob', 'transfer/proof', { ref: c.ref, dataUrl: png, name: 'r.png' })).transfer.status, 'proof_uploaded');
  assert.equal(await balOf('bob@test.com'), 0);
});

test('a customer cannot pile up more than 5 WhatsApp orders', async () => {
  await db.x("UPDATE transfers SET status='cancelled' WHERE status IN ('awaiting_transfer','awaiting_proof','proof_uploaded','rejected')");
  for (let i = 0; i < 5; i++) { const t = (await call('ann', 'transfer/create', { amount: 1000 + i })).transfer; assert.equal((await call('ann', 'transfer/whatsapp', { ref: t.ref })).ok, true); }
  const t6 = (await call('ann', 'transfer/create', { amount: 1999 })).transfer; const r = await call('ann', 'transfer/whatsapp', { ref: t6.ref });
  assert.equal(r.ok, false); assert.match(r.msg, /5 receipts/);
  await db.x("UPDATE transfers SET status='cancelled' WHERE status IN ('whatsapp_sent','awaiting_transfer')");
});

test('admin wallet funding: only the admin, valid amount, note required, and the ledger stays balanced', async () => {
  const id = await uid('bob@test.com'), before = await balOf('bob@test.com');
  assert.equal((await call('ann', 'admin/wallet/fund', { id, amount: 500, note: 'sneaky', opId: op() })).status, 403);
  for (const amount of [0, -5, 1.5, 'abc', 1000001]) assert.equal((await call('admin', 'admin/wallet/fund', { id, amount, note: 'WhatsApp receipt', opId: op() })).ok, false);
  assert.equal((await call('admin', 'admin/wallet/fund', { id, amount: 500, note: '', opId: op() })).ok, false);
  assert.equal((await call('admin', 'admin/wallet/fund', { id, amount: 500, note: 'WhatsApp receipt', opId: 'x' })).ok, false);
  assert.equal((await call('admin', 'admin/wallet/fund', { id: 999999, amount: 500, note: 'WhatsApp receipt', opId: op() })).ok, false);
  assert.equal(await balOf('bob@test.com'), before);
  const sum = async () => Number((await db.q('SELECT COALESCE(SUM(amt),0) s FROM tx'))[0].s), held = async () => Number((await db.q('SELECT COALESCE(SUM(bal),0) s FROM users'))[0].s);
  const s0 = await sum(), h0 = await held();
  const r = await call('admin', 'admin/wallet/fund', { id, amount: 2500, note: 'Receipt confirmed on WhatsApp', opId: op() });
  assert.equal(r.ok, true); assert.equal(r.bal, before + 2500); assert.equal(await balOf('bob@test.com'), before + 2500);
  assert.equal((await sum()) - s0, 2500); assert.equal((await held()) - h0, 2500); // wallet money and the transaction ledger moved together
  assert.equal((await db.q("SELECT COUNT(*) n FROM admin_log WHERE action='fund_wallet'"))[0].n, '1');
  const tx = (await call('bob', 'me')); assert.ok(tx.funded >= 2500);
});

test('the same funding cannot be credited twice (double tap, retry, parallel requests)', async () => {
  const id = await uid('ann@test.com'), before = await balOf('ann@test.com'), o = op();
  const rs = await Promise.all([1, 2, 3, 4].map(() => call('admin', 'admin/wallet/fund', { id, amount: 1000, note: 'WhatsApp receipt', opId: o })));
  assert.equal(rs.filter(x => x.ok).length, 1);
  assert.equal((await call('admin', 'admin/wallet/fund', { id, amount: 1000, note: 'WhatsApp receipt', opId: o })).ok, false);
  assert.equal(await balOf('ann@test.com'), before + 1000);
  assert.equal((await call('admin', 'admin/wallet/fund', { id, amount: 1000, note: 'Second real payment', opId: op() })).ok, true); // a new operation is allowed
  assert.equal(await balOf('ann@test.com'), before + 2000);
});

test('no funding to a suspended account or to the admin\'s own wallet; users can be found by phone', async () => {
  const bob = await uid('bob@test.com'), adminId = await uid('boss@test.com');
  assert.equal((await call('admin', 'admin/wallet/fund', { id: adminId, amount: 100, note: 'self funding', opId: op() })).ok, false);
  await call('admin', 'admin/user/status', { id: bob, active: false });
  const r = await call('admin', 'admin/wallet/fund', { id: bob, amount: 100, note: 'WhatsApp receipt', opId: op() }); assert.equal(r.ok, false); assert.match(r.msg, /suspended/i);
  await call('admin', 'admin/user/status', { id: bob, active: true });
  const ph = (await db.q('SELECT phone FROM users WHERE email=?', 'bob@test.com'))[0].phone;
  const f = await call('admin', 'admin/users', { q: ph }); assert.ok(f.rows.some(x => x.email === 'bob@test.com'));
});
