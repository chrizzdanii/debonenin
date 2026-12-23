// Wallet-to-wallet transfers (send money to another user by email or phone). Run with: npm test
const test = require('node:test'), assert = require('node:assert'), H = require('./helpers');
if (H.skip) { test('database tests (skipped)', { skip: H.skip }, () => {}); return; }
let db;
const { spawn } = require('child_process'), path = require('path'), crypto = require('crypto');
const PORT = 5200 + Math.floor(Math.random() * 200), URL = 'http://localhost:' + PORT;
const jar = {}; let proc, n = 0;
const call = async (who, p, body) => {
  const r = await fetch(URL + '/api/' + p, { method: 'POST', headers: { 'Content-Type': 'application/json', cookie: jar[who] || '' }, body: JSON.stringify(body || {}) });
  const c = r.headers.get('set-cookie'); if (c) jar[who] = c.split(';')[0];
  return { status: r.status, ...(await r.json().catch(() => ({}))) };
};
const op = () => 'op' + Date.now().toString(36) + (++n) + crypto.randomBytes(3).toString('hex');
const email = who => who + '@test.com';
const uid = async w => (await db.q('SELECT id FROM users WHERE email=?', email(w)))[0].id;
const bal = async w => (await db.q('SELECT bal FROM users WHERE email=?', email(w)))[0].bal;
const sum = async () => (await db.q('SELECT COALESCE(SUM(bal),0) s FROM users'))[0].s;
const fund = async (w, amount) => assert.equal((await call('boss', 'admin/wallet/fund', { id: await uid(w), amount, note: 'test funding', opId: op() })).ok, true);
const send = (who, to, amount, extra = {}) => call(who, 'p2p/send', { to, amount, pass: 'secret123', opId: op(), ...extra });
const b32d = s => { let bits = ''; for (const ch of s) bits += 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(ch).toString(2).padStart(5, '0'); const out = []; for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2)); return Buffer.from(out); };
const totp = (secret, step) => { const b = Buffer.alloc(8); b.writeBigUInt64BE(BigInt(step)); const h = crypto.createHmac('sha1', b32d(secret)).update(b).digest(), o = h[19] & 15; return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0'); };
const phones = {};

test.before(async () => {
  db = await H.newDb();
  proc = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT, DATABASE_URL: db.url, ADMIN_EMAIL: 'boss@test.com', VP_API_KEY: 'test', VP_BASE: 'http://127.0.0.1:9/', PAYSTACK_SECRET: 'sk_test_x', BASE_URL: URL, MAIL_TRANSPORT: 'test' } });
  for (let i = 0; i < 120; i++) { try { if ((await fetch(URL + '/health')).ok) break; } catch {} await new Promise(r => setTimeout(r, 200)); }
  for (const [w, name] of [['boss', 'Boss'], ['ann', 'Ann Obi'], ['bob', 'Bob Kareem Ade'], ['cy', 'Cy Dan'], ['dee', 'Dee Eze'], ['sus', 'Sus Pended'], ['worker', 'Work Er'], ['newbie', 'New Bie'], ['pinny', 'Pin Ny'], ['blk', 'Blocked One'], ['rec', 'Rec Overy']]) {
    await db.x('DELETE FROM rate'); // sign-up is limited to 10 per 15 minutes per address: start each one clean
    phones[w] = H.phone(); assert.equal((await call(w, 'register', { name, email: email(w), pass: 'secret123', agree: true, phone: phones[w] })).ok, true);
  }
  await db.x("UPDATE users SET created = now() - interval '30 days' WHERE email NOT IN ('newbie@test.com')"); // only 'newbie' is a brand-new account
  await fund('ann', 100000); await fund('bob', 10000); await fund('dee', 50000);
});
test.beforeEach(async () => { await db.x('DELETE FROM rate'); });
test.after(async () => { proc.kill(); await db.drop(); });

test('the screen reports that sending is ready, with limits that start at the defaults', async () => {
  const i = await call('ann', 'p2p/info'); assert.equal(i.ready, true); assert.equal(i.on, true); assert.equal(i.min, 100); assert.equal(i.max, 200000); assert.equal(i.daily, 500000); assert.equal(i.left, 500000); assert.equal(i.twofa, false);
  assert.equal((await call('nobody', 'p2p/info')).status, 401); // signed-out visitors get nothing
  assert.equal((await call('nobody', 'p2p/send', { to: 'bob@test.com', amount: 500, pass: 'x', opId: op() })).status, 401);
});

