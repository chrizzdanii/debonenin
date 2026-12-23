// NIN modification services done by hand (manual.js): consent, charge, admin alert, completion, refund, secrets. Run with: npm test
const test = require('node:test'), assert = require('node:assert'), H = require('./helpers');
if (H.skip) { test('database tests (skipped)', { skip: H.skip }, () => {}); return; }
let db;
const { spawn } = require('child_process'), path = require('path');
const PORT = 8100 + Math.floor(Math.random() * 300), URL = 'http://localhost:' + PORT;
const jar = {}; let proc;
const hdr = who => ({ 'Content-Type': 'application/json', cookie: jar[who] || '' });
const call = async (who, p, body) => { const r = await fetch(URL + '/api/' + p, { method: 'POST', headers: hdr(who), body: JSON.stringify(body || {}) }); const c = r.headers.get('set-cookie'); if (c) jar[who] = c.split(';')[0]; return { status: r.status, ...(await r.json().catch(() => ({}))) }; };
const get = async (who, p) => { const r = await fetch(URL + '/api/' + p, { headers: hdr(who) }); return { status: r.status, type: r.headers.get('content-type'), ...(await r.json().catch(() => ({}))) }; };
const png = 'data:image/png;base64,' + Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('a'.repeat(400))]).toString('base64');
const NIN = '12345678901', op = () => 'op' + Math.random().toString(36).slice(2) + Date.now();
const NAMEF = { first: 'Ada', last: 'Obi', mid: '', nin: NIN };
const bal = async e => (await db.q('SELECT bal FROM users WHERE email=?', e))[0].bal;

test.before(async () => {
  db = await H.newDb();
  proc = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT, DATABASE_URL: db.url, ADMIN_EMAIL: 'boss@test.com', VP_API_KEY: 'test', VP_BASE: 'http://127.0.0.1:9/', PAYSTACK_SECRET: 'sk_test_x' }, stdio: 'ignore' });
  for (let i = 0; i < 120; i++) { try { if ((await fetch(URL + '/health')).ok) break; } catch {} await new Promise(r => setTimeout(r, 200)); }
  for (const [w, n] of [['admin', 'boss'], ['ann', 'ann'], ['bob', 'bob']]) await call(w, 'register', { name: n, email: n + '@test.com', pass: 'secret123', agree: true, phone: H.phone() });
  await db.x("UPDATE users SET bal=100000 WHERE email IN ('ann@test.com','bob@test.com')");
});
test.after(async () => { proc.kill(); await db.drop(); });

