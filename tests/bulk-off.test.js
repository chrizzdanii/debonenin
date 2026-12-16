// Before supabase/9-bulk-agent-invites.sql is run, the site must carry on normally and the admin is told what to run.
const test = require('node:test'), assert = require('node:assert'), H = require('./helpers');
if (H.skip) { test('database tests (skipped)', { skip: H.skip }, () => {}); return; }
const { spawn } = require('child_process'), path = require('path');
const PORT = 4900 + Math.floor(Math.random() * 90), URL = 'http://localhost:' + PORT; let db, proc; const jar = {};
const call = async (who, p, body) => { const r = await fetch(URL + '/api/' + p, { method: 'POST', headers: { 'Content-Type': 'application/json', cookie: jar[who] || '' }, body: JSON.stringify(body || {}) }); const c = r.headers.get('set-cookie'); if (c) jar[who] = c.split(';')[0]; return { status: r.status, ...(await r.json().catch(() => ({}))) }; };
test.before(async () => {
  db = await H.newDb({ autoApprove: false, bulk: false });
  proc = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT, DATABASE_URL: db.url, ADMIN_EMAIL: 'boss@test.com', VP_API_KEY: 'test', VP_BASE: 'http://127.0.0.1:9/', PAYSTACK_SECRET: 'sk_test_x', BASE_URL: URL } });
  for (let i = 0; i < 120; i++) { try { if ((await fetch(URL + '/health')).ok) break; } catch {} await new Promise(r => setTimeout(r, 200)); }
  await call('admin', 'register', { name: 'Boss', email: 'boss@test.com', pass: 'secret123', agree: true, phone: H.phone() });
});
test.after(async () => { if (proc) proc.kill(); if (db) await db.drop(); });
test('without the new tables: bulk tells the admin what to run, and ordinary agent links keep working', async () => {
  const r = await call('admin', 'admin/bulkinvite/batches', {}); assert.equal(r.ok, false); assert.equal(r.off, true); assert.match(r.msg, /9-bulk-agent-invites\.sql/);
  const t = (await call('admin', 'admin/agentlink/create', { note: 'Plain', days: 7 })).token; assert.ok(t);
  assert.equal((await call('x', 'agentlink/check', { token: t })).valid, true);
  assert.equal((await call('a', 'register', { name: 'A', email: 'a@x.com', pass: 'secret123', agree: true, phone: H.phone(), agentToken: t })).ok, true);
  assert.equal((await call('a', 'me')).user.agent, true);
});
