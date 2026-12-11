// BVN retrieval by phone: charged on success, refunded when not found / name mismatch, pending tracked, repeat requests read free.
const test = require('node:test'), assert = require('node:assert'), H = require('./helpers');
if (H.skip) { test('database tests (skipped)', { skip: H.skip }, () => {}); return; }
let db;
const { spawn } = require('child_process'), http = require('http'), path = require('path');
const PORT = 4700 + Math.floor(Math.random() * 200), FAKE = PORT + 300, URL = 'http://localhost:' + PORT;
let proc, fake, cookie = '', seen = [];
const PDF = 'JVBERi0xLjQKJcfsj6IKJSVFT0Y=';
const DONE = (phone, extra = {}) => ({ success: true, message: 'BVN found.', data: { transaction_id: 'bvn_ret_ok', phone, first_name: 'Aisha', last_name: 'Bello', status: 'completed', bvn: '22212345678', bvns: ['22212345678'], amount_charged: '550.00', ...extra } });
const REPLY = {
  '08011111111': b => DONE('08011111111', b.slip_type ? { slip_type: b.slip_type, pdf_base64: PDF } : {}),
  '08022222222': () => ({ success: false, message: 'No BVN could be found for this phone number. You have been refunded.', data: { status: 'failed', reason: 'not_found', refunded: true } }),
  '08033333333': () => ({ success: false, message: 'Names do not match.', data: { status: 'failed', reason: 'name_mismatch', refunded: true } }),
  '08044444444': () => ({ success: true, message: 'Request received.', data: { transaction_id: 'bvn_ret_pend', status: 'pending' } }),
  '08055555555': () => ({ success: false, message: 'You already retrieved this number in the last 30 days.' }),
  '08066666666': () => ({ success: false, message: 'Insufficient wallet balance' }),
};
const STATUS = {
  'bvn_ret_pend': () => ({ success: true, data: { transaction_id: 'bvn_ret_pend', phone: '08044444444', status: 'completed', bvn: '22299999999', bvns: ['22299999999'], pdf_base64: PDF } }),
  '08055555555': () => ({ success: true, data: { transaction_id: 'bvn_ret_old', phone: '08055555555', status: 'completed', bvn: '22255555555', bvns: ['22255555555'], pdf_base64: PDF } }),
};
const call = async (p, body) => { const r = await fetch(URL + '/api/' + p, { method: 'POST', headers: { 'Content-Type': 'application/json', cookie }, body: JSON.stringify(body || {}) }); const c = r.headers.get('set-cookie'); if (c) cookie = c.split(';')[0]; return r.json(); };
const bal = async () => (await call('me')).user.bal;
const ret = (phone, extra = {}) => call('run', { service: 'bvn_retrieval', f: { phone, slip_type: 'premium', ...extra } });
test.before(async () => {
  db = await H.newDb();
  fake = http.createServer((req, res) => { let b = ''; req.on('data', d => b += d); req.on('end', () => { const j = JSON.parse(b || '{}'); seen.push({ url: req.url, body: j }); res.setHeader('Content-Type', 'application/json');
    const out = req.url.includes('bvn_retrieval_status') ? (STATUS[j.transaction_id] || STATUS[j.phone] || (() => ({ success: true, data: { status: 'pending' } })))() : (REPLY[j.phone] || (() => ({ status: 'error' })))(j); res.end(JSON.stringify(out)); }); }).listen(FAKE);
  proc = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT, DATABASE_URL: db.url, VP_BASE: 'http://127.0.0.1:' + FAKE + '/', PAYSTACK_SECRET: '', ADMIN_EMAIL: 'boss@test.com', BASE_URL: URL } });
  for (let i = 0; i < 120; i++) { try { if ((await fetch(URL + '/health')).ok) break; } catch {} await new Promise(r => setTimeout(r, 200)); }
  await call('register', { email: 'c@test.com', pass: 'secret123', agree: true, phone: H.phone() });
  await db.x('UPDATE users SET bal=5000');
});
test.after(async () => { proc.kill(); fake.close(); await db.drop(); });
const price = async () => (await call('me')).services.find(s => s.key === 'bvn_retrieval').price;

test('found: customer is charged, sees the BVN and gets the slip', async () => {
  const b = await bal(), p = await price(), r = await ret('08011111111'); assert.equal(r.ok, true); assert.equal(r.data.bvn, '22212345678'); assert.equal(r.data.first_name, 'Aisha'); assert.ok(r.pdf); assert.equal(await bal(), b - p);
  assert.equal(seen.find(x => x.body.phone === '08011111111').body.slip_type, 'premium');
});
test('no slip: slip_type is not sent', async () => {
  seen = []; const r = await ret('08011111111', { slip_type: 'none' }); assert.equal(r.ok, true); assert.equal(seen[0].body.slip_type, undefined);
});
test('not found is refunded in full', async () => {
  const b = await bal(), r = await ret('08022222222'); assert.equal(r.ok, false); assert.match(r.msg, /No BVN/); assert.equal(await bal(), b);
});
test('name mismatch is refunded; one name alone is rejected before any charge', async () => {
  const b = await bal(), r = await ret('08033333333', { first_name: 'A', last_name: 'B' }); assert.equal(r.ok, false); assert.match(r.msg, /do not match/); assert.equal(await bal(), b);
  const r2 = await ret('08011111111', { first_name: 'A' }); assert.equal(r2.ok, false); assert.equal(await bal(), b);
});
test('bad phone numbers are rejected before any charge', async () => {
  const b = await bal(); assert.equal((await ret('12345')).ok, false); assert.equal((await ret('01011111111')).ok, false); assert.equal(await bal(), b);
});
test('+234 numbers are accepted and sent as 11 digits', async () => {
  seen = []; const r = await ret('+2348011111111'); assert.equal(r.ok, true); assert.equal(seen[0].body.phone, '08011111111');
});
test('pending: charged and tracked, completes later for free', async () => {
  const b = await bal(), p = await price(), r = await ret('08044444444'); assert.equal(r.submitted, true); assert.equal(await bal(), b - p);
  const list = await call('reqs'); const row = list.rows.find(x => /BVN/.test(x.label)); assert.ok(row);
  const c = await call('req/check', { id: row.id }); assert.equal(c.status, 'completed'); assert.equal(c.data.bvn, '22299999999'); assert.ok(c.pdf); assert.equal(await bal(), b - p);
});
test('already retrieved in last 30 days: result is read from the free status endpoint', async () => {
  const b = await bal(), p = await price(), r = await ret('08055555555'); assert.equal(r.ok, true); assert.equal(r.data.bvn, '22255555555'); assert.equal(await bal(), b - p);
});
test('provider wallet low: customer refunded and told to try later', async () => {
  const b = await bal(), r = await ret('08066666666'); assert.equal(r.ok, false); assert.match(r.msg, /temporarily unavailable/); assert.equal(await bal(), b);
});
test('customer price is above the provider price of 550', async () => {
  const me = await call('me'); assert.ok(me.services.find(s => s.key === 'bvn_retrieval').price > 550);
});