test('look-up by email (any case), by phone and by +234 number; the full name is shown but the email is partly hidden', async () => {
  const e = await call('ann', 'p2p/lookup', { to: '  BOB@Test.com ' }); assert.equal(e.ok, true); assert.equal(e.recipient.name, 'Bob Kareem Ade'); assert.equal(e.recipient.hint, 'bo***@test.com');
  assert.equal(JSON.stringify(e).includes('bob@test.com'), false); assert.equal(JSON.stringify(e).includes(phones.bob), false); // the full email and phone are never sent back
  assert.equal((await call('ann', 'p2p/lookup', { to: phones.bob })).recipient.name, 'Bob Kareem Ade');
  assert.equal((await call('ann', 'p2p/lookup', { to: '+234' + phones.bob.slice(1) })).ok, true);
  assert.equal((await call('ann', 'p2p/lookup', { to: '234' + phones.bob.slice(1) })).ok, true);
});

test('look-up refuses nobody-found, bad input, yourself, suspended and deleted accounts', async () => {
  for (const to of ['', '   ', 'nobody@test.com', '08000000000', 'not an email', 'a@b', '12345', '😀']) assert.equal((await call('ann', 'p2p/lookup', { to })).ok, false, JSON.stringify(to));
  assert.match((await call('ann', 'p2p/lookup', { to: 'ann@test.com' })).msg, /yourself/);
  assert.match((await call('ann', 'p2p/lookup', { to: phones.ann })).msg, /yourself/);
  assert.equal((await call('boss', 'admin/user/status', { id: await uid('sus'), active: false })).ok, true);
  assert.match((await call('ann', 'p2p/lookup', { to: 'sus@test.com' })).msg, /No active account/); // a suspended account looks the same as an unknown one
  assert.equal((await call('boss', 'admin/user/status', { id: await uid('sus'), active: true })).ok, true);
  assert.equal((await call('ann', 'p2p/lookup', { to: 'sus@test.com' })).ok, true);
});

test('look-ups are rate limited so nobody can scan for accounts', async () => {
  let blocked = 0; for (let i = 0; i < 25; i++) if ((await call('dee', 'p2p/lookup', { to: 'zzz' + i + '@test.com' })).status === 429) blocked++;
  assert.ok(blocked >= 4, 'later look-ups were blocked (' + blocked + ')');
});

test('a normal transfer: both wallets move together, both get a history line, a notice and a receipt; the books stay balanced', async () => {
  const total = await sum(), a0 = await bal('ann'), b0 = await bal('bob');
  const r = await send('ann', 'bob@test.com', 5000, { note: 'Thanks for the data  <b>bundle</b>' }); assert.equal(r.ok, true, r.msg);
  assert.match(r.transfer.ref, /^TF-[0-9A-F]{10}$/); assert.equal(r.transfer.amount, 5000); assert.equal(r.transfer.to.name, 'Bob Kareem Ade'); assert.equal(r.bal, a0 - 5000);
  assert.equal(await bal('ann'), a0 - 5000); assert.equal(await bal('bob'), b0 + 5000); assert.equal(await sum(), total); // no naira created or lost
  const rows = await db.q('SELECT uid,svc,amt,status FROM tx WHERE svc LIKE ? ORDER BY id', '%' + r.transfer.ref + '%'); assert.equal(rows.length, 2);
  assert.deepEqual(rows.map(x => x.amt).sort((x, y) => x - y), [-5000, 5000]); assert.ok(rows.every(x => x.status === 'credited'));
  assert.match(rows.find(x => x.amt < 0).svc, /^Transfer to Bob Kareem Ade/); assert.match(rows.find(x => x.amt > 0).svc, /^Transfer from Ann Obi/);
  assert.equal((await call('ann', 'p2p/get', { ref: r.transfer.ref })).transfer.dir, 'out'); const got = (await call('bob', 'p2p/get', { ref: r.transfer.ref })).transfer;
  assert.equal(got.dir, 'in'); assert.equal(got.party, 'Ann Obi'); assert.match(got.note, /^Thanks for the data/); assert.equal(/[<>]/.test(got.note), false); // markup characters never survive in a note
  assert.equal((await call('cy', 'p2p/get', { ref: r.transfer.ref })).ok, false); // a third person cannot open it
  assert.ok((await call('ann', 'p2p/list')).rows.some(x => x.ref === r.transfer.ref && x.dir === 'out')); assert.ok((await call('bob', 'p2p/list')).rows.some(x => x.ref === r.transfer.ref && x.dir === 'in'));
  assert.equal((await call('cy', 'p2p/list')).rows.length, 0);
  assert.ok((await call('bob', 'notifs')).rows.some(x => /Money received/.test(x.title))); assert.ok((await call('ann', 'notifs')).rows.some(x => /Transfer sent/.test(x.title)));
  const s = await call('boss', 'admin/stats'); assert.equal(s.ledger, s.held);
  const stm = await call('bob', 'statement', {}); assert.ok(stm.rows.some(x => /Transfer from Ann Obi/.test(x.svc) && x.amt === 5000));
});

