// Sign-up to funding report, last-page tracking and the first-time funding flag. Run with: npm test
const test = require('node:test'), assert = require('node:assert'), H = require('./helpers');
if (H.skip) { test('database tests (skipped)', { skip: H.skip }, () => {}); return; }
const { spawn } = require('child_process'), path = require('path');
const PORT = 5900 + Math.floor(Math.random() * 90), URL = 'http://localhost:' + PORT;
let db, proc; const jar = {};
const call = async (who, p, body) => {
  const r = await fetch(URL + '/api/' + p, { method: 'POST', headers: { 'Content-Type': 'application/json', cookie: jar[who] || '' }, body: JSON.stringify(body || {}) });
  const c = r.headers.get('set-cookie'); if (c) jar[who] = c.split(';')[0];
  return { status: r.status, ...(await r.json().catch(() => ({}))) };
};
const uid = async w => (await db.q('SELECT id FROM users WHERE email=?', w + '@test.com'))[0].id;

test.before(async () => {
  db = await H.newDb({ autoApprove: false });
  proc = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT, DATABASE_URL: db.url, ADMIN_EMAIL: 'boss@test.com', VP_API_KEY: 'test', PAYSTACK_SECRET: '', BASE_URL: URL } });
  for (let i = 0; i < 120; i++) { try { if ((await fetch(URL + '/health')).ok) break; } catch {} await new Promise(r => setTimeout(r, 200)); }
  for (const [w, name] of [['boss', 'Boss'], ['ann', 'Ann Obi'], ['bob', 'Bob Kareem'], ['cy', 'Cy Dan']]) assert.equal((await call(w, 'register', { name, email: w + '@test.com', pass: 'secret123', agree: true, phone: H.phone() })).ok, true);
});
test.after(async () => { if (proc) proc.kill(); if (db) await db.drop(); });

test('tracking stores the last page, cleans ids, ignores bad names and admins, and throttles repeats', async () => {
  assert.equal((await call('ann', 'track', { page: 'deposit' })).ok, true);
  assert.equal((await call('ann', 'track', { page: 'deposit' })).ok, true); // repeat inside 20s is not stored twice
  assert.equal((await call('ann', 'track', { page: 'transfer/AB12CD' })).ok, true);
  assert.equal((await call('ann', 'track', { page: '<script>' })).ok, false);
  assert.equal((await call('ann', 'track', { page: 'x'.repeat(100) })).ok, false);
  assert.equal((await call('boss', 'track', { page: 'a/users' })).ok, true);
  assert.equal((await db.q("SELECT COUNT(*)::int n FROM page_visits WHERE uid=? AND page='deposit'", await uid('ann')))[0].n, 1);
  assert.equal((await db.q('SELECT last_page FROM users WHERE id=?', await uid('ann')))[0].last_page, 'transfer');
  assert.equal((await db.q('SELECT COUNT(*)::int n FROM page_visits WHERE uid=?', await uid('boss')))[0].n, 0, 'admin visits are not recorded');
  const anon = await fetch(URL + '/api/track', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"page":"deposit"}' });
  assert.ok(anon.status === 401 || anon.status === 403);
});

test('the funnel counts each step and lists who has not funded; customers cannot open it', async () => {
  await call('bob', 'track', { page: 'deposit' });
  await db.q("INSERT INTO transfers(ref,uid,amt,status) VALUES('T1',?,1000,'pending')", await uid('bob'));
  await db.q("INSERT INTO tx(uid,svc,amt,status) VALUES(?,?,2000,'credited')", await uid('cy'), 'Wallet funding (bank transfer)');
  await db.q("INSERT INTO tx(uid,svc,amt,status) VALUES(?,?,500,'credited')", await uid('ann'), 'Referral bonus');
  assert.equal((await call('ann', 'admin/funnel', { days: 30 })).status, 403);
  const f = await call('boss', 'admin/funnel', { days: 30 });
  assert.equal(f.ok, true); assert.equal(f.tracking, true);
  assert.equal(f.steps.joined, 3);
  assert.equal(f.steps.funded, 1, 'only real funding counts, not a referral bonus');
  assert.equal(f.steps.started, 1);
  assert.equal(f.steps.opened, 2);
  const emails = f.people.map(p => p.email).sort(); assert.deepEqual(emails.filter(e => e !== 'boss@test.com'), ['ann@test.com', 'bob@test.com']);
  assert.ok(f.stopped.some(s => s.page === 'transfer'));
  assert.equal((await call('boss', 'admin/funnel', { days: 999 })).days, 30, 'bad period falls back');
});

test('journey is admin only; users list and /api/me carry the new data', async () => {
  assert.equal((await call('ann', 'admin/user/journey', { id: await uid('bob') })).status, 403);
  const j = await call('boss', 'admin/user/journey', { id: await uid('ann') }); assert.equal(j.ok, true); assert.ok(j.visits.length >= 2);
  const u = await call('boss', 'admin/users', { q: 'ann' }); assert.equal(u.rows[0].last_page, 'transfer');
  assert.equal((await call('ann', 'me')).needsFunding, true);
  assert.equal((await call('cy', 'me')).needsFunding, false);
  assert.equal((await call('boss', 'me')).needsFunding, false);
});

test('before the SQL is run the site still works and the admin page explains the setup', async () => {
  await db.q('DROP TABLE page_visits'); await new Promise(r => setTimeout(r, 61000));
  assert.equal((await call('ann', 'track', { page: 'wallet' })).ok, true);
  const f = await call('boss', 'admin/funnel', { days: 30 }); assert.equal(f.ok, true); assert.equal(f.tracking, false); assert.equal(f.steps.funded, 1);
  assert.equal((await call('boss', 'admin/user/journey', { id: await uid('ann') })).ok, false);
  assert.equal((await call('boss', 'admin/users', { q: 'ann' })).ok, true);
});