test('catalog lists every service and form; customers must accept the agreement before submitting', async () => {
  const c = await get('ann', 'manual/catalog'); assert.equal(c.ok, true, JSON.stringify(c)); assert.equal(c.accepted, false);
  assert.equal(c.services.length, 7); assert.ok(c.variants.length === 18); assert.ok(c.consent.items.length >= 10);
  assert.equal(c.variants.find(v => v.key === 'mod_name').price, 5000); assert.equal(c.variants.find(v => v.key === 'mod_dob_no').price, 55000);
  assert.ok(c.variants.find(v => v.key === 'del_name').fields.some(f => f.sec), 'delinked forms ask for the NIMC login');
  const r = await call('ann', 'manual/submit', { variant: 'mod_name', f: NAMEF, opId: op(), pin: '1234', pass: 'secret123' });
  assert.equal(r.ok, false); assert.equal(r.needConsent, true); assert.equal(await bal('ann@test.com'), 100000);
  assert.equal((await call('ann', 'manual/consent', { ver: 'old' })).ok, false);
  assert.equal((await call('ann', 'manual/consent', { ver: c.consent.ver })).ok, true); assert.equal((await get('ann', 'manual/catalog')).accepted, true);
  assert.equal((await get('', 'manual/catalog')).status, 401);
});
test('details are checked before any money moves', async () => {
  const bad = async (variant, f, re, extra = {}) => { const r = await call('ann', 'manual/submit', { variant, f, opId: op(), pass: 'secret123', ...extra }); assert.equal(r.ok, false, JSON.stringify(f)); assert.match(r.msg, re); };
  await bad('mod_name', { ...NAMEF, nin: '123' }, /11 digits/); await bad('mod_name', { ...NAMEF, first: '' }, /First name is required/); await bad('mod_name', { ...NAMEF, first: 'A<b>' }, /letters/);
  await bad('mod_gender', { nin: NIN, gender: 'Robot' }, /valid option/); await bad('self_phone', { nin: NIN, phone: '123' }, /valid Nigerian/);
  await bad('ipe_mod', { tracking: 'short' }, /10 to 20/); await bad('self_address', { nin: NIN, addr1: '12 Allen Avenue', town: 'Ikeja', lga: 'Ikeja', state: 'Nowhere' }, /valid state/);
  await bad('mod_dob_yes', { nin: NIN, npc_no: '1234', old_dob: '1990-01-01', new_dob: '1991-02-03' }, /17 characters/);
  await bad('mod_dob_yes', { nin: NIN, npc_no: 'LA42871936057192', old_dob: '1990-01-01', new_dob: '1991-02-03' }, /17 characters/);
  await bad('mod_dob_yes', { nin: NIN, npc_no: '12345678901234567', old_dob: '1990-01-01', new_dob: '1991-02-03' }, /17 characters/);
  await bad('mod_dob_yes', { nin: NIN, npc_no: 'LA111111111111111', old_dob: '1990-01-01', new_dob: '1991-02-03' }, /not real/);
  await bad('mod_dob_yes', { nin: NIN, npc_no: 'LA428719360571924', old_dob: '1990-01-01', new_dob: '2999-02-03' }, /valid date|real date/);
  await bad('mod_dob_yes', { nin: NIN, npc_no: 'LA428719360571924', old_dob: '1990-01-01', new_dob: '1990-01-01' }, /same/);
  await bad('mod_dob_yes', { nin: NIN, npc_no: 'LA428719360571924', old_dob: '1990-01-01', new_dob: '1991-02-03' }, /Upload the certificate/, { file: null });
  await bad('del_name', { nin: NIN, first: 'Ada', sur: 'Obi' }, /Self-service email is required/);
  await bad('nope', {}, /Choose a service/);
  assert.equal(await bal('ann@test.com'), 100000);
});
test('wrong PIN or password is refused; a good request charges the wallet, alerts the admin and tells the customer', async () => {
  const w = await call('ann', 'manual/submit', { variant: 'mod_name', f: NAMEF, opId: op(), pass: 'wrong-pass' }); assert.equal(w.ok, false); assert.equal(await bal('ann@test.com'), 100000);
  const id = op(), r = await call('ann', 'manual/submit', { variant: 'mod_name', f: NAMEF, opId: id, pass: 'secret123' });
  assert.equal(r.ok, true, JSON.stringify(r)); assert.match(r.ref, /^MD[A-Z0-9]{7}$/); assert.match(r.msg, /notify you/); assert.equal(await bal('ann@test.com'), 95000);
  const again = await call('ann', 'manual/submit', { variant: 'mod_name', f: NAMEF, opId: id, pass: 'secret123' }); assert.equal(again.ok, true); assert.equal(again.ref, r.ref); assert.equal(await bal('ann@test.com'), 95000, 'a double tap never charges twice');
  const open = await call('ann', 'manual/submit', { variant: 'mod_name', f: NAMEF, opId: op(), pass: 'secret123' }); assert.equal(open.ok, false); assert.match(open.msg, /already have an open request/);
  assert.equal((await db.q("SELECT count(*)::int n FROM manual_jobs WHERE uid=(SELECT id FROM users WHERE email='ann@test.com')"))[0].n, 1);
  assert.ok((await db.q("SELECT 1 FROM notifs n JOIN users u ON u.id=n.uid WHERE u.email='boss@test.com' AND n.title ILIKE '%New request%'")).length >= 1, 'the admin is alerted in the app');
  assert.ok((await db.q("SELECT 1 FROM notifs n JOIN users u ON u.id=n.uid WHERE u.email='ann@test.com' AND n.title='Request received'")).length === 1, 'the customer gets a confirmation');
  const mine = await get('ann', 'manual/mine'); assert.equal(mine.rows.length, 1); assert.equal(mine.rows[0].statusText, 'Received'); assert.equal(mine.rows[0].label, 'NIN modification - Update name');
  assert.equal((await db.q("SELECT amt,status FROM tx WHERE svc='NIN modification - Update name' ORDER BY id"))[0].amt, -5000);
});
test('a delinked request stores the NIMC login encrypted, never shows it to the customer, and the admin can open it', async () => {
  const f = { nin: '10987654321', first: 'Ada', sur: 'Obi', nimc_email: 'alias@example.com', nimc_pass: 'Sup3r-secret!' };
  const r = await call('bob', 'manual/consent', { ver: (await get('bob', 'manual/catalog')).consent.ver }); assert.equal(r.ok, true);
  const s = await call('bob', 'manual/submit', { variant: 'del_name', f, opId: op(), pass: 'secret123' }); assert.equal(s.ok, true, JSON.stringify(s));
  const row = (await db.q("SELECT secret,fields::text fj FROM manual_jobs WHERE ref=?", s.ref))[0];
  assert.ok(row.secret && !row.secret.includes('Sup3r') && !row.secret.includes('alias@'), 'encrypted at rest'); assert.ok(!row.fj.includes('Sup3r') && !row.fj.includes('alias@'), 'not in the plain fields');
  assert.ok(!JSON.stringify(await get('bob', 'manual/mine')).includes('Sup3r'));
  const id = (await db.q('SELECT id FROM manual_jobs WHERE ref=?', s.ref))[0].id;
  assert.equal((await get('bob', 'admin/manual/job?id=' + id)).status, 403); assert.equal((await call('bob', 'admin/manual/login', { id })).status, 403);
  const job = await get('admin', 'admin/manual/job?id=' + id); assert.equal(job.ok, true); assert.equal(job.job.hasLogin, true); assert.ok(job.job.rows.some(r => r.k === 'NIN' && r.v === '10987654321')); assert.ok(!JSON.stringify(job).includes('Sup3r'));
  const lg = await call('admin', 'admin/manual/login', { id }); assert.equal(lg.login.nimc_pass, 'Sup3r-secret!'); assert.equal(lg.login.nimc_email, 'alias@example.com');
  const d = await call('admin', 'admin/manual/update', { id, action: 'done', note: 'Done on our side.' }); assert.equal(d.ok, true);
  assert.equal((await db.q('SELECT secret FROM manual_jobs WHERE id=?', id))[0].secret, null, 'the login is deleted once finished');
  assert.equal((await call('admin', 'admin/manual/login', { id })).ok, false);
  assert.equal((await call('admin', 'admin/manual/update', { id, action: 'done' })).ok, false, 'cannot finish twice');
  const mine = (await get('bob', 'manual/mine')).rows[0]; assert.equal(mine.statusText, 'Completed'); assert.equal(mine.note, 'Done on our side.');
  assert.ok((await db.q("SELECT 1 FROM notifs n JOIN users u ON u.id=n.uid WHERE u.email='bob@test.com' AND n.title='Your request is completed'")).length === 1);
});
test('certificate upload is validated; "cannot complete" refunds exactly once and tells the customer why', async () => {
  const f = { nin: NIN, npc_no: 'LA428719360571924', old_dob: '1990-01-01', new_dob: '1992-03-04' };
  const badFile = await call('ann', 'manual/submit', { variant: 'mod_dob_yes', f, opId: op(), pass: 'secret123', file: { name: 'x.png', dataUrl: 'data:image/png;base64,AAAA' } }); assert.equal(badFile.ok, false);
  const before = await bal('ann@test.com');
  const s = await call('ann', 'manual/submit', { variant: 'mod_dob_yes', f, opId: op(), pass: 'secret123', file: { name: 'cert.png', dataUrl: png } }); assert.equal(s.ok, true, JSON.stringify(s)); assert.equal(await bal('ann@test.com'), before - 35000);
  const id = (await db.q('SELECT id FROM manual_jobs WHERE ref=?', s.ref))[0].id;
  const fr = await fetch(URL + '/api/admin/manual/file?id=' + id, { headers: hdr('admin') }); assert.equal(fr.status, 200); assert.equal(fr.headers.get('content-type'), 'image/png');
  assert.equal((await fetch(URL + '/api/admin/manual/file?id=' + id, { headers: hdr('ann') })).status, 403);
  assert.equal((await call('admin', 'admin/manual/update', { id, action: 'start' })).ok, true); assert.equal((await get('ann', 'manual/mine')).rows[0].statusText, 'In progress');
  assert.equal((await call('admin', 'admin/manual/update', { id, action: 'fail', note: '' })).ok, false, 'a reason is required');
  const f1 = await call('admin', 'admin/manual/update', { id, action: 'fail', note: 'The certificate number is not valid.' }); assert.equal(f1.ok, true); assert.equal(await bal('ann@test.com'), before);
  assert.equal((await call('admin', 'admin/manual/update', { id, action: 'fail', note: 'again please' })).ok, false); assert.equal(await bal('ann@test.com'), before, 'no second refund');
  assert.equal((await db.q('SELECT file_data FROM manual_jobs WHERE id=?', id))[0].file_data, null, 'the certificate file is deleted');
  const m = (await get('ann', 'manual/mine')).rows.find(r => r.ref === s.ref); assert.equal(m.statusText, 'Refunded'); assert.match(m.note, /not valid/);
});
test('not enough balance is refused; admin list, prices and the on/off switch work and respect roles', async () => {
  await db.x("UPDATE users SET bal=100 WHERE email='bob@test.com'");
  const poor = await call('bob', 'manual/submit', { variant: 'self_phone', f: { nin: '11111111111', phone: '08031234567' }, opId: op(), pass: 'secret123' }); assert.equal(poor.ok, false); assert.match(poor.msg, /Not enough balance/); assert.equal(await bal('bob@test.com'), 100);
  const l = await get('admin', 'admin/manual/list?status=open'); assert.equal(l.ok, true); assert.ok(l.rows.every(r => ['new', 'working'].includes(r.status))); assert.equal((await get('ann', 'admin/manual/list')).status, 403);
  const p = await get('admin', 'admin/manual/prices'); assert.equal(p.rows.length, 30); const rows = Object.fromEntries(p.rows.map(r => [r.key, { a: r.a, p: r.p, s: r.s, on: r.on }]));
  rows.mod_name = { a: 4000, p: 6500, s: 3000, on: true };
  assert.equal((await call('ann', 'admin/manual/prices', { rows })).status, 403);
  assert.equal((await call('admin', 'admin/manual/prices', { rows, eta: 'Most requests take about 24 hours.' })).ok, true);
  const price = async w => (await get(w, 'manual/catalog')).variants.find(v => v.key === 'mod_name').price;
  await db.x("UPDATE users SET agent_status='none' WHERE email='bob@test.com'"); assert.equal(await price('bob'), 6500, 'a customer pays the customer price');
  await db.x("UPDATE users SET agent_status='approved' WHERE email='bob@test.com'"); assert.equal(await price('bob'), 4000, 'an agent pays the agent price');
  await db.x("UPDATE users SET agent_status='staff' WHERE email='bob@test.com'"); assert.equal(await price('bob'), 3000, 'staff pay the staff price');
  rows.mod_name.on = false; await call('admin', 'admin/manual/prices', { rows }); assert.ok(!(await get('ann', 'manual/catalog')).variants.some(v => v.key === 'mod_name'));
  rows.mod_name.on = true; await call('admin', 'admin/manual/prices', { rows, on: false }); const off = await call('ann', 'manual/submit', { variant: 'mod_gender', f: { nin: '22222222222', gender: 'Male' }, opId: op(), pass: 'secret123' }); assert.equal(off.ok, false); assert.match(off.msg, /not available/);
  assert.equal((await call('admin', 'admin/manual/prices', { rows: { mod_name: { a: 0, p: 0 } } })).ok, false);
});