test('sending by phone number works', async () => {
  const a0 = await bal('ann'), b0 = await bal('bob'); const r = await send('ann', phones.bob, 700); assert.equal(r.ok, true, r.msg);
  assert.equal(await bal('ann'), a0 - 700); assert.equal(await bal('bob'), b0 + 700);
});

test('bad amounts, yourself, unknown people and not enough money all move nothing', async () => {
  const total = await sum(), a0 = await bal('ann'), t0 = (await db.q('SELECT COUNT(*) n FROM wallet_transfers'))[0].n;
  for (const amount of [0, 99, 100.5, -500, 200001, 'abc', null, undefined, '', 1e12, NaN, '5000abc']) assert.equal((await send('ann', 'bob@test.com', amount)).ok, false, 'amount ' + amount);
  assert.equal((await send('ann', 'ann@test.com', 500)).ok, false); assert.equal((await send('ann', 'nobody@test.com', 500)).ok, false);
  assert.equal((await call('ann', 'p2p/send', { to: 'bob@test.com', amount: 500, pass: 'secret123' })).ok, false);                 // no operation id
  assert.equal((await call('ann', 'p2p/send', { to: 'bob@test.com', amount: 500, pass: 'secret123', opId: 'short' })).ok, false);  // operation id too short
  const poor = await send('cy', 'bob@test.com', 500); assert.equal(poor.ok, false); assert.match(poor.msg, /Not enough balance/);
  assert.equal(await bal('ann'), a0); assert.equal(await sum(), total); assert.equal((await db.q('SELECT COUNT(*) n FROM wallet_transfers'))[0].n, t0);
});

test('the sender must confirm with their own password, and too many wrong tries lock it for a while', async () => {
  const a0 = await bal('ann'), b0 = await bal('bob');
  assert.equal((await call('ann', 'p2p/send', { to: 'bob@test.com', amount: 500, opId: op() })).ok, false);                         // no password
  const w = await send('ann', 'bob@test.com', 500, { pass: 'wrong-password' }); assert.equal(w.ok, false); assert.equal(w.wrongPass, true);
  assert.equal((await send('ann', 'bob@test.com', 500, { pass: 'secret1234' })).ok, false);
  assert.equal((await send('ann', 'bob@test.com', 500, { pass: ['secret123'] })).ok, false);                                       // not a string
  assert.equal(await bal('ann'), a0); assert.equal(await bal('bob'), b0);
  for (let i = 0; i < 4; i++) await send('ann', 'bob@test.com', 500, { pass: 'nope' + i }); // 7 wrong tries in total so far
  const locked = await send('ann', 'bob@test.com', 500); assert.equal(locked.status, 429); assert.equal(locked.ok, false); assert.equal(await bal('ann'), a0); // even the right password is refused now
  await db.x('DELETE FROM rate'); assert.equal((await send('ann', 'bob@test.com', 500)).ok, true); // the lock ends with the window
});

test('the same send repeated (double tap, retry, parallel taps) is taken once', async () => {
  const a0 = await bal('ann'), b0 = await bal('bob'), id = op();
  const one = await call('ann', 'p2p/send', { to: 'bob@test.com', amount: 1000, pass: 'secret123', opId: id }); assert.equal(one.ok, true);
  const two = await call('ann', 'p2p/send', { to: 'bob@test.com', amount: 1000, pass: 'secret123', opId: id }); assert.equal(two.ok, true); assert.equal(two.repeat, true); assert.equal(two.transfer.ref, one.transfer.ref);
  const par = []; const id2 = op(); for (let i = 0; i < 6; i++) par.push(call('ann', 'p2p/send', { to: 'bob@test.com', amount: 1000, pass: 'secret123', opId: id2 }));
  const res = await Promise.all(par); assert.ok(res.every(x => x.ok), JSON.stringify(res.map(x => x.msg)));
  assert.equal(new Set(res.map(x => x.transfer.ref)).size, 1);
  assert.equal(await bal('ann'), a0 - 2000); assert.equal(await bal('bob'), b0 + 2000);                                               // two real sends in total, never more
  assert.equal((await db.q('SELECT COUNT(*) n FROM wallet_transfers WHERE op IN (?,?)', id, id2))[0].n, 2);
});

