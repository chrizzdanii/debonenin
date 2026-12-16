// Stuck-order safety net, transfer reports, sales report, audit log and CSV exports. Run with: npm test
const test = require('node:test'), assert = require('node:assert'), H = require('./helpers');
if (H.skip) { test('database tests (skipped)', { skip: H.skip }, () => {}); return; }
const { spawn } = require('child_process'), path = require('path'), http = require('http'), crypto = require('crypto');
const PORT = 5800 + Math.floor(Math.random() * 100), URL = 'http://localhost:' + PORT, FAKE = PORT + 300;
let db, proc, fake; const jar = {}; let n = 0;
const call = async (who, p, body) => {
  const r = await fetch(URL + '/api/' + p, { method: 'POST', headers: { 'Content-Type': 'application/json', cookie: jar[who] || '' }, body: JSON.stringify(body || {}) });
  const c = r.headers.get('set-cookie'); if (c) jar[who] = c.split(';')[0];
  return { status: r.status, ...(await r.json().catch(() => ({}))) };
};
const op = () => 'op' + Date.now().toString(36) + (++n) + crypto.randomBytes(3).toString('hex');
const uid = async w => (await db.q('SELECT id FROM users WHERE email=?', w + '@test.com'))[0].id;
const bal = async w => (await db.q('SELECT bal FROM users WHERE email=?', w + '@test.com'))[0].bal;
const sum = async () => Number((await db.q('SELECT COALESCE(SUM(bal),0) s FROM users'))[0].s);
const txsum = async () => Number((await db.q('SELECT COALESCE(SUM(amt),0) s FROM tx'))[0].s);
const wait = async (fn, ms = 5000) => { const t = Date.now(); while (Date.now() - t < ms) { const v = await fn(); if (v) return v; await new Promise(r => setTimeout(r, 100)); } return null; };
const OK = { status: 'success', response_code: '00', user_data: { first_name: 'A' }, message: 'PDF generated successfully', pdf_base64: 'JVBERi0=' };
const order = (who, nin) => call(who, 'run', { service: 'nin_premium', f: { nin } });
const fund = async (w, amount) => assert.equal((await call('boss', 'admin/wallet/fund', { id: await uid(w), amount, note: 'test funding', opId: op() })).ok, true);
const send = (who, to, amount) => call(who, 'p2p/send', { to, amount, pass: 'secret123', opId: op() });

test.before(async () => {
  db = await H.newDb({ autoApprove: false });
  fake = http.createServer((req, res) => { let b = ''; req.on('data', d => b += d); req.on('end', () => { const j = JSON.parse(b || '{}'); if (j.nin === '88888888888') return; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(OK)); }); }).listen(FAKE);
  proc = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT, DATABASE_URL: db.url, ADMIN_EMAIL: 'boss@test.com', VP_API_KEY: 'test', VP_BASE: 'http://127.0.0.1:' + FAKE + '/', PAYSTACK_SECRET: '', BASE_URL: URL } });
  for (let i = 0; i < 120; i++) { try { if ((await fetch(URL + '/health')).ok) break; } catch {} await new Promise(r => setTimeout(r, 200)); }
  for (const [w, name] of [['boss', 'Boss'], ['ann', 'Ann Obi'], ['bob', 'Bob Kareem Ade'], ['cy', 'Cy Dan']]) assert.equal((await call(w, 'register', { name, email: w + '@test.com', pass: 'secret123', agree: true, phone: H.phone() })).ok, true);
  for (const w of ['ann', 'bob', 'cy']) await fund(w, 20000);
});
test.after(async () => { if (proc) proc.kill(); if (fake) { fake.closeAllConnections?.(); fake.close(); } if (db) await db.drop(); });

