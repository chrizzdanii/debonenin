// Bulk agent invitations: upload a list, one tied one-time link per business, emails sent in batches. Run with: npm test
const test = require('node:test'), assert = require('node:assert'), H = require('./helpers');
if (H.skip) { test('database tests (skipped)', { skip: H.skip }, () => {}); return; }
const http = require('http'), fs = require('fs'), { spawn } = require('child_process'), path = require('path');
const PORT = 4700 + Math.floor(Math.random() * 100), MPORT = PORT + 150, URL = 'http://localhost:' + PORT;
let db, proc, mailSrv; const jar = {}, mails = [], seen500 = new Set();
const call = async (who, p, body) => {
  const r = await fetch(URL + '/api/' + p, { method: 'POST', headers: { 'Content-Type': 'application/json', cookie: jar[who] || '' }, body: JSON.stringify(body || {}) });
  const c = r.headers.get('set-cookie'); if (c) jar[who] = c.split(';')[0];
  return { status: r.status, ...(await r.json().catch(() => ({}))) };
};
const reg = (who, email, extra) => call(who, 'register', { name: who, email, pass: 'secret123', agree: true, phone: H.phone(), ...extra });
const csv = rows => 'data:text/csv;base64,' + Buffer.from('Business Name,Email Address\n' + rows.map(r => r.join(',')).join('\n')).toString('base64');
const preview = rows => call('admin', 'admin/bulkinvite/preview', { name: 'list.csv', dataUrl: csv(rows) });
const start = (rows, extra) => call('admin', 'admin/bulkinvite/start', { filename: 'list.csv', days: 14, rows: rows.map(([business, email]) => ({ business, email })), ...extra });
const drain = async batch => { let last; for (let i = 0; i < 20; i++) { last = await call('admin', 'admin/bulkinvite/send', { batch }); if (!last.ok || !last.remaining || !last.claimed) break; } return last; };
const to = e => mails.filter(m => m.to === e && /personal invitation/.test(m.subject)), inv = () => mails.filter(m => /personal invitation/.test(m.subject)); // sign-up welcome mails also pass through the fake provider
const tokenOf = m => /agent=([A-Za-z0-9_-]+)/.exec(m.html)[1];

test.before(async () => {
  db = await H.newDb({ autoApprove: false });
  mailSrv = http.createServer((req, res) => { let b = ''; req.on('data', d => b += d); req.on('end', () => {
    const j = JSON.parse(b), addr = j.to[0].email; res.setHeader('Content-Type', 'application/json');
    if (addr.startsWith('bad400')) { res.statusCode = 400; return res.end('{"message":"invalid recipient"}'); }
    if (addr.startsWith('flaky500') && !seen500.has(addr)) { seen500.add(addr); res.statusCode = 500; return res.end('{"message":"try later"}'); }
    mails.push({ to: addr, subject: j.subject, html: j.htmlContent, text: j.textContent, replyTo: j.replyTo && j.replyTo.email, headers: j.headers }); res.end('{}');
  }); });
  await new Promise(r => mailSrv.listen(MPORT, r));
  proc = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT, DATABASE_URL: db.url, ADMIN_EMAIL: 'boss@test.com', VP_API_KEY: 'test', VP_BASE: 'http://127.0.0.1:9/', PAYSTACK_SECRET: 'sk_test_x', BASE_URL: URL, BREVO_API_KEY: 'k', MAIL_FROM: 'DEBONE <hello@test.com>', MAIL_API_BASE: 'http://127.0.0.1:' + MPORT } });
  for (let i = 0; i < 120; i++) { try { if ((await fetch(URL + '/health')).ok) break; } catch {} await new Promise(r => setTimeout(r, 200)); }
  await reg('admin', 'boss@test.com'); await reg('cust', 'cust@test.com'); await reg('taken', 'taken@shop.com');
});
test.beforeEach(async () => { await db.x('DELETE FROM rate'); });
test.after(async () => { if (proc) proc.kill(); if (mailSrv) mailSrv.close(); if (db) await db.drop(); });

test('only the admin can use any of it', async () => {
  for (const p of ['preview', 'test', 'start', 'send', 'batches', 'list', 'resend', 'report']) assert.equal((await call('cust', 'admin/bulkinvite/' + p, { batch: 1, rows: [] })).status, 403, p);
  assert.equal((await call('nobody', 'admin/bulkinvite/batches', {})).status, 401);
});

test('the check step sorts every row and sends nothing', async () => {
  const r = await preview([['Alpha Cafe', 'alpha@shop.com'], ['Alpha Again', 'ALPHA@shop.com'], ['Beta Prints', 'beta@shop.com'], ['Broken', 'not-an-email'], ['Taken Ltd', 'taken@shop.com'], ['Typo', 'x@gmial.com']]);
  assert.equal(r.ok, true); assert.equal(r.mailReady, true);
  assert.deepEqual([r.counts.ok, r.counts.dup_in_file, r.counts.bad_email, r.counts.has_account], [2, 1, 2, 1]);
  assert.equal(inv().length, 0); assert.equal((await db.q('SELECT COUNT(*)::int n FROM agent_links WHERE email IS NOT NULL'))[0].n, 0);
  assert.match((await call('admin', 'admin/bulkinvite/preview', { dataUrl: 'data:text/csv;base64,' + Buffer.from('Name,Phone\nA,080').toString('base64') })).msg, /column of email addresses/);
  assert.equal((await call('admin', 'admin/bulkinvite/preview', { dataUrl: 'data:x;base64,' + fs.readFileSync(path.join(__dirname, 'fixtures', 'Debone_Verify_150_Business_Contacts.xlsx')).toString('base64') })).counts.ok, 150); // a real .xlsx upload
});

