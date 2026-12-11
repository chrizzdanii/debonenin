// Single-use agent registration links. Run with: npm test
const test = require('node:test'), assert = require('node:assert'), H = require('./helpers');
if (H.skip) { test('database tests (skipped)', { skip: H.skip }, () => {}); return; }
let db;
const { spawn } = require('child_process'), path = require('path');
const PORT = 4400 + Math.floor(Math.random() * 200), URL = 'http://localhost:' + PORT;
const jar = {}; let proc;
const call = async (who, p, body) => {
  const r = await fetch(URL + '/api/' + p, { method: 'POST', headers: { 'Content-Type': 'application/json', cookie: jar[who] || '' }, body: JSON.stringify(body || {}) });
  const c = r.headers.get('set-cookie'); if (c) jar[who] = c.split(';')[0];
  return { status: r.status, ...(await r.json().catch(() => ({}))) };
};
const reg = (who, email, extra) => call(who, 'register', { name: who, email, pass: 'secret123', agree: true, phone: H.phone(), ...extra });
const mk = async (note = 'Mr Ade', days = 7) => (await call('admin', 'admin/agentlink/create', { note, days })).token;
const agentOf = async email => (await db.q('SELECT agent_status FROM users WHERE email=?', email))[0].agent_status;

test.before(async () => {
  db = await H.newDb({ autoApprove: false }); // real behaviour: new users are NOT agents unless something makes them one
  proc = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT, DATABASE_URL: db.url, ADMIN_EMAIL: 'boss@test.com', VP_API_KEY: 'test', VP_BASE: 'http://127.0.0.1:9/', PAYSTACK_SECRET: 'sk_test_x', BASE_URL: URL } });
  for (let i = 0; i < 120; i++) { try { if ((await fetch(URL + '/health')).ok) break; } catch {} await new Promise(r => setTimeout(r, 200)); }
  await reg('admin', 'boss@test.com');
});
test.beforeEach(async () => { await db.x('DELETE FROM rate'); }); // the server limits sign-ups per address; each test starts fresh
test.after(async () => { proc.kill(); await db.drop(); });

test('only the admin can make, list or cancel links', async () => {
  await reg('cust', 'cust@test.com');
  for (const p of ['admin/agentlinks', 'admin/agentlink/create', 'admin/agentlink/revoke']) assert.equal((await call('cust', p, { note: 'x', token: 'y' })).status, 403);
  assert.equal((await call('admin', 'admin/agentlink/create', { note: '' })).ok, false); // a name is required
});

test('registering with a link makes the person an agent, and the link then stops working', async () => {
  const t = await mk('First agent'); assert.ok(t && t.length >= 30);
  assert.equal((await call('x', 'agentlink/check', { token: t })).valid, true);
  const r = await reg('a1', 'a1@test.com', { agentToken: t }); assert.equal(r.ok, true);
  assert.equal(await agentOf('a1@test.com'), 'approved');
  assert.equal((await call('a1', 'me')).user.agent, true);
  const c = await call('x', 'agentlink/check', { token: t }); assert.equal(c.valid, false); assert.match(c.msg, /already been used/);
  const again = await reg('a2', 'a2@test.com', { agentToken: t }); assert.equal(again.ok, false); assert.match(again.msg, /already been used/);
  assert.equal((await db.q('SELECT 1 FROM users WHERE email=?', 'a2@test.com')).length, 0); // no account was made at all
  const row = (await call('admin', 'admin/agentlinks')).rows.find(x => x.token === t); assert.equal(row.used_email, 'a1@test.com');
});

test('two people racing for one link: exactly one wins, the other gets no account', async () => {
  const t = await mk('Race');
  const rs = await Promise.all([1, 2, 3, 4, 5].map(i => reg('r' + i, 'race' + i + '@test.com', { agentToken: t })));
  assert.equal(rs.filter(x => x.ok).length, 1);
  assert.equal((await db.q("SELECT COUNT(*) n FROM users WHERE email LIKE 'race%'"))[0].n, '1');
  assert.equal((await db.q("SELECT COUNT(*) n FROM users WHERE email LIKE 'race%' AND agent_status='approved'"))[0].n, '1');
});

test('invalid, cancelled and expired links never register anyone (not even as a customer)', async () => {
  for (const tok of ['nonsense', 'A'.repeat(32)]) { const r = await reg('b', 'bad@test.com', { agentToken: tok }); assert.equal(r.ok, false); }
  const t = await mk('Cancelled'); assert.equal((await call('admin', 'admin/agentlink/revoke', { token: t })).ok, true);
  assert.equal((await reg('b', 'bad@test.com', { agentToken: t })).ok, false);
  assert.equal((await call('x', 'agentlink/check', { token: t })).valid, false);
  const e = await mk('Expired'); await db.x("UPDATE agent_links SET expires_at=now() - interval '1 minute' WHERE token=?", e);
  assert.equal((await reg('b', 'bad@test.com', { agentToken: e })).ok, false);
  assert.equal((await db.q("SELECT COUNT(*) n FROM users WHERE email='bad@test.com'"))[0].n, '0');
  const u = await mk('Used link'); await reg('u', 'u@test.com', { agentToken: u });
  assert.equal((await call('admin', 'admin/agentlink/revoke', { token: u })).ok, false); // a used link cannot be "cancelled"
});

test('a link works even when registration is closed, and a normal sign-up is still customer only', async () => {
  assert.equal((await call('admin', 'admin/regmode', { mode: 'closed' })).ok, true);
  const t = await mk('While closed');
  assert.equal((await reg('n', 'nolink@test.com')).ok, false);
  assert.equal((await reg('c', 'closed-agent@test.com', { agentToken: t })).ok, true);
  assert.equal(await agentOf('closed-agent@test.com'), 'approved');
  await call('admin', 'admin/regmode', { mode: 'open' });
  assert.equal((await reg('p', 'plain@test.com')).ok, true);
  assert.notEqual(await agentOf('plain@test.com'), 'approved');
});

test('registration failure (email already taken) does not burn the link', async () => {
  const t = await mk('Retry');
  const r = await reg('d', 'cust@test.com', { agentToken: t }); assert.equal(r.ok, false);
  assert.equal((await call('x', 'agentlink/check', { token: t })).valid, true); // still usable
  assert.equal((await reg('d', 'retry-ok@test.com', { agentToken: t })).ok, true);
});
