// The "everyone is an agent" switch and the booking rules (office address only after booking).
const test = require('node:test'), assert = require('node:assert/strict'), { newDb, skip, phone } = require('./helpers');
test('agent mode is reversible and the office is shown only after booking', { skip }, async () => {
  const db = await newDb({ autoApprove: false }); process.env.DATABASE_URL = db.url; process.env.ADMIN_EMAIL = 'boss@x.com'; process.env.SESSION_SECRET = 'x'.repeat(40);
  const app = require('../server.js'), srv = app.listen(0); const base = 'http://127.0.0.1:' + srv.address().port;
  const client = () => { let ck = ''; return async (p, body) => { const r = await fetch(base + '/api/' + p, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: ck }, body: JSON.stringify(body || {}) }); const c = r.headers.get('set-cookie'); if (c) ck = c.split(';')[0]; return r.json(); }; };
  try {
    const admin = client(), user = client();
    for (const [c, email] of [[admin, 'boss@x.com'], [user, 'u@x.com']]) { const r = await c('register', { name: 'Test Person', email, pass: 'Str0ng!pass#1', phone: phone(), accountType: 'individual', agree: true }); assert.ok(r.ok, r.msg); }
    assert.equal((await user('me')).user.agent, false);
    assert.equal((await user('admin/agent-mode', { on: true })).ok, false);
    assert.ok((await admin('admin/agent-mode', { on: true })).on); assert.equal((await user('me')).user.agent, true);
    await admin('admin/agent-mode', { on: false }); assert.equal((await user('me')).user.agent, false);
    const info = await user('book/info'); assert.ok(info.ok, info.msg); assert.equal(info.office, undefined);
    const b = await user('book/submit', { kind: 'office', name: 'Ada Obi', phone: phone(), day: info.days[0].day, slot: 'morning' });
    assert.match(b.visit.address, /179 Old Refinery Road/);
    const h = await user('book/submit', { kind: 'home', name: 'Ada Obi', phone: phone(), lga: 'Elelenwo', address: '12 Sample Street' });
    assert.equal(h.visit, null); assert.match(h.wa, /2348035988889/);
  } finally { srv.close(); await db.drop(); }
  setTimeout(() => process.exit(), 500).unref();
});