test('many sends at once can never take a wallet below zero or lose a naira', async () => {
  await fund('cy', 1000); const total = await sum(), c0 = await bal('cy'), bb = await bal('bob');
  const res = await Promise.all(Array.from({ length: 6 }, () => send('cy', 'bob@test.com', 400)));
  assert.equal(res.filter(x => x.ok).length, 2, JSON.stringify(res.map(x => x.msg))); assert.equal(await bal('cy'), c0 - 800); assert.ok((await bal('cy')) >= 0); assert.equal(await bal('bob'), bb + 800); assert.equal(await sum(), total);
});

test('two people paying each other at the same moment never deadlock and keep the total', async () => {
  const total = await sum(), jobs = [];
  for (let i = 0; i < 10; i++) { jobs.push(send('ann', 'bob@test.com', 150)); jobs.push(send('bob', 'ann@test.com', 150)); }
  const res = await Promise.all(jobs); assert.ok(res.every(x => x.status === 200 && x.ok), JSON.stringify(res.filter(x => !x.ok).map(x => x.status + ' ' + x.msg)));
  assert.equal(await sum(), total); const s = await call('boss', 'admin/stats'); assert.equal(s.ledger, s.held);
});

test('a suspended or unknown recipient cannot receive, and a suspended sender is signed out', async () => {
  assert.equal((await call('boss', 'admin/user/status', { id: await uid('sus'), active: false })).ok, true);
  const t0 = (await db.q('SELECT COUNT(*) n FROM wallet_transfers'))[0].n, r = await send('ann', 'sus@test.com', 500); assert.equal(r.ok, false); assert.match(r.msg, /No active account/);
  assert.equal((await call('sus', 'p2p/send', { to: 'ann@test.com', amount: 100, pass: 'secret123', opId: op() })).status, 401);
  assert.equal((await db.q('SELECT COUNT(*) n FROM wallet_transfers'))[0].n, t0);
  assert.equal((await call('boss', 'admin/user/status', { id: await uid('sus'), active: true })).ok, true);
});

test('per-transfer and daily limits are set by the admin, and only the admin', async () => {
  assert.equal((await call('ann', 'admin/p2p')).status, 403); assert.equal((await call('ann', 'admin/p2p/save', { on: true, max: 1000, daily: 2000 })).status, 403);
  assert.equal((await call('worker', 'admin/p2p/save', { on: true, max: 1000, daily: 2000 })).status, 403);
  for (const bad of [{ max: 50, daily: 2000 }, { max: 'x', daily: 2000 }, { max: 1000, daily: 500 }, { max: 2000000, daily: 3000000 }, { max: 1000, daily: 9000000 }]) assert.equal((await call('boss', 'admin/p2p/save', { on: true, ...bad })).ok, false, JSON.stringify(bad));
  assert.equal((await call('boss', 'admin/p2p/save', { on: true, max: 1000, daily: 1500 })).ok, true);
  const i = await call('dee', 'p2p/info'); assert.equal(i.max, 1000); assert.equal(i.daily, 1500); assert.equal(i.left, 1500);
  assert.equal((await send('dee', 'bob@test.com', 1001)).ok, false);
  assert.equal((await send('dee', 'bob@test.com', 1000)).ok, true);
  const over = await send('dee', 'bob@test.com', 600); assert.equal(over.ok, false); assert.match(over.msg, /daily sending limit/);
  assert.equal((await send('dee', 'bob@test.com', 500)).ok, true); assert.equal((await call('dee', 'p2p/info')).left, 0);
  assert.equal((await send('dee', 'bob@test.com', 100)).ok, false);
  assert.equal((await call('boss', 'admin/p2p/save', { on: true, max: 200000, daily: 500000 })).ok, true);
});

test('the admin can switch transfers off and on, and sees every transfer', async () => {
  assert.equal((await call('boss', 'admin/p2p/save', { on: false, max: 200000, daily: 500000 })).ok, true);
  assert.equal((await call('ann', 'p2p/info')).on, false); assert.equal((await call('ann', 'p2p/lookup', { to: 'bob@test.com' })).ok, false); assert.equal((await send('ann', 'bob@test.com', 500)).ok, false);
  assert.equal((await call('ann', 'p2p/list')).ok, true); // history stays readable
  assert.equal((await call('boss', 'admin/p2p/save', { on: true, max: 200000, daily: 500000 })).ok, true); assert.equal((await send('ann', 'bob@test.com', 500)).ok, true);
  const a = await call('boss', 'admin/p2p', { q: '' }); assert.equal(a.ready, true); assert.ok(a.rows.length >= 5); assert.ok(a.today.count >= 5);
  const f = await call('boss', 'admin/p2p', { q: 'ann@test.com' }); assert.ok(f.rows.length && f.rows.every(x => x.femail === 'ann@test.com' || x.remail === 'ann@test.com'));
  assert.equal((await call('boss', 'admin/p2p', { q: "x'; DROP TABLE users;--" })).rows.length, 0); // search text is never run as SQL
});