test('BVN modification: off until priced, needs the enrolment tick, and a wrong enrolment type keeps N2,000', async () => {
  assert.ok(!(await get('ann', 'manual/catalog')).variants.some(v => v.service === 'bvnmod'));
  const p = await get('admin', 'admin/manual/prices'); const rows = Object.fromEntries(p.rows.map(r => [r.key, { a: r.a, p: r.p, s: r.s, on: r.on }]));
  rows.bvn_name_agency = { a: 6000, p: 6000, s: 0, on: true };
  assert.equal((await call('admin', 'admin/manual/prices', { rows, on: true })).ok, true);
  const f = { bvn: '22212345678', nin: NIN, old_first: 'Ada', old_last: 'Obi', new_first: 'Ada', new_last: 'Eze' };
  const body = { variant: 'bvn_name_agency', f, pin: '1234', pass: 'secret123' };
  assert.equal((await call('ann', 'manual/submit', { ...body, opId: op() })).ok, false);
  const before = await bal('ann@test.com');
  const r = await call('ann', 'manual/submit', { ...body, enrolOk: true, fee: 2000, opId: op() }); assert.equal(r.ok, true, r.msg);
  assert.equal(await bal('ann@test.com'), before - 6000);
  const [job] = await db.q('SELECT id FROM manual_jobs WHERE ref=?', r.ref);
  assert.equal((await call('admin', 'admin/manual/update', { id: job.id, action: 'wrongtype' })).ok, true);
  assert.equal(await bal('ann@test.com'), before - 2000);
  assert.equal((await call('admin', 'admin/manual/update', { id: job.id, action: 'wrongtype' })).ok, false);
});