test('start saves one link per business and still sends nothing; send then emails each one its OWN link', async () => {
  const rows = [['Alpha Cafe', 'alpha@shop.com'], ['Beta Prints', 'beta@shop.com'], ['Gamma <b>Tech</b>', 'gamma@shop.com']];
  const s = await start([...rows, ['Alpha Again', 'alpha@shop.com'], ['Taken Ltd', 'taken@shop.com']]);
  assert.equal(s.ok, true); assert.equal(s.created, 3); assert.equal(inv().length, 0);
  const links = await db.q("SELECT token,email,business,send_status,batch_id,expires_at > now() + interval '13 days' AS long FROM agent_links WHERE batch_id=?", s.batch);
  assert.equal(links.length, 3); assert.equal(new Set(links.map(l => l.token)).size, 3); assert.ok(links.every(l => l.token.length >= 30 && l.send_status === 'queued' && l.long));
  const d = await drain(s.batch); assert.equal(d.ok, true); assert.equal(d.remaining, 0); assert.equal(d.counts.sent, 3);
  for (const [b, e] of rows) {
    const m = to(e); assert.equal(m.length, 1, e); const tok = tokenOf(m[0]);
    assert.equal((await db.q('SELECT email FROM agent_links WHERE token=?', tok))[0].email, e); // the link in the email belongs to that address
    assert.ok(m[0].text.includes(tok)); assert.equal(m[0].replyTo, 'boss@test.com'); assert.match(m[0].headers['List-Unsubscribe'], /unsubscribe\.html\?t=/);
    assert.match(m[0].subject, /your personal invitation to become a verified DEBONE agent/);
  }
  assert.ok(!to('gamma@shop.com')[0].html.includes('<b>Tech</b>')); // business names are escaped in the email
  assert.equal((await db.q("SELECT COUNT(*)::int n FROM mail_log WHERE status='sent' AND subject LIKE '%personal invitation%'"))[0].n >= 3, true);
  // asking for the same people again does nothing (no second link, no second email)
  const again = await start(rows); assert.equal(again.ok, false); assert.match(again.msg, /Nobody on that list can be invited/); assert.equal(inv().length, 3);
});

test('an invitation works only for the email it was sent to, and only once', async () => {
  const tok = tokenOf(to('alpha@shop.com')[0]);
  const chk = await call('x', 'agentlink/check', { token: tok }); assert.equal(chk.valid, true); assert.equal(chk.email, 'alpha@shop.com'); assert.equal(chk.business, 'Alpha Cafe');
  const wrong = await reg('w', 'someoneelse@shop.com', { agentToken: tok }); assert.equal(wrong.ok, false); assert.match(wrong.msg, /made for al\*\*\*@shop\.com/);
  assert.equal((await db.q('SELECT 1 FROM users WHERE email=?', 'someoneelse@shop.com')).length, 0); // no stray account
  assert.equal((await call('x', 'agentlink/check', { token: tok })).valid, true); // a wrong attempt does not use the link up
  const good = await reg('a', 'Alpha@Shop.com', { agentToken: tok }); assert.equal(good.ok, true);
  assert.equal((await db.q("SELECT agent_status FROM users WHERE email='alpha@shop.com'"))[0].agent_status, 'approved');
  assert.equal((await call('a', 'me')).user.agent, true);
  assert.equal((await reg('b', 'alpha@shop.com', { agentToken: tok })).ok, false);
  const b = await call('admin', 'admin/bulkinvite/batches', {}); assert.equal(b.rows[0].registered, 1);
  const l = await call('admin', 'admin/bulkinvite/list', { batch: b.rows[0].id }); assert.equal(l.rows.find(x => x.email === 'alpha@shop.com').state, 'registered');
});

test('plain agent links made one by one still work exactly as before', async () => {
  const t = (await call('admin', 'admin/agentlink/create', { note: 'Walk-in', days: 7 })).token;
  const c = await call('x', 'agentlink/check', { token: t }); assert.equal(c.valid, true); assert.equal(c.email, '');
  assert.equal((await reg('p', 'plain@anywhere.com', { agentToken: t })).ok, true);
});