test('a normal order leaves no open hold; a hung provider call leaves a stuck one that the admin can refund once', async () => {
  const r = await order('ann', '11111111111'); assert.equal(r.ok, true, JSON.stringify(r));
  assert.ok(await wait(async () => (await db.q('SELECT COUNT(*)::int n FROM order_holds WHERE settled_at IS NULL'))[0].n === 0), 'hold closed after a normal order');
  const before = await bal('bob'), ledger = (await sum()) - (await txsum());
  order('bob', '88888888888').catch(() => {}); // never answered: the server is "stuck" mid-order
  const h = await wait(async () => (await db.q('SELECT * FROM order_holds WHERE settled_at IS NULL'))[0]); assert.ok(h, 'an open hold exists');
  assert.ok((await bal('bob')) < before, 'money was taken');
  assert.equal((await call('bob', 'admin/holds')).status, 403, 'customers cannot see it');
  assert.equal((await call('boss', 'admin/holds')).open.length, 0, 'too new to be called stuck');
  assert.match((await call('boss', 'admin/hold/resolve', { id: h.id, action: 'refund' })).msg, /still being processed/);
  assert.equal((await call('boss', 'admin/stats')).stuckOrders, 0);
  await db.x("UPDATE order_holds SET created=now() - interval '10 minutes'");
  assert.equal((await call('boss', 'admin/stats')).stuckOrders, 1);
  const list = await call('boss', 'admin/holds'); assert.equal(list.open.length, 1); assert.equal(list.open[0].email, 'bob@test.com');
  const [a, b] = await Promise.all([call('boss', 'admin/hold/resolve', { id: h.id, action: 'refund', note: 'provider never answered' }), call('boss', 'admin/hold/resolve', { id: h.id, action: 'refund' })]);
  assert.equal([a, b].filter(x => x.ok).length, 1, 'double click refunds only once');
  assert.equal(await bal('bob'), before, 'customer is whole again');
  assert.equal((await sum()) - (await txsum()), ledger, 'ledger still balances');
  assert.equal((await call('boss', 'admin/stats')).stuckOrders, 0);
  assert.ok((await call('boss', 'admin/audit', { q: 'hold_refund' })).rows.length >= 1, 'in the audit log');
});

test('Delivered keeps the charge and balances the ledger', async () => {
  const ledger = (await sum()) - (await txsum());
  order('cy', '88888888888').catch(() => {});
  const h = await wait(async () => (await db.q("SELECT * FROM order_holds WHERE settled_at IS NULL AND uid=?", await uid('cy')))[0]); assert.ok(h);
  const spent = await bal('cy'); await db.x("UPDATE order_holds SET created=now() - interval '10 minutes'");
  assert.equal((await call('boss', 'admin/hold/resolve', { id: h.id, action: 'delivered' })).ok, true);
  assert.equal(await bal('cy'), spent); assert.equal((await sum()) - (await txsum()), ledger);
});