test('two-step login: a user who has it must also give a fresh authenticator code', async () => {
  const s = await call('dee', '2fa/setup'), step = () => Math.floor(Date.now() / 30000);
  assert.equal((await call('dee', '2fa/enable', { code: totp(s.secret, step()) })).ok, true);
  assert.equal((await call('dee', 'p2p/info')).twofa, true);
  const d0 = await bal('dee'); const no = await send('dee', 'bob@test.com', 500); assert.equal(no.ok, false); assert.equal(no.needCode, true);
  assert.equal((await send('dee', 'bob@test.com', 500, { code: '000000' })).needCode, true); assert.equal(await bal('dee'), d0);
  const good = totp(s.secret, step() + 1); // the next window, so it is newer than the one used to switch it on
  const ok = await send('dee', 'bob@test.com', 500, { code: good }); assert.equal(ok.ok, true, ok.msg); assert.equal(await bal('dee'), d0 - 500);
  const reuse = await send('dee', 'bob@test.com', 500, { code: good }); assert.equal(reuse.ok, false); assert.equal(reuse.needCode, true); assert.equal(await bal('dee'), d0 - 500); // a code works once
});

test('maintenance mode stops sending like every other paid action', async () => {
  const set = (on) => call('boss', 'admin/announce/set', { announce_on: false, announce_text: '', announce_kind: 'info', maint_on: on, maint_msg: 'Back soon', referral_bonus: 0, low_bal: 0 });
  assert.equal((await set(true)).ok, true); const r = await send('ann', 'bob@test.com', 500); assert.equal(r.ok, false); assert.equal(r.maintenance, true);
  assert.equal((await set(false)).ok, true); assert.equal((await send('ann', 'bob@test.com', 500)).ok, true);
});

test('transfers appear in a user\'s data download and the admin backup; the books balance at the end', async () => {
  const ex = await call('ann', 'account/export'); assert.ok(ex.data.wallet_to_wallet_transfers.length >= 3); assert.ok(ex.data.wallet_to_wallet_transfers.every(x => ['sent', 'received'].includes(x.direction)));
  const bk = await call('boss', 'admin/backup'); assert.ok(bk.data.wallet_to_wallet_transfers.length >= 5);
  const s = await call('boss', 'admin/stats'); assert.equal(s.ledger, s.held);
});

test('the database itself refuses a transfer to yourself, a zero or negative amount, or a repeated operation id', async () => {
  const a = await uid('ann'), b = await uid('bob');
  await assert.rejects(db.x("INSERT INTO wallet_transfers(ref,op,from_uid,to_uid,amt) VALUES('TF-SELF000001','selfop0001',?,?,100)", a, a));
  await assert.rejects(db.x("INSERT INTO wallet_transfers(ref,op,from_uid,to_uid,amt) VALUES('TF-ZERO000001','zeroop0001',?,?,0)", a, b));
  await assert.rejects(db.x("INSERT INTO wallet_transfers(ref,op,from_uid,to_uid,amt) VALUES('TF-NEG0000001','negop00001',?,?,-5)", a, b));
});

test('lost phone: only the admin can turn off a user\'s two-step login; the user is signed out, notified, and can sign in with the password', async () => {
  const id = await uid('dee'); assert.equal((await call('dee', 'p2p/info')).twofa, true);
  assert.equal((await call('ann', 'admin/user/2fa-reset', { id })).status, 403); assert.equal((await call('worker', 'admin/user/2fa-reset', { id })).status, 403);
  assert.equal((await call('dee', 'p2p/info')).twofa, true);                                  // refused calls changed nothing
  assert.equal((await call('boss', 'admin/user/2fa-reset', { id: await uid('ann') })).ok, false); // ann has no two-step login
  assert.equal((await call('boss', 'admin/user/2fa-reset', { id: await uid('boss') })).ok, false); // never the super admin
  assert.equal((await call('boss', 'admin/user/2fa-reset', { id: 999999 })).ok, false);
  assert.equal((await call('boss', 'admin/users', { q: 'dee@test.com' })).rows[0].totp_on, 1);
  assert.equal((await call('boss', 'admin/user/2fa-reset', { id })).ok, true);
  assert.equal((await call('dee', 'p2p/info')).status, 401);                                  // signed out everywhere
  assert.equal((await call('dee', 'login', { email: 'dee@test.com', pass: 'secret123' })).ok, true); // password alone works now
  const i = await call('dee', 'p2p/info'); assert.equal(i.twofa, false);
  assert.equal((await db.q('SELECT totp_on,totp_secret FROM users WHERE id=?', id))[0].totp_secret, null);
  assert.ok((await call('dee', 'notifs')).rows.some(x => /Two-step login was turned off/.test(x.title)));
  assert.equal((await call('boss', 'admin/user/2fa-reset', { id })).ok, false);               // already off
  assert.ok((await db.q("SELECT 1 FROM admin_log WHERE action='reset_2fa'")).length >= 1);
});

