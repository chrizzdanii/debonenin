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
  for (let i = 0; i < 30; i++) { try { if ((await fetch(URL + '/health')).ok) break; } catch {} await new Promise(r => setTimeout(r, 200)); }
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
  const routes = ['admin/stats', 'admin/payments', 'admin/pay/recheck', 'admin/requests', 'admin/req/check', 'admin/req/refund', 'admin/transfers', 'admin/transfer/approve', 'admin/transfer/reject', 'admin/bank', 'admin/bank/save', 'admin/paystack', 'admin/results', 'admin/result', 'admin/result/delete', 'admin/agents', 'admin/agent/decide', 'admin/user/staff', 'admin/user/agent', 'admin/regmode', 'admin/agentlinks', 'admin/agentlink/create', 'admin/agentlink/revoke', 'admin/invites', 'admin/invite/create', 'admin/invite/delete', 'admin/users', 'admin/wallet/fund', 'admin/wallet/deduct', 'admin/user/status', 'admin/user/reset', 'admin/price', 'admin/settings', 'admin/vtu/get', 'admin/vtu/save', 'admin/vtu/refresh', 'admin/vtu/balance', 'admin/vtu/query', 'admin/req/complete', 'guide/admin'];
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
