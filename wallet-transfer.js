/* DEBONE Digital Hub - wallet-to-wallet transfers ("Send money"): one user sends naira from their wallet to another user,
   found by the other person's email address (Gmail or any other) or their phone number.
   Needs supabase/5-wallet-transfers.sql. Until that is run the feature answers "being set up" and the rest of the site is untouched.

   Safety rules built in:
   - the sender must confirm with their password (and their authenticator code if two-step login is on);
   - money moves in ONE database transaction: both wallets are locked, the sender is debited and the receiver credited together, or nothing happens;
   - every send carries a one-time operation id, so a double tap, a slow network or a retry can never send twice;
   - the sender's wallet can never go below zero, and a sender can never send to themselves or to a suspended or deleted account;
   - per-transfer and per-day limits (the admin can change them or switch the feature off);
   - the recipient's name is shown only partly (first name + initials) before sending, and look-ups are rate-limited. */
'use strict';
const crypto = require('crypto');
const Mailer = require('./mailer');

module.exports = function mountTransfers(ctx) {
  const { app, E, q, all, run, tx, auth, adm, wrap, limit, hit, audit, setSet, bcrypt, totpCheck, normPhone, proGate, PRO } = ctx;
  const esc = Mailer.esc, N = n => '₦' + Number(n || 0).toLocaleString('en-NG');
  const MIN = 100, DEF = { max: 200000, daily: 500000 }, MAX_MAX = 1000000, MAX_DAILY = 5000000;
  const NO_ACCOUNT = 'No active account was found with those details. Check the email address or phone number and try again.';

  /* ---------- is the database ready, and is the feature switched on ---------- */
  let OK = false, checkedAt = 0;
  const check = async () => { try { await q('SELECT 1 x FROM wallet_transfers LIMIT 1'); OK = true; } catch { OK = false; } checkedAt = Date.now(); return OK; };
  const ready = async () => OK || (Date.now() - checkedAt > 30000 && (await check()));
  const need = wrap(async (req, res, next) => (await ready()) ? next() : res.json({ ok: false, off: true, msg: 'Sending money to other users is being set up. Please try again later.' }));
  async function cfg() {
    const c = Object.fromEntries((await all("SELECT k,v FROM settings WHERE k IN ('p2p_on','p2p_max','p2p_daily')")).map(r => [r.k, r.v]));
    const n = (v, d, hi) => { const x = Math.floor(Number(v)); return Number.isFinite(x) && x >= MIN && x <= hi ? x : d; };
    const max = n(c.p2p_max, DEF.max, MAX_MAX);
    return { on: c.p2p_on !== '0', max, daily: Math.max(n(c.p2p_daily, DEF.daily, MAX_DAILY), max) };
  }
  const soon = p => Promise.race([p, new Promise(r => setTimeout(() => r({ ok: false, slow: true }), 4000))]); // an email never holds up a customer for more than 4 seconds

  /* ---------- how people are shown to each other ---------- */
  const maskEmail = e => { const [a, b] = String(e || '').split('@'); return a.slice(0, 2) + '***@' + (b || ''); };
  const maskPhone = p => p ? String(p).slice(0, 4) + '***' + String(p).slice(-4) : '';
  const maskName = u => { const w = String(u.name || '').trim().split(/\s+/).filter(Boolean); return w.length ? [w[0], ...w.slice(1).map(x => x[0].toUpperCase() + '.')].join(' ') : maskEmail(u.email); }; // "Adebayo Olusegun Bamidele" -> "Adebayo O. B."
  const fullName = u => String(u.name || '').trim() || maskEmail(u.email);
  const person = u => ({ name: maskName(u), hint: maskEmail(u.email) });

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
  const spentToday = (X, id) => X.q("SELECT COALESCE(SUM(amt),0) n FROM wallet_transfers WHERE from_uid=? AND at > now() - interval '24 hours'", id).then(r => r.n);

  /* ---------- the sender's screen: limits, recent recipients ---------- */
  app.post('/api/p2p/info', auth, wrap(async (req, res) => {
    if (!(await ready())) return res.json({ ok: true, ready: false });
    const c = await cfg(), used = await spentToday({ q }, req.user.id);
    const recent = await all(`SELECT u.name,u.email FROM (SELECT to_uid, MAX(id) mid FROM wallet_transfers WHERE from_uid=? GROUP BY to_uid ORDER BY mid DESC LIMIT 6) t
      JOIN users u ON u.id=t.to_uid WHERE u.active=1 ORDER BY t.mid DESC`, req.user.id);
    res.json({ ok: true, ready: true, on: c.on, min: MIN, max: c.max, daily: c.daily, left: Math.max(0, c.daily - used), twofa: !!req.user.totp_on,
      recent: recent.map(u => ({ ...person(u), to: u.email })) });
  }));

  /* ---------- step 1: who am I sending to? (shows a partly hidden name so the sender can check it is the right person) ---------- */
  app.post('/api/p2p/lookup', auth, limit('p2plk', 20, 10 * 60e3), need, wrap(async (req, res) => {
    if (!(await cfg()).on) return res.json({ ok: false, msg: 'Sending money to other users is switched off right now.' });
    const f = await findUser(req.body.to); if (f.err) return res.json({ ok: false, msg: f.err });
    if (f.u.id === req.user.id) return res.json({ ok: false, msg: 'You cannot send money to yourself.' });
    res.json({ ok: true, recipient: { ...person(f.u), via: String(req.body.to || '').includes('@') ? 'email' : 'phone', phone: maskPhone(f.u.phone) } });
  }));

  /* ---------- step 2: send ---------- */
  const badKey = id => 'p2pbad:' + id, BAD_MAX = 5, BAD_WIN = 15 * 60e3;
  const badCount = async id => { const r = await q('SELECT n FROM rate WHERE k=? AND win=?', badKey(id), Math.floor(Date.now() / BAD_WIN)); return r ? r.n : 0; };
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

    const f = await findUser(req.body.to); if (f.err) return res.json({ ok: false, msg: f.err });
    const to = f.u; if (to.id === me.id) return res.json({ ok: false, msg: 'You cannot send money to yourself.' });
    if (me.bal < amt) return res.json({ ok: false, msg: 'Not enough balance. Your wallet has ' + N(me.bal) + '.', bal: me.bal });
    const used = await spentToday({ q }, me.id);
    if (used + amt > c.daily) return res.json({ ok: false, msg: 'This would go over your daily sending limit of ' + N(c.daily) + '. You can still send ' + N(Math.max(0, c.daily - used)) + ' in the next 24 hours.' });

    // the sender proves it is really them: password, and the authenticator code when two-step login is on
    if ((await badCount(me.id)) >= BAD_MAX) return res.status(429).json({ ok: false, msg: 'Too many wrong attempts. Please wait 15 minutes, then try again.' });
    const u = await q('SELECT pass,totp_on,totp_secret,totp_last FROM users WHERE id=?', me.id);
    if (typeof req.body.pass !== 'string' || !req.body.pass || !(await bcrypt.compare(req.body.pass, u.pass))) { await hit(badKey(me.id), 999, BAD_WIN); return res.json({ ok: false, wrongPass: true, msg: 'Your password is wrong. Enter the password you use to sign in.' }); }
    if (u.totp_on) {
      const code = String(req.body.code || '').replace(/\s/g, '');
      if (!code) return res.json({ ok: false, needCode: true, msg: 'Enter the 6-digit code from your authenticator app.' });
      const st = totpCheck(u.totp_secret, code, u.totp_last);
      if (!st) { await hit(badKey(me.id), 999, BAD_WIN); return res.json({ ok: false, needCode: true, msg: 'That code is wrong or has expired. Try the next code.' }); }
      await run('UPDATE users SET totp_last=? WHERE id=?', st, me.id); // a code works once
    }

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
          if ((await spentToday(X, me.id)) + amt > c.daily) return { err: 'This would go over your daily sending limit of ' + N(c.daily) + '.' };
          const ins = await X.run('INSERT INTO wallet_transfers(ref,op,from_uid,to_uid,amt,note) VALUES(?,?,?,?,?,?) RETURNING id,at', ref, op, me.id, to.id, amt, note);
          await X.run('UPDATE users SET bal=bal-? WHERE id=?', amt, me.id);
          await X.run('UPDATE users SET bal=bal+? WHERE id=?', amt, to.id);
          // two wallet-history lines. They are "credited" entries (like the admin's fund / deduct), so the books stay balanced and no revenue is counted: money only moved.
          await X.run('INSERT INTO tx(uid,svc,amt,status) VALUES(?,?,?,?)', me.id, ('Transfer to ' + maskName(to) + ' (' + ref + ')').slice(0, 120), -amt, 'credited');
          await X.run('INSERT INTO tx(uid,svc,amt,status) VALUES(?,?,?,?)', to.id, ('Transfer from ' + fullName(me) + ' (' + ref + ')').slice(0, 120), amt, 'credited');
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
        await PRO.notify(me.id, 'wallet', 'Transfer sent', N(amt) + ' was sent to ' + maskName(to) + '. Reference ' + r.ref + '.', '#/send');
        await PRO.notify(to.id, 'wallet', 'Money received', N(amt) + ' was added to your wallet by ' + fullName(me) + (note ? ' (“' + note + '”)' : '') + '.', '#/transactions');
      }
      if (PRO && PRO.mail && PRO.mail.ready()) {
        const m = PRO.mail.layout({ title: 'You received ' + N(amt), intro: esc(fullName(me)) + ' sent <b>' + esc(N(amt)) + '</b> to your DEBONE wallet.', lines: [note ? 'Message: ' + esc(note) : '', 'Reference: ' + esc(r.ref)].filter(Boolean), button: { label: 'Open my wallet', url: (E.BASE_URL || '').replace(/\/$/, '') + '/app.html#/wallet' } });
        await soon(PRO.mail.send({ to: to.email, subject: N(amt) + ' received in your DEBONE wallet', html: m.html, text: m.text }));
      }
    } catch (e) { console.error('transfer notice', e.message); }
    res.json({ ok: true, msg: N(amt) + ' was sent to ' + maskName(to) + '.', transfer: view({ ref: r.ref, amt, note, at: r.at }, person(to)), bal: (await q('SELECT bal FROM users WHERE id=?', me.id)).bal });
  }));

  /* ---------- history and receipt: only the sender or the receiver can see a transfer ---------- */
  const row = (t, me) => { const out = t.from_uid === me; return { ref: t.ref, dir: out ? 'out' : 'in', amount: t.amt, note: t.note || '', at: t.at,
    party: out ? maskName({ name: t.rname, email: t.remail }) : fullName({ name: t.fname, email: t.femail }), hint: maskEmail(out ? t.remail : t.femail) }; };
  const SEL = `SELECT t.ref,t.amt,t.note,t.at,t.from_uid,t.to_uid,f.name fname,f.email femail,r.name rname,r.email remail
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
    const rows = await all(`SELECT t.ref,t.amt,t.note,t.at,f.email femail,f.name fname,r.email remail,r.name rname FROM wallet_transfers t JOIN users f ON f.id=t.from_uid JOIN users r ON r.id=t.to_uid
      WHERE lower(t.ref) LIKE ? OR lower(f.email) LIKE ? OR lower(r.email) LIKE ? OR COALESCE(f.phone,'') LIKE ? OR COALESCE(r.phone,'') LIKE ? ORDER BY t.id DESC LIMIT 200`, s, s, s, s, s);
    const tot = await q("SELECT COUNT(*) n, COALESCE(SUM(amt),0) s FROM wallet_transfers WHERE at > now() - interval '24 hours'");
    res.json({ ok: true, ready: true, ...c, min: MIN, maxCap: MAX_MAX, dailyCap: MAX_DAILY, today: { count: tot.n, sum: tot.s }, rows });
  }));
  app.post('/api/admin/p2p/save', adm, wrap(async (req, res) => {
    const max = Math.floor(Number(req.body.max)), daily = Math.floor(Number(req.body.daily));
    if (!Number.isInteger(max) || max < MIN || max > MAX_MAX) return res.json({ ok: false, msg: 'The most one transfer can be must be from ' + N(MIN) + ' to ' + N(MAX_MAX) + '.' });
    if (!Number.isInteger(daily) || daily < max || daily > MAX_DAILY) return res.json({ ok: false, msg: 'The daily limit must be at least the single-transfer limit and at most ' + N(MAX_DAILY) + '.' });
    await setSet('p2p_on', req.body.on ? '1' : '0'); await setSet('p2p_max', String(max)); await setSet('p2p_daily', String(daily));
    await audit(req.user.email, 'p2p_settings', (req.body.on ? 'on' : 'off') + ', max ' + max + ', daily ' + daily);
    res.json({ ok: true, msg: 'Saved. User-to-user transfers are ' + (req.body.on ? 'on' : 'off') + '.' });
  }));

  return { check, ready };
};
