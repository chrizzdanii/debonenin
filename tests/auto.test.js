// Automation: document-review rules, sending hours, payment follow-up and the answer link, automatic agent approval.
const test = require('node:test'), assert = require('node:assert/strict');
const { skip, newDb, phone } = require('./helpers');
const { checkFile, inMailHours } = require('../auto.js');
// a JPEG header that says w x h, padded to a realistic size
const jpg = (w, h, bytes = 20000) => { const b = Buffer.alloc(bytes, 7); Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, h >> 8, h & 255, w >> 8, w & 255]).copy(b); return b; };

test('file checks: a clear upload passes, a tiny one is refused', () => {
  assert.equal(checkFile(jpg(1200, 800), 'image/jpeg').verdict, 'approve');
  assert.equal(checkFile(jpg(120, 90), 'image/jpeg').verdict, 'reject');
  assert.equal(checkFile(jpg(1200, 800, 500), 'image/jpeg').verdict, 'reject');
});
test('emails that are not urgent only go out in Nigerian working hours', () => {
  const E = { MAIL_HOURS: '9-18' };
  assert.equal(inMailHours(E, new Date('2026-12-28T03:00:00Z')), false); // Monday 4am
  assert.equal(inMailHours(E, new Date('2026-12-28T09:00:00Z')), true); // Monday 10am
  assert.equal(inMailHours(E, new Date('2026-12-28T17:30:00Z')), false); // Monday 6.30pm
  assert.equal(inMailHours(E, new Date('2026-12-27T09:00:00Z')), false); // Sunday
});

test('end to end: automatic approval, payment follow-up and the answer link', { skip }, async () => {
  const db = await newDb({ autoApprove: false });
  Object.assign(process.env, { DATABASE_URL: db.url, ADMIN_EMAIL: 'boss@x.com', MAIL_TRANSPORT: 'test', CRON_SECRET: 'cron-secret', SESSION_SECRET: 's'.repeat(40), BASE_URL: 'http://localhost', PAYSTACK_SECRET: '' });
  const app = require('../server.js'), { outbox } = require('../mailer.js'), server = app.listen(0), base = 'http://127.0.0.1:' + server.address().port;
  const post = async (p, body) => { const r = await fetch(base + '/api/' + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return r.json(); };
  const cron = () => fetch(base + '/api/cron/jobs', { headers: { authorization: 'Bearer cron-secret' } }).then(r => r.json());
  try {
    const doc = 'data:image/jpeg;base64,' + jpg(1200, 800).toString('base64');
    const r = await post('register', { name: 'John Bello', email: 'john@x.com', pass: 'password123', phone: phone(), agree: true, accountType: 'agent', business: 'Bello Digital Centre', address: '12 Market Road', state: 'Edo', dataUrl: doc, docName: 'id.jpg', agentAgree: true });
    assert.equal(r.agentStatus, 'approved', JSON.stringify(r));
    const [u] = await db.q('SELECT id,agent_status FROM users WHERE email=?', 'john@x.com');
    assert.equal(u.agent_status, 'approved');
    assert.ok(outbox.some(m => m.to === 'john@x.com' && /approved/i.test(m.subject)));

    await db.x("INSERT INTO pay(ref,uid,amt,charged,status,at) VALUES('P1',?,5000,5000,'pending',now() - interval '3 hour')", u.id);
    const out = await cron();
    assert.equal(out.followUps, 1, JSON.stringify(out));
    const mail = outbox.find(m => m.to === 'john@x.com' && /not completed/.test(m.subject));
    assert.ok(mail);
    assert.equal((await cron()).followUps, 0, 'asked only once');

    const link = new URL(/http:\/\/localhost\/why\?[^\s"<]+/.exec(mail.text + mail.html)[0].replace(/&amp;/g, '&'));
    const a = Object.fromEntries(link.searchParams);
    assert.equal((await post('payfollow/reason', { ...a, t: 'x'.repeat(32), reason: 'later' })).ok, false);
    assert.equal((await post('payfollow/reason', { ...a, reason: 'problem', note: 'card declined' })).ok, true);
    assert.ok(outbox.some(m => m.to === 'boss@x.com' && /Unfinished payment/.test(m.subject)));

    const jar = await fetch(base + '/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'john@x.com', pass: 'password123' }) });
    const as = async (p, body) => (await fetch(base + '/api/' + p, { method: 'POST', headers: { 'Content-Type': 'application/json', cookie: jar.headers.get('set-cookie').split(';')[0] }, body: JSON.stringify(body) })).json();
    const days = (await as('book/info', {})).days, open = days.find(d => !d.holiday);
    const b = await as('book/submit', { kind: 'office', who: 'self', name: 'John Bello', phone: '08031234567', people: 1, day: open.day, slot: open.slots[0].slot });
    assert.equal(b.ok, true, b.msg);
    assert.equal((await db.q('SELECT status FROM enrol_bookings WHERE ref=?', b.ref))[0].status, 'confirmed');
  } finally { server.close(); await db.drop(); }
});