test('a refused address fails at once, a temporary error is retried, and both can be sent again', async () => {
  const s = await start([['Bad Co', 'bad400@shop.com'], ['Flaky Co', 'flaky500@shop.com'], ['Fine Co', 'fine@shop.com']]); assert.equal(s.ok, true);
  const d = await drain(s.batch); assert.equal(d.counts.failed, 1); assert.equal(d.counts.sent, 1); assert.equal(d.counts.pending, 1); // the flaky one is waiting for its retry
  const st = email => db.q('SELECT send_status,send_attempts,send_error FROM agent_links WHERE email=?', email).then(r => r[0]);
  assert.equal((await st('bad400@shop.com')).send_status, 'failed'); assert.match((await st('bad400@shop.com')).send_error, /HTTP 400/);
  assert.equal((await st('flaky500@shop.com')).send_status, 'queued'); assert.equal((await st('flaky500@shop.com')).send_attempts, 1);
  assert.equal(to('flaky500@shop.com').length, 0);
  await db.x("UPDATE agent_links SET last_try = now() - interval '1 minute' WHERE email='flaky500@shop.com'"); // skip the cool-down
  assert.equal((await drain(s.batch)).counts.pending, 0); assert.equal(to('flaky500@shop.com').length, 1);
  const rs = await call('admin', 'admin/bulkinvite/resend', { batch: s.batch, scope: 'failed' }); assert.equal(rs.queued, 1);
  assert.equal((await drain(s.batch)).counts.failed, 1); // still refused: it fails again, nothing is lost or doubled
  const one = await call('admin', 'admin/bulkinvite/resend', { scope: 'one', token: tokenOf(to('fine@shop.com')[0]) }); assert.equal(one.ok, true);
  await drain(s.batch); assert.equal(to('fine@shop.com').length, 2); // a resend sends the same link again
  assert.equal(tokenOf(to('fine@shop.com')[0]), tokenOf(to('fine@shop.com')[1]));
});

test('a cancelled invitation is never emailed, and cannot be sent again', async () => {
  const s = await start([['Cancel Co', 'cancelme@shop.com']]), tok = (await db.q("SELECT token FROM agent_links WHERE email='cancelme@shop.com'"))[0].token;
  assert.equal((await call('admin', 'admin/agentlink/revoke', { token: tok })).ok, true);
  const d = await drain(s.batch); assert.equal(d.claimed, 0); assert.equal(to('cancelme@shop.com').length, 0); assert.equal(d.remaining, 0);
  assert.equal((await call('admin', 'admin/bulkinvite/resend', { scope: 'one', token: tok })).ok, false);
});

test('unsubscribing stops the invitation, needs no login and is remembered for future uploads', async () => {
  const s = await start([['Quiet Co', 'quiet@shop.com']]); await drain(s.batch); const tok = tokenOf(to('quiet@shop.com')[0]);
  assert.equal((await call('anon', 'agentinvite/optout', { token: 'x' })).ok, false);
  const o = await call('anon', 'agentinvite/optout', { token: tok }); assert.equal(o.ok, true); assert.equal(o.email, 'qu***@shop.com');
  assert.equal((await call('x', 'agentlink/check', { token: tok })).valid, false);
  assert.equal((await call('anon', 'agentinvite/optout', { token: tok })).ok, true); // pressing it twice is harmless
  const p = await preview([['Quiet Co', 'quiet@shop.com']]); assert.equal(p.counts.opted_out, 1); assert.equal((await start([['Quiet Co', 'quiet@shop.com']])).ok, false);
  const page = await fetch(URL + '/unsubscribe.html'); assert.equal(page.status, 200); assert.match(await page.text(), /Unsubscribe/);
});

test('the test email goes only to the admin; the report is a safe CSV; big lists are refused', async () => {
  const before = mails.length, t = await call('admin', 'admin/bulkinvite/test', { days: 10, business: 'Sample' }); assert.equal(t.ok, true);
  assert.equal(mails.length, before + 1); assert.equal(mails[mails.length - 1].to, 'boss@test.com'); assert.match(mails[mails.length - 1].subject, /^\[TEST\]/);
  const s = await start([['=SUM(1+1)', 'formula@shop.com']]); await drain(s.batch);
  const r = await call('admin', 'admin/bulkinvite/report', { batch: s.batch }); assert.equal(r.ok, true); assert.match(r.csv, /'=SUM\(1\+1\),formula@shop\.com,sent/); assert.match(r.csv, /^\uFEFFBusiness,Email,Status/);
  const huge = Array.from({ length: 501 }, (_, i) => ['B' + i, 'b' + i + '@shop.com']); assert.match((await start(huge)).msg, /at most 500/);
  assert.equal((await db.q("SELECT COUNT(*)::int n FROM admin_log WHERE action='bulk_agent_invites'"))[0].n >= 3, true); // every batch is in the audit log
});

test('150 businesses: all emailed in a handful of calls, each with a different link', async () => {
  const rows = Array.from({ length: 150 }, (_, i) => ['Business ' + i, 'biz' + i + '@bulk.com']), s = await start(rows); assert.equal(s.created, 150);
  let calls = 0, r; do { r = await call('admin', 'admin/bulkinvite/send', { batch: s.batch }); calls++; } while (r.remaining && calls < 40);
  assert.equal(r.counts.sent, 150); assert.ok(calls <= 14, 'calls: ' + calls);
  assert.equal(new Set(rows.map(([, e]) => tokenOf(to(e)[0]))).size, 150);
});
