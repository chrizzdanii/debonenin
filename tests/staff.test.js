// Super admin vs staff (workers). Run with: npm test
const test = require('node:test'), assert = require('node:assert'), H = require('./helpers');
if (H.skip) { test('database tests (skipped)', { skip: H.skip }, () => {}); return; }
let db;
const { spawn } = require('child_process'), path = require('path');
const PORT = 4700 + Math.floor(Math.random() * 200), URL = 'http://localhost:' + PORT;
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
  await reg('admin', 'boss@test.com'); await reg('worker', 'worker@test.com'); await reg('cust', 'cust@test.com'); await reg('agent', 'agent@test.com');
  await db.x("UPDATE users SET agent_status='approved' WHERE email='agent@test.com'");
});
test.beforeEach(async () => { await db.x('DELETE FROM rate'); });
test.after(async () => { proc.kill(); await db.drop(); });

test('only the super admin can create or remove staff, and never for the super admin account', async () => {
  const w = await uid('worker@test.com');
  assert.equal((await call('cust', 'admin/user/staff', { id: w, staff: true })).status, 403);
  assert.equal((await call('admin', 'admin/user/staff', { id: await uid('boss@test.com'), staff: true })).ok, false);
  assert.equal((await call('admin', 'admin/user/staff', { id: w, staff: false })).ok, false); // not staff yet
  assert.equal((await call('admin', 'admin/user/staff', { id: w, staff: true })).ok, true);
  assert.equal(await status('worker@test.com'), 'staff');
  const m = (await call('worker', 'me')).user; assert.equal(m.staff, true); assert.equal(m.admin, false); assert.equal(m.agent, true);
});

test('staff cannot open ANY admin feature', async () => {
  const routes = ['admin/stats', 'admin/payments', 'admin/pay/recheck', 'admin/requests', 'admin/req/check', 'admin/req/refund', 'admin/transfers', 'admin/p2p', 'admin/p2p/save', 'admin/transfer/approve', 'admin/transfer/reject', 'admin/bank', 'admin/bank/save', 'admin/paystack', 'admin/results', 'admin/result', 'admin/result/delete', 'admin/agents', 'admin/agent/decide', 'admin/user/staff', 'admin/user/agent', 'admin/regmode', 'admin/agentlinks', 'admin/agentlink/create', 'admin/agentlink/revoke', 'admin/invites', 'admin/invite/create', 'admin/invite/delete', 'admin/users', 'admin/wallet/fund', 'admin/wallet/deduct', 'admin/user/status', 'admin/user/reset', 'admin/price', 'admin/settings', 'admin/vtu/get', 'admin/vtu/save', 'admin/vtu/refresh', 'admin/vtu/balance', 'admin/vtu/query', 'admin/req/complete', 'guide/admin'];
  for (const r of routes) { const x = await call('worker', r, { id: 1, amount: 100, note: 'abc', opId: 'abcdefgh1234', ref: 'DT-X', token: 'x', status: 'approved', staff: false }); assert.equal(x.status, 403, r + ' should be blocked for staff'); }
  const bal0 = (await db.q("SELECT bal FROM users WHERE email='worker@test.com'"))[0].bal;
  assert.equal((await call('worker', 'admin/wallet/fund', { id: await uid('worker@test.com'), amount: 5000, note: 'give myself money', opId: 'abcdefgh1234' })).status, 403);
  assert.equal((await db.q("SELECT bal FROM users WHERE email='worker@test.com'"))[0].bal, bal0); // no money was added
});

test('staff pay the exact provider price; agents and customers pay their own', async () => {
  const price = async who => Object.fromEntries((await call(who, 'me')).services.map(s => [s.key, s.price]));
  const [adm, stf, agt, cus] = [await price('admin'), await price('worker'), await price('agent'), await price('cust')];
  const keys = Object.keys(adm).filter(k => adm[k] > 0 && agt[k] > adm[k]); assert.ok(keys.length > 5, 'there are services with a margin');
  for (const k of keys) { assert.equal(stf[k], adm[k], k + ': staff = provider price'); assert.ok(stf[k] < agt[k], k + ': staff cheaper than agent'); assert.ok(agt[k] <= cus[k], k + ': agent not above customer'); }
});

test('staff cannot apply to be an agent, be changed by the agent buttons, or lose staff by an old application', async () => {
  assert.equal((await call('worker', 'agent/apply', { business: 'x' })).ok, false);
  const r = await call('admin', 'admin/user/agent', { id: await uid('worker@test.com'), status: 'approved' }); assert.equal(r.ok, false); assert.match(r.msg, /staff/i);
  assert.equal(await status('worker@test.com'), 'staff');
  assert.equal((await call('worker', 'agent/status')).status, 'approved'); // no "become an agent" banner for staff
});

