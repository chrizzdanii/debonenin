// Choosing "Agent" on the registration form: requirements are checked before the account exists, the application is filed in the same step.
const test = require('node:test'), assert = require('node:assert'), H = require('./helpers');
if (H.skip) { test('database tests (skipped)', { skip: H.skip }, () => {}); return; }
const { spawn } = require('child_process'), path = require('path');
let db, proc; const jar = {}, ips = {};
const PORT = 7300 + Math.floor(Math.random() * 300), URL = 'http://localhost:' + PORT;
const ipFor = who => ips[who] || (ips[who] = '10.9.' + Object.keys(ips).length + '.1');
const call = async (who, p, body) => { const r = await fetch(URL + '/api/' + p, { method: 'POST', headers: { 'Content-Type': 'application/json', cookie: jar[who] || '', 'X-Forwarded-For': ipFor(who) }, body: JSON.stringify(body || {}) }); const c = r.headers.get('set-cookie'); if (c) jar[who] = c.split(';')[0]; return r.json(); };
const png = n => 'data:image/png;base64,' + Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(n, 98)]).toString('base64');
const agent = (who, extra = {}) => call(who, 'register', { email: who + '@test.com', pass: 'secret123', agree: true, phone: H.phone(), name: who, accountType: 'agent', business: 'Chidi Digital Centre', address: '12 Market Road, Asaba', state: 'Delta', regno: '', dataUrl: png(800), docName: 'id.png', agentAgree: true, ...extra });
const users = async who => await db.q('SELECT id,agent_status FROM users WHERE email=?', who + '@test.com');
test.before(async () => {
  db = await H.newDb({ autoApprove: false });
  await db.x("INSERT INTO settings(k,v) VALUES('auto_cfg','{\"agent\":false}')"); // these tests cover approving by hand
  proc = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT, DATABASE_URL: db.url, ADMIN_EMAIL: 'boss@test.com', VP_API_KEY: 'test', BASE_URL: URL } });
  for (let i = 0; i < 120; i++) { try { if ((await fetch(URL + '/health')).ok) break; } catch {} await new Promise(r => setTimeout(r, 200)); }
});
test.after(async () => { proc.kill(); await db.drop(); });

test('customer sign-up stays a normal customer with no application', async () => {
  const r = await call('cust', 'register', { email: 'cust@test.com', pass: 'secret123', agree: true, phone: H.phone(), name: 'C' }); assert.equal(r.ok, true); assert.ok(!r.agentPending);
  assert.equal((await users('cust'))[0].agent_status, 'none'); assert.equal((await db.q('SELECT count(*)::int n FROM agent_apps'))[0].n, 0);
  assert.equal((await call('cust', 'me')).user.agentStatus, 'none');
});
test('agent sign-up creates the account and a pending application together', async () => {
  const r = await agent('ada'); assert.equal(r.ok, true); assert.equal(r.agentPending, true);
  assert.equal((await users('ada'))[0].agent_status, 'pending');
  const a = (await db.q("SELECT a.business,a.state,a.status,a.doc_mime,length(a.doc) len FROM agent_apps a JOIN users u ON u.id=a.uid WHERE u.email='ada@test.com'"))[0];
  assert.equal(a.business, 'Chidi Digital Centre'); assert.equal(a.state, 'Delta'); assert.equal(a.status, 'pending'); assert.equal(a.doc_mime, 'image/png'); assert.ok(a.len > 500);
  const me = await call('ada', 'me'); assert.equal(me.user.agentStatus, 'pending'); assert.equal(me.user.agent, false); // customer price until approved
  const st = await call('ada', 'agent/status'); assert.equal(st.status, 'pending'); assert.equal(st.app.business, 'Chidi Digital Centre');
});
test('missing or bad agent details are refused and NO account is created', async () => {
  const bad = [[{ business: 'A' }, /business or shop/], [{ address: 'x' }, /address/], [{ state: 'Mars' }, /state/], [{ dataUrl: '' }, /Upload/], [{ dataUrl: png(2.6 * 1024 * 1024) }, /2\.5 MB/],
    [{ dataUrl: 'data:image/png;base64,' + Buffer.alloc(500, 1).toString('base64') }, /not a valid/], [{ agentAgree: false }, /genuine/]];
  for (const [i, [extra, re]] of bad.entries()) { const who = 'bad' + i, r = await agent(who, extra); assert.equal(r.ok, false); assert.match(r.msg, re); assert.equal((await users(who)).length, 0); }
});
test('a PDF ID is accepted, and the same ID reused is flagged for the admin', async () => {
  const pdf = 'data:application/pdf;base64,' + Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(600, 99)]).toString('base64');
  assert.equal((await agent('pdf1', { dataUrl: pdf })).ok, true); assert.equal((await agent('pdf2', { dataUrl: pdf })).ok, true);
  assert.equal((await db.q('SELECT count(*)::int n FROM agent_apps WHERE doc_hash IS NOT NULL GROUP BY doc_hash HAVING count(*)>1'))[0].n, 2);
});
test('the admin approves a sign-up application and the person becomes an agent', async () => {
  await call('boss', 'register', { email: 'boss@test.com', pass: 'secret123', agree: true, phone: H.phone(), name: 'Boss' });
  const list = await call('boss', 'admin/agents', {}); const row = (list.rows || list.apps || []).find(x => /ada@test.com/.test(x.email || ''));
  assert.ok(row, 'application appears in the admin list');
  const d = await call('boss', 'admin/agent/decide', { id: row.id, approve: true }); assert.equal(d.ok, true);
  assert.equal((await call('ada', 'me')).user.agent, true);
});
test('someone who is already pending cannot sneak a second application in through sign-up details', async () => {
  const r = await agent('ada', { email: 'ada@test.com' }); assert.equal(r.ok, false); assert.match(r.msg, /already has an account/);
});