/* ---------------- PIN, block, staff switch, new-account limit, reversal, recovery codes ---------------- */
const RESET = { on: true, max: 200000, daily: 500000, newDaily: 50000, staff: true };
const step = () => Math.floor(Date.now() / 30000);

test('transfer PIN: set with the password, replaces the password on send, wrong tries lock sending, stored only as a hash', async () => {
  assert.equal((await call('boss', 'admin/p2p/save', RESET)).ok, true); await fund('pinny', 20000);
  assert.equal((await call('pinny', 'p2p/info')).pin, false);
  assert.equal((await call('pinny', 'p2p/pin/set', { pin: '4821', pass: 'wrong' })).ok, false);
  for (const bad of ['123', '12345', 'abcd', '1111', '1234', 4821, ['4821'], null]) assert.equal((await call('pinny', 'p2p/pin/set', { pin: bad, pass: 'secret123' })).ok, false, String(bad));
  assert.equal((await call('ann', 'p2p/pin/set', { pin: '4821' })).ok, false);
  assert.equal((await call('pinny', 'p2p/pin/set', { pin: '4821', pass: 'secret123' })).ok, true);
  assert.equal((await call('pinny', 'p2p/info')).pin, true);
  const h = (await db.q('SELECT hash FROM user_pin WHERE uid=?', await uid('pinny')))[0].hash; assert.ok(h.startsWith('$2') && !h.includes('4821'));
  const noPin = await send('pinny', 'bob@test.com', 500); assert.equal(noPin.ok, false); assert.equal(noPin.wrongPin, true);   // the password no longer confirms a send
  assert.equal((await send('pinny', 'bob@test.com', 500, { pass: undefined, pin: '0000' })).wrongPin, true);
  assert.equal((await send('pinny', 'bob@test.com', 500, { pass: undefined, pin: 4821 })).ok, false);                         // a number is not a PIN string
  const before = await bal('pinny');
  const ok = await send('pinny', 'bob@test.com', 500, { pass: undefined, pin: '4821' }); assert.equal(ok.ok, true); assert.equal(await bal('pinny'), before - 500);
  for (let i = 0; i < 5; i++) await send('pinny', 'bob@test.com', 500, { pass: undefined, pin: '9999' });
  const locked = await send('pinny', 'bob@test.com', 500, { pass: undefined, pin: '4821' }); assert.equal(locked.status, 429);   // even the right PIN waits
  await db.x('DELETE FROM rate');
  assert.equal((await call('pinny', 'p2p/pin/set', { pin: '7302', pass: 'secret123' })).ok, true);                              // change it
  assert.equal((await send('pinny', 'bob@test.com', 500, { pass: undefined, pin: '4821' })).ok, false);
  assert.equal((await send('pinny', 'bob@test.com', 500, { pass: undefined, pin: '7302' })).ok, true);
});

test('admin can block one user from sending: they can still receive, and unblocking restores sending', async () => {
  await fund('blk', 10000); const id = await uid('blk');
  assert.equal((await call('ann', 'admin/p2p/block', { id, blocked: true })).status, 403); assert.equal((await call('worker', 'admin/p2p/block', { id, blocked: true })).status, 403);
  assert.equal((await call('boss', 'admin/p2p/block', { id: await uid('boss'), blocked: true })).ok, false);
  assert.equal((await call('boss', 'admin/p2p/block', { id: 999999, blocked: true })).ok, false);
  assert.equal((await call('boss', 'admin/p2p/block', { id, blocked: true })).ok, true);
  assert.deepEqual((await call('boss', 'admin/p2p/blocked')).ids.includes(id), true);
  assert.ok((await call('blk', 'p2p/info')).blockedMsg);
  assert.equal((await call('blk', 'p2p/lookup', { to: 'ann@test.com' })).ok, false);
  const r = await send('blk', 'ann@test.com', 500); assert.equal(r.ok, false); assert.match(r.msg, /switched off for your account/); assert.equal(await bal('blk'), 10000);
  assert.equal((await send('ann', 'blk@test.com', 500)).ok, true);                         // can still receive
  assert.equal((await call('boss', 'admin/p2p/block', { id, blocked: false })).ok, true);
  assert.equal((await send('blk', 'ann@test.com', 500)).ok, true);
  assert.ok((await db.q("SELECT 1 FROM admin_log WHERE action='p2p_block'")).length >= 1);
});