test('the super admin can fund a staff wallet, and removing staff returns the account to a normal customer', async () => {
  const w = await uid('worker@test.com');
  assert.equal((await call('admin', 'admin/wallet/fund', { id: w, amount: 10000, note: 'Float for the shop', opId: 'staff-fund-0001' })).ok, true);
  assert.equal((await call('worker', 'me')).user.bal, 10000);
  assert.equal((await call('admin', 'admin/user/staff', { id: w, staff: false })).ok, true);
  const m = (await call('worker', 'me')).user; assert.equal(m.staff, false); assert.equal(m.agent, false);
  assert.equal(await status('worker@test.com'), 'none');
});

test('a suspended account cannot be made staff', async () => {
  const c = await uid('cust@test.com'); await call('admin', 'admin/user/status', { id: c, active: false });
  assert.equal((await call('admin', 'admin/user/staff', { id: c, staff: true })).ok, false);
  await call('admin', 'admin/user/status', { id: c, active: true });
});

const relog = async () => { // earlier tests changed these accounts (suspended, staff removed), which signs them out: start clean
  await call('admin', 'admin/user/staff', { id: await uid('worker@test.com'), staff: true });
  for (const [w, e] of [['worker', 'worker@test.com'], ['cust', 'cust@test.com']]) assert.equal((await call(w, 'login', { email: e, pass: 'secret123' })).ok, true);
};
test('the admin can raise or lower the staff price per service; empty or 0 goes back to the provider price; nobody else is affected', async () => {
  await relog();
  const me = async who => (await call(who, 'me')).services.find(s => s.key === KEY);
  const KEY = (await call('admin', 'me')).services.find(s => s.cost > 0 && s.sell > s.cost).key;
  const before = { adm: await me('admin'), stf: await me('worker'), agt: await me('agent'), cus: await me('cust') };
  assert.equal(before.stf.price, before.adm.cost); assert.equal(before.adm.sellStaff, 0);
  const save = (priceStaff) => call('admin', 'admin/price', { key: KEY, price: before.adm.sell, priceInd: before.adm.sellInd, cost: before.adm.cost, active: true, priceStaff });
  // only the admin can change it
  assert.equal((await call('worker', 'admin/price', { key: KEY, price: 1, cost: 1, active: true, priceStaff: 1 })).status, 403);
  assert.equal((await save(before.adm.cost + 200)).ok, true);                         // increase
  assert.equal((await me('worker')).price, before.adm.cost + 200); assert.equal((await me('admin')).sellStaff, before.adm.cost + 200); assert.equal((await me('admin')).staffPrice, before.adm.cost + 200);
  assert.equal((await save(Math.max(1, before.adm.cost - 50))).ok, true);             // reduce (below provider price: the owner's choice)
  assert.equal((await me('worker')).price, Math.max(1, before.adm.cost - 50));
  for (const bad of [-5, 'abc', 1e9, 5.5 * 1e9]) assert.equal((await save(bad)).ok, false, 'bad staff price ' + bad);
  assert.equal((await me('worker')).price, Math.max(1, before.adm.cost - 50));        // a refused save changes nothing
  assert.equal((await me('agent')).price, before.agt.price); assert.equal((await me('cust')).price, before.cus.price); assert.equal((await me('admin')).price, before.adm.price); // others untouched
  // a second service keeps its own staff price (the two saves never overwrite each other)
  const k2 = (await call('admin', 'me')).services.find(s => s.cost > 0 && s.key !== KEY);
  assert.equal((await call('admin', 'admin/price', { key: k2.key, price: k2.sell, priceInd: k2.sellInd, cost: k2.cost, active: true, priceStaff: k2.cost + 77 })).ok, true);
  assert.equal((await me('worker')).price, Math.max(1, before.adm.cost - 50)); assert.equal((await call('worker', 'me')).services.find(s => s.key === k2.key).price, k2.cost + 77);
  assert.equal((await call('admin', 'admin/price', { key: k2.key, price: k2.sell, priceInd: k2.sellInd, cost: k2.cost, active: true, priceStaff: '' })).ok, true); // empty = provider price again
  assert.equal((await call('worker', 'me')).services.find(s => s.key === k2.key).price, k2.cost);
  assert.equal((await save(0)).ok, true); assert.equal((await me('worker')).price, before.adm.cost);
  // saving the other prices without a staff field leaves the staff price alone
  assert.equal((await save(before.adm.cost + 30)).ok, true);
  assert.equal((await call('admin', 'admin/price', { key: KEY, price: before.adm.sell, priceInd: before.adm.sellInd, cost: before.adm.cost, active: true })).ok, true);
  assert.equal((await me('worker')).price, before.adm.cost + 30);
  assert.equal((await save(0)).ok, true);
});