test('transfer report: sender reports, receiver answers, admin reverses; keep needs a reason', async () => {
  const s = await send('ann', 'bob@test.com', 1500); assert.equal(s.ok, true, JSON.stringify(s)); const ref = s.transfer.ref;
  assert.equal((await call('bob', 'p2p/dispute/open', { ref, reason: 'I did not agree to this one' })).ok, false, 'receiver cannot report');
  assert.match((await call('ann', 'p2p/dispute/open', { ref, reason: 'short' })).msg, /at least 10/);
  const o = await call('ann', 'p2p/dispute/open', { ref, reason: 'I sent it to the wrong person by mistake' }); assert.equal(o.ok, true, JSON.stringify(o));
  assert.match((await call('ann', 'p2p/dispute/open', { ref, reason: 'I sent it to the wrong person again' })).msg, /already reported/);
  assert.ok((await call('bob', 'notifs')).rows.some(x => /reported/i.test(x.title)), 'receiver told');
  let mine = await call('bob', 'p2p/disputes'); assert.equal(mine.rows.length, 1); assert.equal(mine.rows[0].needsReply, true); assert.ok(!/ann@test/.test(JSON.stringify(mine.rows)), 'receiver never sees the sender email');
  assert.equal((await call('cy', 'p2p/dispute/reply', { id: mine.rows[0].id, agrees: true })).ok, false, 'outsider cannot answer');
  assert.equal((await call('bob', 'p2p/dispute/reply', { id: mine.rows[0].id, agrees: false, reply: '' })).ok, false, 'disagreeing needs a reason');
  assert.equal((await call('bob', 'p2p/dispute/reply', { id: mine.rows[0].id, agrees: true, reply: 'Yes it was a mistake' })).ok, true);
  assert.ok((await call('ann', 'notifs')).rows.some(x => /receiver answered/i.test(x.title)));
  assert.equal((await call('boss', 'admin/stats')).disputes, 1);
  const open = await call('boss', 'admin/p2p/disputes', { status: 'open' }); assert.equal(open.rows.length, 1); assert.equal(open.rows[0].agrees, true);
  assert.equal((await call('ann', 'admin/p2p/dispute/decide', { id: open.rows[0].id, decision: 'reverse' })).status, 403);
  const aBefore = await bal('ann'), d = await call('boss', 'admin/p2p/dispute/decide', { id: open.rows[0].id, decision: 'reverse' }); assert.equal(d.ok, true, JSON.stringify(d));
  assert.equal(await bal('ann'), aBefore + 1500); assert.equal((await call('boss', 'admin/stats')).disputes, 0);
  assert.equal((await call('boss', 'admin/p2p/dispute/decide', { id: open.rows[0].id, decision: 'reverse' })).ok, false, 'closed cannot be reused');
  // keep flow
  const s2 = await send('ann', 'cy@test.com', 700); const ref2 = s2.transfer.ref;
  assert.equal((await call('ann', 'p2p/dispute/open', { ref: ref2, reason: 'He owes me nothing, please check' })).ok, true);
  const id2 = (await call('boss', 'admin/p2p/disputes', { status: 'open' })).rows[0].id;
  assert.equal((await call('boss', 'admin/p2p/dispute/decide', { id: id2, decision: 'reject' })).ok, false, 'keeping needs a reason');
  assert.equal((await call('boss', 'admin/p2p/dispute/decide', { id: id2, decision: 'reject', note: 'Receiver showed it was a debt payment' })).ok, true);
  const mine2 = await call('ann', 'p2p/disputes'); const k = mine2.rows.find(r => r.ref === ref2); assert.equal(k.status, 'closed'); assert.equal(k.decision, 'kept'); assert.match(k.note, /debt payment/);
  assert.ok((await call('ann', 'notifs')).rows.some(x => /reviewed/i.test(x.title)));
});

test('sales report, audit search and CSV export are admin-only; CSV neutralises formulas and leaks no password hashes', async () => {
  for (const p of ['admin/report', 'admin/audit', 'admin/export']) assert.equal((await call('ann', p, { what: 'users' })).status, 403);
  const rep = await call('boss', 'admin/report', { days: 30 }); assert.equal(rep.ok, true); assert.ok(rep.totals.funded >= 60000); assert.ok(rep.totals.orders >= 1); assert.ok(rep.perDay.length >= 1); assert.ok(rep.top.length >= 1); assert.ok(rep.totals.p2pCount >= 1);
  await db.x("UPDATE users SET name='=HYPERLINK(\"http://x\")' WHERE email='cy@test.com'");
  const ex = await call('boss', 'admin/export', { what: 'users' }); assert.equal(ex.ok, true); assert.match(ex.name, /^debone-users-\d{4}-\d{2}-\d{2}\.csv$/);
  assert.ok(ex.csv.includes("\"'=HYPERLINK"), 'formula cell is neutralised'); assert.ok(!/\$2[aby]\$/.test(ex.csv), 'no password hashes');
  for (const what of ['transactions', 'transfers', 'audit']) { const e = await call('boss', 'admin/export', { what, from: '2020-01-01', to: '2999-01-01' }); assert.equal(e.ok, true, what); assert.ok(e.csv.split('\r\n').length >= 2); }
  assert.equal((await call('boss', 'admin/export', { what: 'nope' })).ok, false);
  assert.ok((await call('boss', 'admin/audit', { q: 'export_csv' })).rows.length >= 1, 'exports are audited');
});