test('the admin sets the wrong-enrolment fee, and each job keeps the fee its customer agreed to', async () => {
  const p = await get('admin', 'admin/manual/prices'); const rows = Object.fromEntries(p.rows.map(r => [r.key, { a: r.a, p: r.p, s: r.s, on: r.on }]));
  const save = wrongFee => call('admin', 'admin/manual/prices', { rows, on: true, wrongFee });
  assert.equal((await save(-1)).ok, false); assert.equal((await save(500)).ok, true);
  assert.equal((await get('ann', 'manual/catalog')).wrongFee, 500);
  const f = { bvn: '22298765432', nin: NIN, old_first: 'Ada', old_last: 'Obi', new_first: 'Ada', new_last: 'Udo' };
  const body = { variant: 'bvn_name_agency', f, pin: '1234', pass: 'secret123', enrolOk: true };
  assert.equal((await call('ann', 'manual/submit', { ...body, fee: 2000, opId: op() })).ok, false);
  const before = await bal('ann@test.com');
  const r = await call('ann', 'manual/submit', { ...body, fee: 500, opId: op() }); assert.equal(r.ok, true, r.msg);
  await save(3000);
  const [job] = await db.q('SELECT id FROM manual_jobs WHERE ref=?', r.ref);
  assert.equal((await call('admin', 'admin/manual/update', { id: job.id, action: 'wrongtype' })).ok, true);
  assert.equal(await bal('ann@test.com'), before - 500);
});
