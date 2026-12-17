// Email announcements (bulk mail page) must not clash with the site notice settings page. Run with: npm test
const test = require('node:test'), assert = require('node:assert'), H = require('./helpers');
if (H.skip) { test('database tests (skipped)', { skip: H.skip }, () => {}); return; }
const { spawn } = require('child_process'), path = require('path');
const PORT = 6400 + Math.floor(Math.random() * 90), URL = 'http://localhost:' + PORT; let db, proc; const jar = {};
const call = async (w, p, b) => { const r = await fetch(URL + '/api/' + p, { method: 'POST', headers: { 'Content-Type': 'application/json', cookie: jar[w] || '' }, body: JSON.stringify(b || {}) }); const c = r.headers.get('set-cookie'); if (c) jar[w] = c.split(';')[0]; return { status: r.status, ...(await r.json().catch(() => ({}))) }; };
test.before(async () => {
  db = await H.newDb({ autoApprove: false });
  proc = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT, DATABASE_URL: db.url, ADMIN_EMAIL: 'boss@test.com', VP_API_KEY: 'test', BASE_URL: URL } });
  for (let i = 0; i < 120; i++) { try { if ((await fetch(URL + '/health')).ok) break; } catch {} await new Promise(r => setTimeout(r, 200)); }
  for (const [w, n] of [['boss', 'Boss'], ['ann', 'Ann Obi']]) assert.equal((await call(w, 'register', { name: n, email: w + '@test.com', pass: 'secret123', agree: true, phone: H.phone() })).ok, true);
});
test.after(async () => { if (proc) proc.kill(); if (db) await db.drop(); });
test('the mailing page loads its counts and the site notice settings still load', async () => {
  const m = await call('boss', 'admin/mailing/get'); assert.equal(m.ok, true); assert.ok(m.counts && m.counts.users >= 2);
  const n = await call('boss', 'admin/announce/get'); assert.equal(n.ok, true); assert.ok('announce_on' in n);
});
test('customers cannot open the mailing page', async () => { assert.equal((await call('ann', 'admin/mailing/get')).status, 403); });