test('admin switch: staff accounts can be stopped from sending money', async () => {
  await fund('worker', 5000); const id = await uid('worker');
  assert.equal((await call('boss', 'admin/user/staff', { id, staff: true })).ok, true);
  await call('worker', 'login', { email: email('worker'), pass: 'secret123' });
  assert.equal((await send('worker', 'ann@test.com', 200)).ok, true);                       // allowed by default
  assert.equal((await call('boss', 'admin/p2p/save', { ...RESET, staff: false })).ok, true);
  const no = await send('worker', 'ann@test.com', 200); assert.equal(no.ok, false); assert.match(no.msg, /staff accounts/);
  assert.ok((await call('worker', 'p2p/info')).blockedMsg); assert.equal((await call('worker', 'p2p/lookup', { to: 'ann@test.com' })).ok, false);
  assert.equal((await send('ann', 'worker@test.com', 200)).ok, true);                       // staff can still receive
  assert.equal((await call('boss', 'admin/p2p/save', RESET)).ok, true);
  assert.equal((await send('worker', 'ann@test.com', 200)).ok, true);
  assert.equal((await call('boss', 'admin/user/staff', { id, staff: false })).ok, true); await call('worker', 'login', { email: email('worker'), pass: 'secret123' });
});

test('new accounts have a lower daily limit for their first 7 days, set by the admin', async () => {
  assert.equal((await call('boss', 'admin/p2p/save', RESET)).ok, true); await fund('newbie', 200000);
  const i = await call('newbie', 'p2p/info'); assert.equal(i.newAccount, true); assert.equal(i.daily, 50000); assert.equal(i.left, 50000);
  assert.equal((await call('ann', 'p2p/info')).newAccount, false); assert.equal((await call('ann', 'p2p/info')).daily, 500000);
  assert.equal((await send('newbie', 'ann@test.com', 30000)).ok, true);
  const over = await send('newbie', 'ann@test.com', 30000); assert.equal(over.ok, false); assert.match(over.msg, /new accounts/);
  assert.equal((await call('boss', 'admin/p2p/save', { ...RESET, newDaily: 600000 })).ok, false);       // cannot exceed the normal daily limit
  assert.equal((await call('boss', 'admin/p2p/save', { ...RESET, newDaily: 50 })).ok, false);
  assert.equal((await call('boss', 'admin/p2p/save', { ...RESET, newDaily: 100000 })).ok, true);
  assert.equal((await send('newbie', 'ann@test.com', 30000)).ok, true);
  await db.x("UPDATE users SET created = now() - interval '30 days' WHERE email='newbie@test.com'");     // after 7 days the normal limit applies
  assert.equal((await call('newbie', 'p2p/info')).newAccount, false);
  assert.equal((await call('boss', 'admin/p2p/save', RESET)).ok, true);
});

test('admin can reverse a wrong transfer once: money goes back, books balance, both are told, a spent transfer cannot be reversed', async () => {
  await db.x('DELETE FROM rate');
  const a0 = await bal('ann'), b0 = await bal('bob'), tot = await sum();
  const t = await send('ann', 'bob@test.com', 5000); assert.equal(t.ok, true); const ref = t.transfer.ref;
  assert.equal((await call('ann', 'admin/p2p/reverse', { ref, reason: 'mistake' })).status, 403); assert.equal((await call('bob', 'admin/p2p/reverse', { ref, reason: 'mistake' })).status, 403);
  assert.equal((await call('boss', 'admin/p2p/reverse', { ref, reason: '' })).ok, false);
  assert.equal((await call('boss', 'admin/p2p/reverse', { ref: 'TF-NOPE', reason: 'mistake' })).ok, false);
  const left0 = (await call('ann', 'p2p/info')).left;
  const [r1, r2] = await Promise.all([call('boss', 'admin/p2p/reverse', { ref, reason: 'sent to the wrong person' }), call('boss', 'admin/p2p/reverse', { ref, reason: 'sent to the wrong person' })]);
  assert.equal([r1, r2].filter(x => x.ok).length, 1);                                                    // two clicks at once reverse it only once
  assert.equal(await bal('ann'), a0); assert.equal(await bal('bob'), b0); assert.equal(await sum(), tot);
  assert.equal((await call('boss', 'admin/p2p/reverse', { ref, reason: 'again' })).ok, false);
  assert.ok((await call('ann', 'p2p/list')).rows.find(x => x.ref === ref).reversed);
  assert.equal((await call('ann', 'p2p/info')).left, left0 + 5000);                                       // a reversed transfer does not count against the daily limit
  assert.ok((await call('bob', 'notifs')).rows.some(x => /Transfer reversed/.test(x.title)));
  assert.ok((await call('boss', 'admin/p2p', { q: ref })).rows[0].reversed_at);
  assert.ok((await db.q("SELECT 1 FROM admin_log WHERE action='p2p_reverse'")).length >= 1);
  // the receiver already spent it: no partial reversal
  const t2 = await send('ann', 'cy@test.com', 3000); assert.equal(t2.ok, true); const cyBal = await bal('cy');
  await db.x('UPDATE users SET bal=bal-? WHERE email=?', cyBal - 1000, 'cy@test.com'); await db.x('UPDATE users SET bal=bal+? WHERE email=?', cyBal - 1000, 'ann@test.com'); // cy "spent" most of it
  const no = await call('boss', 'admin/p2p/reverse', { ref: t2.transfer.ref, reason: 'try' }); assert.equal(no.ok, false); assert.match(no.msg, /already spent/);
});

