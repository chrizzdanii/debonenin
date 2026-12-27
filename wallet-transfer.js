/* DEBONE Digital Hub - wallet-to-wallet transfers ("Send money"): one user sends naira from their wallet to another user,
   found by the other person's email address (Gmail or any other) or their phone number.
   Needs supabase/5-wallet-transfers.sql. Until that is run the feature answers "being set up" and the rest of the site is untouched.

   Safety rules built in:
   - the sender must confirm with their 4-digit transfer PIN (or their password until they set one), and their authenticator code if two-step login is on;
   - the admin can block one user from sending, stop staff from sending, keep new accounts on a lower daily limit, and reverse a wrong transfer;
   - money moves in ONE database transaction: both wallets are locked, the sender is debited and the receiver credited together, or nothing happens;
   - every send carries a one-time operation id, so a double tap, a slow network or a retry can never send twice;
   - the sender's wallet can never go below zero, and a sender can never send to themselves or to a suspended or deleted account;
   - per-transfer and per-day limits (the admin can change them or switch the feature off);
   - the recipient's full name is shown before sending so the sender can confirm it is the right person (their email stays partly hidden), and look-ups are rate-limited. */
'use strict';
const crypto = require('crypto');
const Mailer = require('./mailer');

module.exports = function mountTransfers(ctx) {
  const { app, E, q, all, run, tx, auth, adm, wrap, limit, hit, audit, setSet, bcrypt, totpCheck, normPhone, proGate, PRO, bonusLock } = ctx;
  const esc = Mailer.esc, N = n => '₦' + Number(n || 0).toLocaleString('en-NG');
  const MIN = 100, DEF = { max: 200000, daily: 500000, newDaily: 50000 }, NEW_DAYS = 7, MAX_MAX = 1000000, MAX_DAILY = 5000000;
  const NO_ACCOUNT = 'No active account was found with those details. Check the email address or phone number and try again.';

  /* ---------- is the database ready, and is the feature switched on ---------- */
  let OK = false, checkedAt = 0;
  const check = async () => { try { await q('SELECT reversed_at FROM wallet_transfers LIMIT 1'); await q('SELECT 1 x FROM p2p_blocked LIMIT 1'); await q('SELECT 1 x FROM user_pin LIMIT 1'); OK = true; } catch { OK = false; } checkedAt = Date.now(); return OK; };
  const ready = async () => OK || (Date.now() - checkedAt > 30000 && (await check()));
  const need = wrap(async (req, res, next) => (await ready()) ? next() : res.json({ ok: false, off: true, msg: 'Sending money to other users is being set up. Please try again later.' }));
  async function cfg() {
    const c = Object.fromEntries((await all("SELECT k,v FROM settings WHERE k IN ('p2p_on','p2p_max','p2p_daily','p2p_staff','p2p_new_daily')")).map(r => [r.k, r.v]));
    const n = (v, d, hi) => { const x = Math.floor(Number(v)); return Number.isFinite(x) && x >= MIN && x <= hi ? x : d; };
    const max = n(c.p2p_max, DEF.max, MAX_MAX);
    const daily = Math.max(n(c.p2p_daily, DEF.daily, MAX_DAILY), max);
    return { on: c.p2p_on !== '0', max, daily, staff: c.p2p_staff !== '0', newDaily: Math.min(n(c.p2p_new_daily, DEF.newDaily, MAX_DAILY), daily) };
  }
  const soon = p => Promise.race([p, new Promise(r => setTimeout(() => r({ ok: false, slow: true }), 4000))]); // an email never holds up a customer for more than 4 seconds

  /* ---------- how people are shown to each other ---------- */
  const maskEmail = e => { const [a, b] = String(e || '').split('@'); return a.slice(0, 2) + '***@' + (b || ''); };
  const fullName = u => String(u.name || '').trim() || maskEmail(u.email);
  const person = u => ({ name: fullName(u), hint: maskEmail(u.email) });

  async function findUser(raw, X = { q }) {
    const s = String(raw || '').trim().toLowerCase();
    if (!s) return { err: 'Enter the recipient’s email address or phone number.' };
    let u;
    if (s.includes('@')) {
      if (s.length > 120 || !/^\S+@\S+\.\S+$/.test(s)) return { err: 'Enter a valid email address.' };
      u = await X.q('SELECT id,name,email,phone,active FROM users WHERE email=?', s);
    } else {
      const ph = normPhone(s); if (!ph) return { err: 'Enter a valid email address or an 11-digit Nigerian phone number, like 08012345678.' };
      u = await X.q('SELECT id,name,email,phone,active FROM users WHERE phone=?', ph);
    }
    return u && u.active ? { u } : { err: NO_ACCOUNT };
  }
  const spentToday = (X, id) => X.q("SELECT COALESCE(SUM(amt),0) n FROM wallet_transfers WHERE from_uid=? AND reversed_at IS NULL AND at > now() - interval '24 hours'", id).then(r => r.n);

  /* what this person may send today: a new account (younger than 7 days) has a lower daily limit */
  const young = async (X, id) => { const r = await X.q("SELECT (created > now() - make_interval(days => ?)) y FROM users WHERE id=?", NEW_DAYS, id); return !!(r && r.y); };
  const dailyFor = async (X, id, c) => (await young(X, id)) ? c.newDaily : c.daily;
  const blocked = async (X, id) => !!(await X.q('SELECT 1 x FROM p2p_blocked WHERE uid=?', id));
  const mayNot = async (me, c) => { // why this person cannot send at all, or ''
    if (me.staff && !c.staff) return 'Sending money is not available on staff accounts. Please contact the admin.';
    if (await blocked({ q }, me.id)) return 'Sending money is switched off for your account. Please contact support.';
    return '';
  };
  const hasPin = async id => !!(await q('SELECT 1 x FROM user_pin WHERE uid=?', id));
  const weakPin = p => /^(\d)\1{3}$/.test(p) || ['0123', '1234', '2345', '3456', '4567', '5678', '6789', '9876', '8765', '7654', '6543', '5432', '4321', '3210'].includes(p);

  /* ---------- the sender's screen: limits, recent recipients ---------- */
  app.post('/api/p2p/info', auth, wrap(async (req, res) => {
    if (!(await ready())) return res.json({ ok: true, ready: false });
    const c = await cfg(), used = await spentToday({ q }, req.user.id), dly = await dailyFor({ q }, req.user.id, c), why = await mayNot(req.user, c);
    const recent = await all(`SELECT u.name,u.email FROM (SELECT to_uid, MAX(id) mid FROM wallet_transfers WHERE from_uid=? GROUP BY to_uid ORDER BY mid DESC LIMIT 6) t
      JOIN users u ON u.id=t.to_uid WHERE u.active=1 ORDER BY t.mid DESC`, req.user.id);
    res.json({ ok: true, ready: true, on: c.on, min: MIN, max: c.max, daily: dly, newAccount: dly < c.daily, left: Math.max(0, dly - used), twofa: !!req.user.totp_on, pin: await hasPin(req.user.id), blockedMsg: why,
      recent: recent.map(u => ({ ...person(u), to: u.email })) });
  }));

  /* ---------- step 1: who am I sending to? (shows a partly hidden name so the sender can check it is the right person) ---------- */
  app.post('/api/p2p/lookup', auth, limit('p2plk', 20, 10 * 60e3), need, wrap(async (req, res) => {
    const c0 = await cfg(); if (!c0.on) return res.json({ ok: false, msg: 'Sending money to other users is switched off right now.' });
    const why = await mayNot(req.user, c0); if (why) return res.json({ ok: false, msg: why });
    const f = await findUser(req.body.to); if (f.err) return res.json({ ok: false, msg: f.err });
    if (f.u.id === req.user.id) return res.json({ ok: false, msg: 'You cannot send money to yourself.' });
    res.json({ ok: true, recipient: { ...person(f.u), via: String(req.body.to || '').includes('@') ? 'email' : 'phone' } });
  }));

  /* ---------- step 2: send ---------- */
  const badKey = id => 'p2pbad:' + id, BAD_MAX = 5, BAD_WIN = 15 * 60e3;
  const badCount = async id => { const r = await q('SELECT n FROM rate WHERE k=? AND win=?', badKey(id), Math.floor(Date.now() / BAD_WIN)); return r ? r.n : 0; };
  /* checks PIN-or-password and the authenticator code. Returns null when all is right, or { body, status } to send back. Wrong tries are counted: 5 in 15 minutes locks sending for 15 minutes. */
  async function verify(uid, b) {
    if ((await badCount(uid)) >= BAD_MAX) return { status: 429, body: { ok: false, msg: 'Too many wrong attempts. Please wait 15 minutes, then try again.' } };
    const u = await q('SELECT pass,totp_on,totp_secret,totp_last FROM users WHERE id=?', uid), pn = await q('SELECT hash FROM user_pin WHERE uid=?', uid);
    const bad = async body => { await hit(badKey(uid), 999, BAD_WIN); return { body }; };
    if (pn) {
      if (typeof b.pin !== 'string' || !/^\d{4}$/.test(b.pin) || !(await bcrypt.compare(b.pin, pn.hash))) return bad({ ok: false, wrongPin: true, msg: 'Your transfer PIN is wrong.' });
    } else if (typeof b.pass !== 'string' || !b.pass || !(await bcrypt.compare(b.pass, u.pass))) return bad({ ok: false, wrongPass: true, msg: 'Your password is wrong. Enter the password you use to sign in.' });
    if (u.totp_on) {
      const code = String(b.code || '').replace(/\s/g, '');
      if (!code) return { body: { ok: false, needCode: true, msg: 'Enter the 6-digit code from your authenticator app.' } };
      const st = totpCheck(u.totp_secret, code, u.totp_last);
      if (!st) return bad({ ok: false, needCode: true, msg: 'That code is wrong or has expired. Try the next code.' });
      if (!(await run('UPDATE users SET totp_last=? WHERE id=? AND totp_last<?', st, uid, st)).changes) return { body: { ok: false, needCode: true, msg: 'That code was just used. Wait for the next code.' } }; // a code works once, even if two sends arrive together
    }
    return null;
  }
  const view = (t, to) => ({ ref: t.ref, amount: t.amt, note: t.note || '', at: t.at, to });
  app.post('/api/p2p/send', auth, proGate, limit('p2psend', 15, 10 * 60e3), need, wrap(async (req, res) => {
    const c = await cfg(); if (!c.on) return res.json({ ok: false, msg: 'Sending money to other users is switched off right now.' });
    const me = req.user, amt = Number(req.body.amount), op = String(req.body.opId || '').replace(/[^A-Za-z0-9-]/g, '').slice(0, 40);
    const note = String(req.body.note || '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
    if (op.length < 8) return res.json({ ok: false, msg: 'Please refresh the page and try again.' });
    if (!Number.isInteger(amt) || amt < MIN || amt > c.max) return res.json({ ok: false, msg: 'Enter a whole amount from ' + N(MIN) + ' to ' + N(c.max) + '.' });

    // this exact send was already done (double tap, slow network, retry): report it, move nothing
    const done = await q('SELECT t.*,u.name,u.email FROM wallet_transfers t JOIN users u ON u.id=t.to_uid WHERE t.from_uid=? AND t.op=?', me.id, op);
    if (done) return res.json({ ok: true, repeat: true, msg: 'This transfer was already completed. Nothing more was taken.', transfer: view(done, person(done)), bal: (await q('SELECT bal FROM users WHERE id=?', me.id)).bal });

    const why = await mayNot(me, c); if (why) return res.json({ ok: false, msg: why });
    const f = await findUser(req.body.to); if (f.err) return res.json({ ok: false, msg: f.err });
    const to = f.u; if (to.id === me.id) return res.json({ ok: false, msg: 'You cannot send money to yourself.' });
    if (me.bal < amt) return res.json({ ok: false, msg: 'Not enough balance. Your wallet has ' + N(me.bal) + '.', bal: me.bal });
    const used = await spentToday({ q }, me.id), dly = await dailyFor({ q }, me.id, c);
    if (used + amt > dly) return res.json({ ok: false, msg: 'This would go over your daily sending limit of ' + N(dly) + (dly < c.daily ? ' (new accounts have a lower limit for their first ' + NEW_DAYS + ' days)' : '') + '. You can still send ' + N(Math.max(0, dly - used)) + ' in the next 24 hours.' });

    // the sender proves it is really them: the transfer PIN (or the password until a PIN is set), and the authenticator code when two-step login is on
    const proof = await verify(me.id, req.body);
    if (proof) return res.status(proof.status || 200).json(proof.body);

    // the one safe step: lock both wallets (always in the same order, so two people paying each other can never deadlock), check again, move the money
    let r;
    for (let attempt = 0; attempt < 3 && !r; attempt++) {
      const ref = 'TF-' + crypto.randomBytes(5).toString('hex').toUpperCase();
      try {
        r = await tx(async X => {
          const [lo, hi] = me.id < to.id ? [me.id, to.id] : [to.id, me.id], rows = {};
          for (const id of [lo, hi]) rows[id] = await X.q('SELECT id,bal,active FROM users WHERE id=? FOR UPDATE', id);
          if (!rows[me.id] || !rows[me.id].active) return { err: 'Your account is not active.' };
          if (!rows[to.id] || !rows[to.id].active) return { err: NO_ACCOUNT };
          if (rows[me.id].bal < amt) return { err: 'Not enough balance. Your wallet has ' + N(rows[me.id].bal) + '.', short: true };
          const held = await bonusLock(me.id, X);
          if (rows[me.id].bal - held < amt) return { err: 'Your ' + N(held) + ' bonus can be used on services but cannot be sent. You can send up to ' + N(Math.max(0, rows[me.id].bal - held)) + '.', short: true };
          if (await blocked(X, me.id)) return { err: 'Sending money is switched off for your account. Please contact support.' };
          if ((await spentToday(X, me.id)) + amt > dly) return { err: 'This would go over your daily sending limit of ' + N(dly) + '.' };
          const ins = await X.run('INSERT INTO wallet_transfers(ref,op,from_uid,to_uid,amt,note) VALUES(?,?,?,?,?,?) RETURNING id,at', ref, op, me.id, to.id, amt, note);
          await X.run('UPDATE users SET bal=bal-? WHERE id=?', amt, me.id);
          await X.run('UPDATE users SET bal=bal+? WHERE id=?', amt, to.id);
          // two wallet-history lines. They are "credited" entries (like the admin's fund / deduct), so the books stay balanced and no revenue is counted: money only moved.
          await X.run('INSERT INTO tx(uid,svc,amt,status) VALUES(?,?,?,?)', me.id, ('Transfer to ' + fullName(to) + ' (' + ref + ')').slice(0, 120), -amt, 'credited');
          await X.run('INSERT INTO tx(uid,svc,amt,status) VALUES(?,?,?,?)', to.id, ('Transfer from ' + fullName(me) + ' <' + maskEmail(me.email) + '> (' + ref + ')').slice(0, 120), amt, 'credited');
          return { ok: true, ref, at: ins.rows[0].at };
        });
      } catch (e) {
        if (e.code !== '23505') throw e;
        if (/ref/.test(String(e.constraint || e.detail))) continue; // a one-in-a-trillion reference clash: try a fresh reference
        const again = await q('SELECT t.*,u.name,u.email FROM wallet_transfers t JOIN users u ON u.id=t.to_uid WHERE t.from_uid=? AND t.op=?', me.id, op); // two identical sends arrived together: the other one won
        if (again) return res.json({ ok: true, repeat: true, msg: 'This transfer was already completed. Nothing more was taken.', transfer: view(again, person(again)), bal: await q('SELECT bal FROM users WHERE id=?', me.id).then(x => x.bal) });
        throw e;
      }
    }
    if (!r) return res.json({ ok: false, msg: 'Could not complete the transfer. You were not charged. Please try again.' });
    if (r.err) return res.json({ ok: false, msg: r.err, bal: (await q('SELECT bal FROM users WHERE id=?', me.id)).bal });

    // tell both people (a notice or an email that fails never undoes a transfer)
    try {
      if (PRO && PRO.notify) {
        await PRO.notify(me.id, 'wallet', 'Transfer sent', N(amt) + ' was sent to ' + fullName(to) + '. Reference ' + r.ref + '.', '#/send');
        await PRO.notify(to.id, 'wallet', 'Money received', N(amt) + ' was added to your wallet by ' + fullName(me) + (note ? ' (“' + note + '”)' : '') + '.', '#/transactions');
      }
      if (PRO && PRO.mail && PRO.mail.ready()) {
        const m = PRO.mail.layout({ title: 'You received ' + N(amt), intro: esc(fullName(me)) + ' sent <b>' + esc(N(amt)) + '</b> to your DEBONE wallet.', lines: [note ? 'Message: ' + esc(note) : '', 'Reference: ' + esc(r.ref)].filter(Boolean), button: { label: 'Open my wallet', url: (E.BASE_URL || '').replace(/\/$/, '') + '/app#/wallet' } });
        await soon(PRO.mail.send({ to: to.email, subject: N(amt) + ' received in your DEBONE wallet', html: m.html, text: m.text }));
      }
      if (PRO && PRO.emailUser) await PRO.emailUser(me.id, N(amt) + ' sent from your DEBONE wallet', { title: 'Transfer sent', intro: 'You sent <b>' + esc(N(amt)) + '</b> to ' + esc(fullName(to)) + '.', lines: ['Reference: ' + esc(r.ref), 'If you did not do this, change your password and contact support now.'] });
    } catch (e) { console.error('transfer notice', e.message); }
    res.json({ ok: true, msg: N(amt) + ' was sent to ' + fullName(to) + '.', transfer: view({ ref: r.ref, amt, note, at: r.at }, person(to)), bal: (await q('SELECT bal FROM users WHERE id=?', me.id)).bal });
  }));

  /* ---------- the 4-digit transfer PIN: set or change it with the password (and the authenticator code when on) ---------- */
  app.post('/api/p2p/pin/set', auth, limit('p2ppin', 10, 15 * 60e3), need, wrap(async (req, res) => {
    const pin = req.body.pin;
    if (typeof pin !== 'string' || !/^\d{4}$/.test(pin)) return res.json({ ok: false, msg: 'The PIN must be exactly 4 digits.' });
    if (weakPin(pin)) return res.json({ ok: false, msg: 'That PIN is too easy to guess (like 1234 or 1111). Choose another.' });
    if ((await badCount(req.user.id)) >= BAD_MAX) return res.status(429).json({ ok: false, msg: 'Too many wrong attempts. Please wait 15 minutes, then try again.' });
    const u = await q('SELECT pass,totp_on,totp_secret,totp_last FROM users WHERE id=?', req.user.id);
    if (typeof req.body.pass !== 'string' || !req.body.pass || !(await bcrypt.compare(req.body.pass, u.pass))) { await hit(badKey(req.user.id), 999, BAD_WIN); return res.json({ ok: false, msg: 'Your password is wrong.' }); }
    if (u.totp_on) {
      const st = totpCheck(u.totp_secret, String(req.body.code || '').replace(/\s/g, ''), u.totp_last);
      if (!st) { await hit(badKey(req.user.id), 999, BAD_WIN); return res.json({ ok: false, needCode: true, msg: 'Enter a correct 6-digit code from your authenticator app.' }); }
      if (!(await run('UPDATE users SET totp_last=? WHERE id=? AND totp_last<?', st, req.user.id, st)).changes) return res.json({ ok: false, needCode: true, msg: 'That code was just used. Wait for the next code.' });
    }
    const had = await hasPin(req.user.id), h = await bcrypt.hash(pin, 10);
    await run('INSERT INTO user_pin(uid,hash) VALUES(?,?) ON CONFLICT (uid) DO UPDATE SET hash=EXCLUDED.hash, at=now()', req.user.id, h);
    try { if (PRO && PRO.notify) await PRO.notify(req.user.id, 'security', had ? 'Transfer PIN changed' : 'Transfer PIN set', 'Your transfer PIN was ' + (had ? 'changed' : 'set') + '. If this was not you, change your password now.', '#/profile'); if (PRO && PRO.emailUser) await PRO.emailUser(req.user.id, 'Your transfer PIN was ' + (had ? 'changed' : 'set'), { title: 'Transfer PIN ' + (had ? 'changed' : 'set'), intro: 'The PIN that confirms money transfers on your DEBONE account was just ' + (had ? 'changed' : 'set') + '.', lines: ['If this was not you, change your password and contact support now.'] }); } catch {}
    res.json({ ok: true, msg: 'Your transfer PIN is ' + (had ? 'changed' : 'set') + '. You will use it to confirm every transfer.' });
  }));

  /* ---------- history and receipt: only the sender or the receiver can see a transfer ---------- */
  const row = (t, me) => { const out = t.from_uid === me; return { ref: t.ref, reversed: !!t.reversed_at, dir: out ? 'out' : 'in', amount: t.amt, note: t.note || '', at: t.at,
    party: out ? fullName({ name: t.rname, email: t.remail }) : fullName({ name: t.fname, email: t.femail }), hint: maskEmail(out ? t.remail : t.femail) }; };
  const SEL = `SELECT t.ref,t.amt,t.note,t.at,t.reversed_at,t.from_uid,t.to_uid,f.name fname,f.email femail,r.name rname,r.email remail
    FROM wallet_transfers t JOIN users f ON f.id=t.from_uid JOIN users r ON r.id=t.to_uid`;
  app.post('/api/p2p/list', auth, need, wrap(async (req, res) => res.json({ ok: true, rows: (await all(SEL + ' WHERE t.from_uid=? OR t.to_uid=? ORDER BY t.id DESC LIMIT 50', req.user.id, req.user.id)).map(t => row(t, req.user.id)) })));
  app.post('/api/p2p/get', auth, need, wrap(async (req, res) => {
    const t = await q(SEL + ' WHERE t.ref=? AND (t.from_uid=? OR t.to_uid=?)', String(req.body.ref || ''), req.user.id, req.user.id);
    res.json(t ? { ok: true, transfer: row(t, req.user.id), me: req.user.name || req.user.email } : { ok: false, msg: 'Transfer not found.' });
  }));

  /* ---------- admin: see every transfer, change the limits, switch the feature off ---------- */
  app.post('/api/admin/p2p', adm, wrap(async (req, res) => {
    if (!(await ready())) return res.json({ ok: true, ready: false });
    const s = '%' + String(req.body.q || '').trim().toLowerCase() + '%', c = await cfg();
    const rows = await all(`SELECT t.ref,t.amt,t.note,t.at,t.reversed_at,t.reverse_reason,f.id fid,f.email femail,f.name fname,r.id rid,r.email remail,r.name rname FROM wallet_transfers t JOIN users f ON f.id=t.from_uid JOIN users r ON r.id=t.to_uid
      WHERE lower(t.ref) LIKE ? OR lower(f.email) LIKE ? OR lower(r.email) LIKE ? OR COALESCE(f.phone,'') LIKE ? OR COALESCE(r.phone,'') LIKE ? ORDER BY t.id DESC LIMIT 200`, s, s, s, s, s);
    const tot = await q("SELECT COUNT(*) n, COALESCE(SUM(amt),0) s FROM wallet_transfers WHERE reversed_at IS NULL AND at > now() - interval '24 hours'");
    const bl = await all('SELECT b.uid,u.email,u.name FROM p2p_blocked b JOIN users u ON u.id=b.uid ORDER BY b.at DESC');
    res.json({ ok: true, ready: true, ...c, min: MIN, maxCap: MAX_MAX, dailyCap: MAX_DAILY, today: { count: tot.n, sum: tot.s }, rows, blocked: bl, newDays: NEW_DAYS });
  }));
  app.post('/api/admin/p2p/save', adm, wrap(async (req, res) => {
    const max = Math.floor(Number(req.body.max)), daily = Math.floor(Number(req.body.daily));
    if (!Number.isInteger(max) || max < MIN || max > MAX_MAX) return res.json({ ok: false, msg: 'The most one transfer can be must be from ' + N(MIN) + ' to ' + N(MAX_MAX) + '.' });
    if (!Number.isInteger(daily) || daily < max || daily > MAX_DAILY) return res.json({ ok: false, msg: 'The daily limit must be at least the single-transfer limit and at most ' + N(MAX_DAILY) + '.' });
    const nd = Math.floor(Number(req.body.newDaily === undefined ? Math.min((await cfg()).newDaily, daily) : req.body.newDaily));
    if (!Number.isInteger(nd) || nd < MIN || nd > daily) return res.json({ ok: false, msg: 'The daily limit for new accounts must be from ' + N(MIN) + ' up to the daily limit (' + N(daily) + ').' });
    await setSet('p2p_on', req.body.on ? '1' : '0'); await setSet('p2p_max', String(max)); await setSet('p2p_daily', String(daily));
    await setSet('p2p_staff', req.body.staff === false || req.body.staff === 0 ? '0' : '1'); await setSet('p2p_new_daily', String(nd));
    await audit(req.user.email, 'p2p_settings', (req.body.on ? 'on' : 'off') + ', max ' + max + ', daily ' + daily + ', new accounts ' + nd + ', staff ' + (req.body.staff === false || req.body.staff === 0 ? 'no' : 'yes'));
    res.json({ ok: true, msg: 'Saved. User-to-user transfers are ' + (req.body.on ? 'on' : 'off') + '.' });
  }));

  /* ---------- admin: stop one person from sending (they can still receive and use everything else) ---------- */
  app.post('/api/admin/p2p/block', adm, limit('p2pblock', 60, 60 * 60e3), need, wrap(async (req, res) => {
    const u = await q('SELECT id,email,name FROM users WHERE id=?', Number(req.body.id) || 0); if (!u) return res.json({ ok: false, msg: 'User not found.' });
    if (ctx.isAdmin && ctx.isAdmin(u.email)) return res.json({ ok: false, msg: 'The super admin cannot be blocked.' });
    if (req.body.blocked) await run('INSERT INTO p2p_blocked(uid,by) VALUES(?,?) ON CONFLICT (uid) DO NOTHING', u.id, req.user.email);
    else await run('DELETE FROM p2p_blocked WHERE uid=?', u.id);
    await audit(req.user.email, req.body.blocked ? 'p2p_block' : 'p2p_unblock', u.email);
    try {
      const title = req.body.blocked ? 'Sending money is paused' : 'Sending money is back on', line = req.body.blocked ? 'Sending money from your wallet has been paused. You can still receive money and use every other service.' : 'You can send money from your wallet again.';
      if (PRO && PRO.notify) await PRO.notify(u.id, 'security', title, line, '#/send');
      if (PRO && PRO.emailUser) await PRO.emailUser(u.id, title + ' on your DEBONE account', { title, intro: line, lines: req.body.blocked ? ['Please contact support if you have a question.'] : [] });
    } catch (e) { console.error('p2p notice', e.message); }
    res.json({ ok: true, msg: (req.body.blocked ? u.email + ' can no longer send money.' : u.email + ' can send money again.') });
  }));
  app.post('/api/admin/p2p/blocked', adm, wrap(async (req, res) => res.json({ ok: true, ids: (await ready()) ? (await all('SELECT uid FROM p2p_blocked')).map(r => r.uid) : [] })));

  /* ---------- admin: take back a wrong transfer (once). Moves the money back in one safe step and keeps the record ---------- */
  async function doReverse(ref, reason, by) { // moves the money back once; also closes an open report on the same transfer. Returns {err} or {ok, t, from, to}
    const r = await tx(async X => {
      const t = await X.q('SELECT * FROM wallet_transfers WHERE ref=? FOR UPDATE', ref); if (!t) return { err: 'Transfer not found.' };
      if (t.reversed_at) return { err: 'This transfer was already reversed.' };
      const [lo, hi] = t.from_uid < t.to_uid ? [t.from_uid, t.to_uid] : [t.to_uid, t.from_uid], rows = {};
      for (const id of [lo, hi]) rows[id] = await X.q('SELECT id,bal,email,name FROM users WHERE id=? FOR UPDATE', id);
      if (rows[t.to_uid].bal < t.amt) return { err: 'The receiver has already spent some of this money (their wallet has ' + N(rows[t.to_uid].bal) + ', the transfer was ' + N(t.amt) + '). It cannot be reversed in full. Use Fund / Deduct on the Users page for a partial correction.' };
      await X.run('UPDATE users SET bal=bal-? WHERE id=?', t.amt, t.to_uid); await X.run('UPDATE users SET bal=bal+? WHERE id=?', t.amt, t.from_uid);
      await X.run('INSERT INTO tx(uid,svc,amt,status) VALUES(?,?,?,?)', t.to_uid, ('Reversal of ' + t.ref + ' (money returned to sender)').slice(0, 120), -t.amt, 'credited');
      await X.run('INSERT INTO tx(uid,svc,amt,status) VALUES(?,?,?,?)', t.from_uid, ('Reversal of ' + t.ref + ' (money returned to you)').slice(0, 120), t.amt, 'credited');
      await X.run('UPDATE wallet_transfers SET reversed_at=now(), reversed_by=?, reverse_reason=? WHERE id=?', by, reason, t.id);
      return { ok: true, t, from: rows[t.from_uid], to: rows[t.to_uid] };
    });
    if (r.err) return r;
    await audit(by, 'p2p_reverse', r.t.ref + ' ' + N(r.t.amt) + ' ' + r.from.email + ' <- ' + r.to.email + ': ' + reason);
    try {
      if (PRO && PRO.notify) {
        await PRO.notify(r.t.from_uid, 'wallet', 'Transfer reversed', N(r.t.amt) + ' from transfer ' + r.t.ref + ' was returned to your wallet by support.', '#/transactions');
        await PRO.notify(r.t.to_uid, 'wallet', 'Transfer reversed', N(r.t.amt) + ' was taken back from your wallet by support (transfer ' + r.t.ref + '). Contact support if you have a question.', '#/transactions');
      }
      if (PRO && PRO.emailUser) {
        await PRO.emailUser(r.t.from_uid, 'Transfer reversed: ' + N(r.t.amt) + ' returned to your wallet', { title: 'Transfer reversed', intro: '<b>' + esc(N(r.t.amt)) + '</b> from transfer ' + esc(r.t.ref) + ' was returned to your wallet by support.', lines: ['Reason: ' + esc(reason)] });
        await PRO.emailUser(r.t.to_uid, 'Transfer reversed: ' + N(r.t.amt) + ' taken back', { title: 'Transfer reversed', intro: '<b>' + esc(N(r.t.amt)) + '</b> was taken back from your wallet by support (transfer ' + esc(r.t.ref) + ').', lines: ['Reason: ' + esc(reason), 'Please contact support if you have a question.'] });
      }
    } catch (e) { console.error('reverse notice', e.message); }
    try { await run("UPDATE transfer_disputes SET status='closed', decision='reversed', decided_by=?, decided_at=now() WHERE ref=? AND status='open'", by, r.t.ref); } catch {}
    return r;
  }
  app.post('/api/admin/p2p/reverse', adm, limit('p2prev', 30, 60 * 60e3), need, wrap(async (req, res) => {
    const ref = String(req.body.ref || '').trim(), reason = String(req.body.reason || '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
    if (reason.length < 3) return res.json({ ok: false, msg: 'Write the reason for the reversal (at least 3 letters). It is saved in the audit log.' });
    const r = await doReverse(ref, reason, req.user.email);
    if (r.err) return res.json({ ok: false, msg: r.err });
    res.json({ ok: true, msg: N(r.t.amt) + ' was moved back from ' + r.to.email + ' to ' + r.from.email + '.' });
  }));


  /* ---------- reports: the sender says "this transfer was a mistake / not agreed", the receiver answers, the admin decides ---------- */
  const dReady = async () => { try { await q('SELECT 1 x FROM transfer_disputes LIMIT 1'); return true; } catch { return false; } };
  const dneed = wrap(async (req, res, next) => (await dReady()) ? next() : res.json({ ok: false, msg: 'Transfer reports are being set up. Please contact support for now.' }));
  const clean = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
  const tell = async (uid, title, body, subject, intro, lines) => { try { if (PRO && PRO.notify) await PRO.notify(uid, 'wallet', title, body, '#/send'); if (PRO && PRO.emailUser) await PRO.emailUser(uid, subject, { title, intro, lines: lines || [], button: { label: 'Open Send Money', url: (E.BASE_URL || '').replace(/\/$/, '') + '/app#/send' } }); } catch (e) { console.error('dispute notice', e.message); } };
  const disputeCount = async () => { try { return Number((await q("SELECT COUNT(*) n FROM transfer_disputes WHERE status='open'")).n) || 0; } catch { return 0; } };

  app.post('/api/p2p/dispute/open', auth, limit('p2pdisp', 5, 60 * 60e3), need, dneed, wrap(async (req, res) => {
    const ref = clean(req.body.ref, 40), reason = clean(req.body.reason, 300);
    if (reason.length < 10) return res.json({ ok: false, msg: 'Please explain what went wrong in a sentence or two (at least 10 letters).' });
    const t = await q('SELECT w.*, r.name rname, r.email remail FROM wallet_transfers w JOIN users r ON r.id=w.to_uid WHERE w.ref=? AND w.from_uid=?', ref, req.user.id);
    if (!t) return res.json({ ok: false, msg: 'Only the person who sent a transfer can report it.' });
    if (t.reversed_at) return res.json({ ok: false, msg: 'This transfer was already reversed.' });
    if (Date.now() - new Date(t.at).getTime() > 30 * 864e5) return res.json({ ok: false, msg: 'Transfers older than 30 days cannot be reported here. Please contact support.' });
    try { await run("INSERT INTO transfer_disputes(ref,opened_by,reason) VALUES(?,?,?)", ref, req.user.id, reason); }
    catch (e) { if (/ux_td_open|duplicate/i.test(String(e.message))) return res.json({ ok: false, msg: 'You already reported this transfer. We are waiting for the answer.' }); throw e; }
    await audit(req.user.email, 'p2p_report', ref + ': ' + reason.slice(0, 120));
    await tell(t.to_uid, 'A transfer was reported', fullName(req.user) + ' reported the ' + N(t.amt) + ' transfer ' + ref + '. Please answer.', 'A transfer to you was reported', esc(fullName(req.user)) + ' reported the <b>' + esc(N(t.amt)) + '</b> transfer ' + esc(ref) + ' and says: “' + esc(reason) + '”.', ['Please open Send Money and tell us your side. Support will decide after reading both answers.']);
    if (PRO && PRO.alertAdmin) await PRO.alertAdmin('dispute', 'Transfer reported: ' + ref, { title: 'A transfer was reported', intro: req.user.email + ' reported a ' + N(t.amt) + ' transfer to ' + t.remail + '.', lines: ['Reference: ' + ref, 'Reason: ' + reason], hash: '/a/disputes', req });
    res.json({ ok: true, msg: 'Reported. We asked the receiver to answer, and support will decide. You can follow it under Reported transfers.' });
  }));

  app.post('/api/p2p/dispute/reply', auth, limit('p2pdisprep', 20, 60 * 60e3), need, dneed, wrap(async (req, res) => {
    const id = Number(req.body.id) || 0, reply = clean(req.body.reply, 300), agrees = !!req.body.agrees;
    if (!agrees && reply.length < 5) return res.json({ ok: false, msg: 'Please tell us your side (at least 5 letters).' });
    const d = await q('SELECT d.*, w.to_uid, w.amt, w.from_uid FROM transfer_disputes d JOIN wallet_transfers w ON w.ref=d.ref WHERE d.id=?', id);
    if (!d || d.to_uid !== req.user.id) return res.json({ ok: false, msg: 'Report not found.' });
    if (d.status !== 'open') return res.json({ ok: false, msg: 'This report is already closed.' });
    if (d.reply_at) return res.json({ ok: false, msg: 'You already answered this report.' });
    if (!(await run("UPDATE transfer_disputes SET reply=?, agrees=?, reply_at=now() WHERE id=? AND status='open' AND reply_at IS NULL", reply, agrees, id)).changes) return res.json({ ok: false, msg: 'This report is already closed.' });
    await audit(req.user.email, 'p2p_report_reply', d.ref + ': ' + (agrees ? 'agrees' : 'disagrees'));
    await tell(d.from_uid, 'The receiver answered', 'The receiver ' + (agrees ? 'agrees' : 'disagrees') + ' about transfer ' + d.ref + '. Support will decide.', 'The receiver answered your report', 'The receiver ' + (agrees ? '<b>agrees</b> that the money should go back' : 'does <b>not</b> agree') + ' about transfer ' + esc(d.ref) + '.', [reply ? 'They said: “' + esc(reply) + '”.' : '', 'Support will make the final decision.'].filter(Boolean));
    res.json({ ok: true, msg: 'Thank you. Your answer was sent. Support will decide.' });
  }));

  app.post('/api/p2p/disputes', auth, need, dneed, wrap(async (req, res) => {
    const rows = await all(`SELECT d.id,d.ref,d.reason,d.status,d.opened_at,d.reply,d.reply_at,d.agrees,d.decision,d.note,d.opened_by,w.amt,w.to_uid,
        f.name fname,f.email femail,r.name rname,r.email remail
      FROM transfer_disputes d JOIN wallet_transfers w ON w.ref=d.ref JOIN users f ON f.id=w.from_uid JOIN users r ON r.id=w.to_uid
      WHERE d.opened_by=? OR w.to_uid=? ORDER BY d.id DESC LIMIT 30`, req.user.id, req.user.id);
    res.json({ ok: true, rows: rows.map(d => { const mine = d.opened_by === req.user.id; return { id: d.id, ref: d.ref, amount: d.amt, status: d.status, role: mine ? 'sender' : 'receiver', reason: d.reason, reply: d.reply || '', agrees: d.agrees, decision: d.decision || '', note: d.status === 'closed' ? d.note || '' : '', at: d.opened_at, needsReply: !mine && d.status === 'open' && !d.reply_at, party: mine ? fullName({ name: d.rname, email: d.remail }) : fullName({ name: d.fname, email: d.femail }) }; }) });
  }));

  app.post('/api/admin/p2p/disputes', adm, need, dneed, wrap(async (req, res) => {
    const st = req.body.status === 'closed' ? 'closed' : 'open';
    res.json({ ok: true, rows: await all(`SELECT d.id,d.ref,d.reason,d.status,d.opened_at,d.reply,d.reply_at,d.agrees,d.decision,d.note,d.decided_by,d.decided_at,w.amt,w.reversed_at,f.email femail,r.email remail
      FROM transfer_disputes d JOIN wallet_transfers w ON w.ref=d.ref JOIN users f ON f.id=w.from_uid JOIN users r ON r.id=w.to_uid WHERE d.status=? ORDER BY d.id DESC LIMIT 100`, st) });
  }));
  app.post('/api/admin/p2p/dispute/decide', adm, limit('p2pdecide', 60, 60 * 60e3), need, dneed, wrap(async (req, res) => {
    const id = Number(req.body.id) || 0, decision = req.body.decision, note = clean(req.body.note, 200);
    if (!['reverse', 'reject'].includes(decision)) return res.json({ ok: false, msg: 'Choose Reverse or Keep.' });
    const d = await q("SELECT d.*, w.from_uid, w.amt FROM transfer_disputes d JOIN wallet_transfers w ON w.ref=d.ref WHERE d.id=?", id);
    if (!d) return res.json({ ok: false, msg: 'Report not found.' });
    if (d.status !== 'open') return res.json({ ok: false, msg: 'This report is already closed.' });
    if (decision === 'reverse') {
      const r = await doReverse(d.ref, ('Reported: ' + d.reason).slice(0, 120), req.user.email); if (r.err) return res.json({ ok: false, msg: r.err });
      if (note) await run('UPDATE transfer_disputes SET note=? WHERE id=?', note, id);
      return res.json({ ok: true, msg: N(r.t.amt) + ' was moved back to the sender. The report is closed.' });
    }
    if (note.length < 3) return res.json({ ok: false, msg: 'Write a short reason so the sender understands (at least 3 letters).' });
    if (!(await run("UPDATE transfer_disputes SET status='closed', decision='kept', note=?, decided_by=?, decided_at=now() WHERE id=? AND status='open'", note, req.user.email, id)).changes) return res.json({ ok: false, msg: 'This report is already closed.' });
    await audit(req.user.email, 'p2p_report_keep', d.ref + ': ' + note);
    await tell(d.from_uid, 'Your report was reviewed', 'Support kept transfer ' + d.ref + ' as it is: ' + note, 'Your transfer report was reviewed', 'Support reviewed your report about transfer ' + esc(d.ref) + ' and kept the transfer as it is.', ['Reason: ' + esc(note), 'If you disagree, please contact support.']);
    res.json({ ok: true, msg: 'Kept. The sender was told why.' });
  }));

  return { check, ready, disputeCount, verify, hasPin };
};
