// "Remember me": ticked keeps the sign-in for 30 days, unticked ends it when the browser closes. Run with: npm test
const test = require('node:test'), assert = require('node:assert'), H = require('./helpers');
if (H.skip) { test('database tests (skipped)', { skip: H.skip }, () => {}); return; }
const { spawn } = require('child_process'), path = require('path');
const PORT = 6300 + Math.floor(Math.random() * 90), URL = 'http://localhost:' + PORT; let db, proc;
const post = (p, body) => fetch(URL + '/api/' + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
test.before(async () => {
  db = await H.newDb({ autoApprove: false });
  proc = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT, DATABASE_URL: db.url, ADMIN_EMAIL: 'boss@test.com', VP_API_KEY: 'test', BASE_URL: URL } });
  for (let i = 0; i < 120; i++) { try { if ((await fetch(URL + '/health')).ok) break; } catch {} await new Promise(r => setTimeout(r, 200)); }
  assert.equal((await (await post('register', { name: 'Ann Obi', email: 'ann@test.com', pass: 'secret123', agree: true, phone: H.phone() })).json()).ok, true);
});
test.after(async () => { if (proc) proc.kill(); if (db) await db.drop(); });
const cookie = async remember => { const r = await post('login', { email: 'ann@test.com', pass: 'secret123', ...(remember === undefined ? {} : { remember }) }); assert.equal((await r.json()).ok, true); return r.headers.get('set-cookie'); };
test('ticked or not sent: stays signed in for 30 days', async () => { for (const v of [true, undefined]) assert.match(await cookie(v), /Expires=/i); });
test('unticked: browser-session cookie with no expiry date, and it still signs the user in', async () => {
  const c = await cookie(false); assert.doesNotMatch(c, /Expires=|Max-Age=/i);
  const me = await (await fetch(URL + '/api/me', { method: 'POST', headers: { 'Content-Type': 'application/json', cookie: c.split(';')[0] }, body: '{}' })).json(); assert.equal(me.ok, true);
});