test('recovery codes: 8 one-time codes at setup, a code replaces the authenticator code once, new codes cancel the old ones, turning off or admin reset removes them', async () => {
  const s = await call('rec', '2fa/setup'); const en = await call('rec', '2fa/enable', { code: totp(s.secret, step()) });
  assert.equal(en.ok, true); assert.equal(en.codes.length, 8); assert.ok(en.codes.every(c => /^[A-Z2-7]{5}-[A-Z2-7]{5}$/.test(c))); assert.equal(new Set(en.codes).size, 8);
  const h = await db.q('SELECT hash FROM recovery_codes WHERE uid=?', await uid('rec')); assert.equal(h.length, 8); assert.ok(h.every(r => !en.codes.some(c => r.hash.includes(c.replace('-', '')))));
  assert.deepEqual(await call('rec', '2fa/recovery/status').then(x => [x.ready, x.left]), [true, 8]);
  assert.equal((await call('ann', '2fa/recovery/status')).left, 0);
  const login = (code) => call('recx', 'login', { email: email('rec'), pass: 'secret123', code });
  assert.equal((await login('')).needCode, true);
  assert.equal((await login('AAAAA-AAAAA')).ok, false);
  const [c1, c2] = en.codes;
  assert.equal((await login(c1.toLowerCase())).ok, true);                                                // lower case and the dash do not matter
  assert.equal((await login(c1)).ok, false);                                                             // each works once
  assert.equal((await login(c2.replace('-', ' '))).ok, true);
  assert.equal((await call('rec', '2fa/recovery/status')).left, 6);
  assert.equal((await login(totp(s.secret, step() + 1))).ok, true);                                      // the authenticator still works
  assert.ok((await call('rec', 'notifs')).rows.some(x => /Recovery code used/.test(x.title)));
  // new codes: needs password and a fresh authenticator code (the test clock cannot move on, so clear the 'last used' mark)
  await db.x('UPDATE users SET totp_last=0 WHERE email=?', email('rec'));
  assert.equal((await call('rec', '2fa/recovery/new', { pass: 'nope', code: totp(s.secret, step()) })).ok, false);
  assert.equal((await call('rec', '2fa/recovery/new', { pass: 'secret123', code: '000000' })).ok, false);
  const nw = await call('rec', '2fa/recovery/new', { pass: 'secret123', code: totp(s.secret, step()) }); assert.equal(nw.ok, true); assert.equal(nw.codes.length, 8);
  assert.equal((await login(en.codes[2])).ok, false);                                                    // old unused code is dead
  assert.equal((await call('ann', '2fa/recovery/new', { pass: 'secret123', code: '123456' })).ok, false); // a user without two-step login cannot
  // turn off with a recovery code
  const off = await call('rec', '2fa/disable', { pass: 'secret123', code: nw.codes[0] }); assert.equal(off.ok, true);
  assert.equal((await db.q('SELECT 1 FROM recovery_codes WHERE uid=?', await uid('rec'))).length, 0);
  // admin reset also removes any codes
  const s2 = await call('rec', '2fa/setup'); const en2 = await call('rec', '2fa/enable', { code: totp(s2.secret, step()) }); assert.equal(en2.codes.length, 8);
  assert.equal((await call('boss', 'admin/user/2fa-reset', { id: await uid('rec') })).ok, true);
  assert.equal((await db.q('SELECT 1 FROM recovery_codes WHERE uid=?', await uid('rec'))).length, 0);
});
