/* Admin only: remind people who started a payment and never paid, and give a one-time wallet bonus. Nothing here runs by itself. */
'use strict';
const Mailer = require('./mailer.js'), crypto = require('crypto'), { inMailHours } = require('./auto.js');
module.exports = ({ app, E, q, all, run, tx, adm, wrap, limit, audit, getSet, setSet, lockKey, getLock, freeLock, settle, unsubTok }) => {
  const mail = Mailer.create(E, (to, subject, status, err) => run('INSERT INTO mail_log(to_email,subject,status,err) VALUES(?,?,?,?)', to, subject, status, String(err || '').slice(0, 300)));
  const BONUS = 100, SVC = 'Bonus credit', WEEK = 7 * 864e5, BATCH = 8;
  const site = req => (E.BASE_URL || (req ? req.protocol + '://' + req.get('host') : 'https://debonedigital.com')).replace(/\/$/, '');
  const load = async k => JSON.parse((await getSet(k)) || '{}');
  const stopped = async () => new Set((await all('SELECT email FROM agent_invite_optouts').catch(() => [])).map(r => r.email));
  /* the same branded design (logo, button) as the site's other emails */
  const send = async (req, to, subject, { title, intro, lines = [], label, path }) => {
    const u = await q('SELECT id,name FROM users WHERE lower(email)=?', to.toLowerCase());
    const first = mail.esc(String((u && u.name) || '').split(' ')[0] || 'there'), un = u && unsubTok ? site(req) + '/api/unsub?u=' + u.id + '&t=' + unsubTok(u.id) : '';
    const m = mail.layout({ title, intro: 'Hello ' + first + ', ' + intro, lines, button: { label, url: site(req) + '/app' + path },
      note: un ? '<a href="' + mail.esc(un) + '">Stop these reminders</a>. We will still send important account and payment emails.' : 'To stop these emails, reply with the word STOP.' });
    return mail.send({ to, subject, html: m.html, text: m.text, replyTo: E.ADMIN_EMAIL || undefined });
  };
  const badAddress = r => r.skipped || /HTTP 400|HTTP 422/.test(String(r.err));
  const locked = (name, fn) => wrap(async (req, res) => {
    const k = lockKey(name); if (!(await getLock(k))) return res.json({ ok: false, msg: 'Still working. Wait a moment.' });
    try { await fn(req, res); } finally { await freeLock(k); }
  });

  // every unfinished payment, however old, with no successful payment after it. Two emails at most for the same attempt, 7 days apart.
  const unpaid = async () => {
    const rows = await all(`SELECT u.id,u.email,MAX(a.at) last FROM users u JOIN (
      SELECT p.uid,p.at FROM pay p WHERE p.status='pending' AND NOT EXISTS (SELECT 1 FROM pay d WHERE d.uid=p.uid AND d.status='paid' AND d.at >= p.at)
      UNION ALL SELECT t.uid,t.at FROM transfers t WHERE t.status='awaiting_transfer' AND NOT EXISTS (SELECT 1 FROM tx d WHERE d.uid=t.uid AND d.status='credited' AND d.svc LIKE 'Wallet funding%' AND d.at >= t.at)
    ) a ON a.uid=u.id WHERE u.active=1 AND a.at < now() - interval '30 minutes' GROUP BY u.id,u.email ORDER BY u.id`);
    const followed = new Set((await all("SELECT k,v FROM settings WHERE k LIKE 'payf:%'")).filter(x => Date.now() - JSON.parse(x.v).at < 2 * WEEK).map(x => x.k));
    const out = await stopped(), sent = await load('unpaid_sent'), no = new Set((await all("SELECT k FROM settings WHERE k LIKE 'nomail:%' AND v<>''")).map(x => x.k));
    return rows.filter(r => {
      if (followed.has('payf:' + r.id) || no.has('nomail:' + r.id) || out.has(r.email.toLowerCase()) || /@deleted\.invalid$/.test(r.email)) return false;
      const was = typeof sent[r.id] === 'number' ? { t: sent[r.id], n: 1 } : sent[r.id];
      if (!was || new Date(r.last).getTime() > was.t) return !was || Date.now() - was.t >= 864e5; // a new attempt: at most one email a day
      return was.n < 2 && Date.now() - was.t >= WEEK;
    });
  };
  const remind = async (req, max, olderOnly) => {
    let n = 0; const t0 = Date.now();
    for (const u of (await unpaid()).filter(u => !olderOnly || Date.now() - new Date(u.last).getTime() > 30 * 864e5).slice(0, max)) {
      if (Date.now() - t0 > 20000) break; // the next run carries on
      // ask Paystack first, so nobody who really paid is told that they did not
      if (E.PAYSTACK_SECRET) for (const p of await all("SELECT ref FROM pay WHERE uid=? AND status='pending' ORDER BY at DESC LIMIT 3", u.id)) await settle(p.ref).catch(() => {});
      if (!(await unpaid()).some(x => x.id === u.id)) continue;
      const r = await send(req, u.email, 'Your payment was not completed', { title: 'Your payment was not completed', intro: 'you started adding money to your DEBONE wallet, but we have not received it.', lines: ['You can try again any time.', 'If money already left your bank, please do not pay twice. Reply to this email with your payment reference.'], label: 'Fund my wallet', path: '#/deposit' });
      if (!r.ok && !badAddress(r)) return { sent: n, error: String(r.err || '').slice(0, 160) };
      const sent = await load('unpaid_sent'), was = typeof sent[u.id] === 'number' ? { t: sent[u.id], n: 1 } : sent[u.id];
      sent[u.id] = { t: Date.now(), n: was && new Date(u.last).getTime() <= was.t ? was.n + 1 : 1 };
      await setSet('unpaid_sent', JSON.stringify(sent)); if (r.ok) n++;
    }
    return { sent: n };
  };
  /* called by the scheduled job */
  const auto = async req => {
    if (!mail.ready() || !inMailHours(E) || (await getSet('unpaid_auto')) === '0') return 0;
    const k = lockKey('unpaid'); if (!(await getLock(k))) return 0;
    try { const r = await remind(req, 60, true); if (r.sent || r.error) await audit('system', 'unpaid_reminders', r.sent + ' sent' + (r.error ? '; stopped: ' + r.error : '')); return r.sent; } finally { await freeLock(k); }
  };
  app.post('/api/admin/unpaid/get', adm, wrap(async (req, res) => res.json({ ok: true, count: (await unpaid()).length, mailReady: mail.ready(), auto: (await getSet('unpaid_auto')) !== '0', cron: !!E.CRON_SECRET })));
  app.post('/api/admin/unpaid/auto', adm, wrap(async (req, res) => { await setSet('unpaid_auto', req.body.on ? '1' : '0'); res.json({ ok: true }); }));
  app.post('/api/admin/unpaid/send', adm, limit('unpaid', 300, 60 * 60e3), locked('unpaid', async (req, res) => {
    if (!mail.ready()) return res.json({ ok: false, msg: 'No email service is set up yet.' });
    const r = await remind(req, BATCH);
    if (r.error) return res.json({ ok: false, msg: 'Sending paused. ' + r.error });
    res.json({ ok: true, sent: r.sent, left: (await unpaid()).length });
  }));

  /* one bonus per person: email (Gmail dots and +tags ignored), phone, and for new sign-ups the device and network */
  const md5 = v => crypto.createHash('md5').update(v).digest('hex');
  const emailKey = e => { let [a, d] = String(e).toLowerCase().split('@'); a = a.split('+')[0]; if (d === 'gmail.com' || d === 'googlemail.com') { a = a.replace(/\./g, ''); d = 'gmail.com'; } return a + '@' + d; };
  const THROWAWAY = /@(mailinator|guerrillamail|10minutemail|tempmail|temp-mail|yopmail|trashmail|sharklasers|getnada|maildrop|dispostable|throwawaymail)\./i;
  const ready = async () => { try { await q('SELECT 1 x FROM bonus_claims LIMIT 1'); return true; } catch { return false; } };
  const signupOn = async () => (await getSet('bonus_signup')) !== '0';
  const give = async (uid, email, phone, device = null, ip = null) => {
    if (THROWAWAY.test(email)) return false;
    return tx(async X => {
      if (device && (await X.q('SELECT 1 x FROM bonus_claims WHERE device=?', device))) return false;
      if (ip && (await X.q("SELECT COUNT(*) n FROM bonus_claims WHERE ip=? AND at > now() - interval '30 days'", ip)).n >= 3) return false;
      if (!(await X.run('INSERT INTO bonus_claims(uid,email_key,phone_key,device,ip) VALUES(?,?,?,?,?) ON CONFLICT DO NOTHING RETURNING uid', uid, md5(emailKey(email)), phone ? md5(phone) : null, device, ip)).changes) return false;
      await X.run('INSERT INTO tx(uid,svc,amt,status) VALUES(?,?,?,?)', uid, SVC, BONUS, 'credited'); // written directly: the usual funding email would show the amount
      await X.run('UPDATE users SET bal=bal+? WHERE id=?', BONUS, uid);
      await X.run('INSERT INTO notifs(uid,kind,title,body,link) VALUES(?,?,?,?,?)', uid, 'wallet', 'Bonus added', '₦' + BONUS + ' bonus was added to your wallet. Use it on services; it cannot be sent to another person.', '#/transactions');
      return true;
    });
  };
  /* never stops a sign-up: a person who does not qualify simply gets no bonus */
  const signup = async (req, res, uid, email, phone) => {
    try {
      if (!(await ready()) || !(await signupOn())) return;
      const old = (String(req.headers.cookie || '').match(/(?:^|; )dvd=([0-9a-f]{32})/) || [])[1], device = old || crypto.randomBytes(16).toString('hex');
      if (!old) res.append('Set-Cookie', 'dvd=' + device + '; Max-Age=31536000; Path=/; HttpOnly; SameSite=Lax' + (req.secure ? '; Secure' : ''));
      if (await give(uid, email, phone, device, req.ip) && mail.ready()) await send(req, email, 'You have received a bonus', { title: 'Welcome, your bonus is ready', intro: 'welcome to DEBONE. We have added a bonus to your wallet.', lines: ['Log in to see your balance.'], label: 'See my balance', path: '#/wallet' });
    } catch (e) { console.error('signup bonus', e.message); }
  };
  /* how much of the bonus is still unspent: that part cannot be sent to anyone */
  const lock = async (uid, X = { q }) => {
    const r = await X.q("SELECT COALESCE(SUM(amt),0) n, COUNT(*) c FROM tx WHERE uid=? AND id > (SELECT MIN(id) FROM tx WHERE uid=? AND svc=?) AND svc NOT LIKE 'Wallet funding%' AND svc NOT LIKE 'Transfer %'", uid, uid, SVC);
    if (!(await X.q('SELECT 1 x FROM tx WHERE uid=? AND svc=?', uid, SVC))) return 0;
    return Math.max(0, Math.min(BONUS, BONUS + Number(r.n)));
  };
  /* data, airtime and bills work like cash, so the bonus opens for them only after the person has added their own money once */
  const cashLock = async uid => (await q("SELECT 1 x FROM tx WHERE uid=? AND amt>0 AND status='credited' AND svc LIKE 'Wallet funding%' LIMIT 1", uid)) ? 0 : lock(uid);
  const due = () => all("SELECT id,email,phone FROM users u WHERE active=1 AND email<>? AND NOT EXISTS (SELECT 1 FROM tx t WHERE t.uid=u.id AND t.svc=?) ORDER BY id", String(E.ADMIN_EMAIL || '').toLowerCase(), SVC);
  app.post('/api/admin/bonus/signup', adm, wrap(async (req, res) => { await setSet('bonus_signup', req.body.on ? '1' : '0'); await audit(req.user.email, 'bonus_signup', req.body.on ? 'on' : 'off'); res.json({ ok: true }); }));
  const queue = async () => JSON.parse((await getSet('bonus_mailq')) || '[]');
  app.post('/api/admin/bonus/get', adm, wrap(async (req, res) => { const ok = await ready(), n = (await due()).length; res.json({ ok: true, ready: ok, signup: await signupOn(), count: n, total: n * BONUS, emails: (await queue()).length }); }));
  app.post('/api/admin/bonus/give', adm, locked('bonus', async (req, res) => {
    if (!(await ready())) return res.json({ ok: false, msg: 'First run supabase/17-bonus.sql in Supabase.' });
    const done = [];
    for (const u of await due()) if (await give(u.id, u.email, u.phone)) done.push(u.id);
    if (!done.length) return res.json({ ok: false, msg: 'Nobody else qualifies for the bonus.' });
    await setSet('bonus_mailq', JSON.stringify([...new Set([...(await queue()), ...done])]));
    await audit(req.user.email, 'bonus_given', '₦' + BONUS + ' to ' + done.length + ' users');
    res.json({ ok: true, msg: done.length + ' wallets credited.' });
  }));
  const tellBonus = async (req, max) => {
    const ids = await queue(), out = await stopped();
    for (let i = 0; i < max && ids.length; i++) {
      const u = await q('SELECT email FROM users WHERE id=? AND active=1', ids[0]);
      if (u && !out.has(u.email.toLowerCase())) {
        const r = await send(req, u.email, 'You have received a bonus', { title: 'A bonus is in your wallet', intro: 'we have added a bonus to your DEBONE wallet.', lines: ['Log in to see your new balance.'], label: 'See my balance', path: '#/wallet' });
        if (!r.ok && !badAddress(r)) return { left: ids.length, error: true };
      }
      ids.shift(); await setSet('bonus_mailq', JSON.stringify(ids));
    }
    return { left: ids.length };
  };
  app.post('/api/admin/bonus/mail', adm, limit('bonusmail', 600, 60 * 60e3), locked('bonus', async (req, res) => {
    if (!mail.ready()) return res.json({ ok: false, msg: 'No email service is set up yet.' });
    const r = await tellBonus(req, BATCH);
    res.json(r.error ? { ok: false, msg: 'Sending paused (daily email limit?). It continues with the next scheduled run.', left: r.left } : { ok: true, left: r.left });
  }));
  const autoBonusMail = async () => {
    if (!mail.ready() || !inMailHours(E)) return;
    const k = lockKey('bonus'); if (!(await getLock(k))) return;
    try { await tellBonus(undefined, 30); } finally { await freeLock(k); }
  };
  return { signup, lock, cashLock, auto, autoBonusMail };
};
