/* Professional features for DEBONE Digital Hub (version 5):
   password reset and email verification, email notices, in-app notifications, support tickets, receipts and statements,
   referrals, download-my-data and delete-my-account, announcements, maintenance mode, error alerts, system health, data backup.
   Needs supabase/4-pro-features.sql. Until that is run every feature here answers "being set up" and the rest of the site is untouched. */
const crypto = require('crypto');
const Mailer = require('./mailer');
const { inMailHours } = require('./auto.js');

module.exports = function mountPro(ctx) {
  const { app, E, q, all, run, tx, auth, adm, wrap, limit, hit, audit, getSet, setSet, isAdmin, bcrypt, killSessions } = ctx;
  const mail = Mailer.create(E, (to, subject, status, err) => run('INSERT INTO mail_log(to_email,subject,status,err) VALUES(?,?,?,?)', to, subject.slice(0, 200), status, String(err || '').slice(0, 300)));
  const esc = Mailer.esc, N = n => '₦' + Number(n || 0).toLocaleString('en-NG');
  let OK = false, checkedAt = 0;
  const check = async () => {
    try { await q('SELECT email_verified, ref_code FROM users LIMIT 1'); await q('SELECT 1 x FROM notifs LIMIT 1'); await q('SELECT 1 x FROM tokens LIMIT 1'); await q('SELECT 1 x FROM tickets LIMIT 1'); await q('SELECT 1 x FROM mail_log LIMIT 1'); OK = true; } catch { OK = false; }
    checkedAt = Date.now(); return OK;
  };
  const ready = async () => OK || (Date.now() - checkedAt > 30000 && (await check()));
  const need = wrap(async (req, res, next) => (await ready()) ? next() : res.json({ ok: false, msg: 'This feature is being set up. Please try again later.' }));
  const site = req => /^https:\/\/(?!yourdomain\.com)/i.test(E.BASE_URL || '') ? E.BASE_URL.replace(/\/$/, '') : req ? req.protocol + '://' + req.get('host') : (E.BASE_URL || '').replace(/\/$/, '');
  const sha = s => crypto.createHash('sha256').update(String(s)).digest('hex');
  const ADMIN_EMAIL = (E.ADMIN_EMAIL || '').trim().toLowerCase();
  const num = (v, d) => { const n = Number(v); return Number.isFinite(n) ? n : d; };

  /* ---------- helpers ---------- */
  const soon = p => Promise.race([p, new Promise(r => setTimeout(() => r({ ok: false, slow: true }), 4000))]); // an email never holds up a customer for more than 4 seconds
  async function notify(uid, kind, title, body, link) {
    if (!OK || !uid) return;
    try { await run('INSERT INTO notifs(uid,kind,title,body,link) VALUES(?,?,?,?,?)', uid, kind, String(title).slice(0, 120), String(body || '').slice(0, 400), link || null); } catch {}
  }
  async function emailUser(uid, subject, args, anyState) { // anyState: also reach a suspended account (to tell them why)
    if (!mail.ready()) return { ok: false, skipped: true };
    const u = await q('SELECT email FROM users WHERE id=?' + (anyState ? '' : ' AND active=1'), uid); if (!u) return { ok: false };
    const m = mail.layout(args); return soon(mail.send({ to: u.email, subject, html: m.html, text: m.text }));
  }
  /* Tell the owner at once (email + in-app) when something is waiting for approval. Never throws, never blocks a customer for long. */
  const alertTo = () => [...new Set([ADMIN_EMAIL, ...String(E.ALERT_EMAIL || '').split(/[,;\s]+/)].map(x => String(x || '').trim().toLowerCase()).filter(x => /^\S+@\S+\.\S+$/.test(x)))];
  async function alertAdmin(kind, subject, { title, intro, lines = [], hash = '/a/overview', req } = {}) {
    try {
      const plain = x => String(x == null ? '' : x).replace(/<[^>]+>/g, '');
      if (OK && ADMIN_EMAIL) { const a = await q('SELECT id FROM users WHERE lower(email)=?', ADMIN_EMAIL); if (a) await notify(a.id, 'alert', title, plain(intro).slice(0, 300), '#' + hash); }
      if (!mail.ready()) return;
      const m = mail.layout({ title, intro: esc(intro), lines: lines.filter(Boolean).map(esc), button: { label: 'Open in Admin', url: site(req) + '/app#' + hash }, note: 'You get this email because you are the site admin. Approve or reject it quickly so the customer does not wait.' });
      await Promise.all(alertTo().map(to => soon(mail.send({ to, subject: String(subject).slice(0, 150), html: m.html, text: m.text }))));
    } catch (e) { console.error('alertAdmin', kind, e.message); }
  }
  async function makeToken(uid, kind, minutes) {
    const t = crypto.randomBytes(32).toString('hex');
    await run('DELETE FROM tokens WHERE uid=? AND kind=?', uid, kind);
    await run("INSERT INTO tokens(hash,uid,kind,exp) VALUES(?,?,?, now() + (?::int * interval '1 minute'))", sha(t), uid, kind, minutes);
    return t;
  }
  const useToken = async (t, kind) => ((await run('UPDATE tokens SET used_at=now() WHERE hash=? AND kind=? AND used_at IS NULL AND exp>now() RETURNING uid', sha(t || ''), kind)).rows[0] || {}).uid || 0;
  const refCode = () => Array.from(crypto.randomBytes(8)).map(b => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('');
  const receiptNo = id => 'DV' + String(id).padStart(8, '0');
  const settings = async () => ({
    announce_on: await getSet('announce_on') === '1', announce_text: (await getSet('announce_text')) || '', announce_kind: (await getSet('announce_kind')) || 'info',
    maint_on: await getSet('maint_on') === '1', maint_msg: (await getSet('maint_msg')) || '',
    referral_bonus: num(await getSet('referral_bonus'), 0), low_bal: num(await getSet('low_bal'), 500), signup_alert: (await getSet('signup_alert')) !== '0' });

  /* ---------- information the page needs on every load ---------- */
  async function publicInfo() {
    const s = await settings().catch(() => ({}));
    return { mailOn: mail.ready(), announce: s.announce_on && s.announce_text ? { text: s.announce_text, kind: s.announce_kind } : null, maintenance: s.maint_on ? { msg: s.maint_msg || 'We are doing quick maintenance. Please check back in a few minutes.' } : null };
  }
  async function meInfo(u) {
    const base = await publicInfo(); let unread = 0, emailVerified = true, refBonus = 0;
    if (await ready()) {
      unread = (await q('SELECT COUNT(*) n FROM notifs WHERE uid=? AND seen=0', u.id)).n;
      emailVerified = !!(await q('SELECT email_verified v FROM users WHERE id=?', u.id)).v;
      refBonus = num(await getSet('referral_bonus'), 0);
    }
    return { ...base, unread, emailVerified, refBonus, proReady: OK };
  }

  /* ---------- hooks the main server calls ---------- */
  async function onRegister(req, id, { email, name, ref }) {
    if (!(await ready())) return;
    try {
      let code = refCode();
      for (let i = 0; i < 4; i++) { try { await run('UPDATE users SET ref_code=? WHERE id=?', code, id); break; } catch { code = refCode(); } }
      if (ref) { const r = await q('SELECT id FROM users WHERE ref_code=? AND id<>? AND active=1', String(ref).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12), id); if (r) await run('UPDATE users SET referred_by=? WHERE id=?', r.id, id); }
      await notify(id, 'welcome', 'Welcome to DEBONE Digital Hub', 'Fund your wallet to start verifying. Open the Guide for a quick tour.', '#/guide');
      if (mail.ready()) {
        const t = await makeToken(id, 'verify', 3 * 24 * 60), m = mail.layout({ title: 'Welcome, ' + esc((name || '').split(' ')[0] || 'friend'), intro: 'Your DEBONE Digital Hub account is ready.', lines: ['Please confirm your email address. It lets us send you receipts and helps you get back in if you ever forget your password.'], button: { label: 'Confirm my email', url: site(req) + '/app?verify=' + t }, note: 'The link works for 3 days.' });
        await soon(mail.send({ to: email, subject: 'Welcome to DEBONE Digital Hub: confirm your email', html: m.html, text: m.text }));
      }
    } catch (e) { console.error('onRegister', e.message); }
  }
  async function onLog(uid, svc, amt, status) {
    if (!OK) return;
    try {
      if (status === 'credited' && amt > 0) {
        await notify(uid, 'wallet', 'Wallet funded', N(amt) + ' was added to your wallet' + (svc && !/referral/i.test(svc) ? ' (' + svc + ')' : '') + '.', '#/transactions');
        await emailUser(uid, N(amt) + ' added to your DEBONE wallet', { title: 'Wallet funded', intro: N(amt) + ' has been added to your wallet.', lines: [esc(svc || 'Wallet funding')], button: { label: 'Open my wallet', url: site() + '/app#/wallet' } });
      } else if (status === 'refunded' && amt > 0) {
        await notify(uid, 'refund', 'Refund received', N(amt) + ' was returned to your wallet for ' + (svc || 'a failed order') + '.', '#/transactions');
        await emailUser(uid, N(amt) + ' refunded to your DEBONE wallet', { title: 'Refund received', intro: N(amt) + ' was returned to your wallet.', lines: ['Reason: ' + esc(svc || 'an order that could not be completed') + '. You were not charged for it.'] });
      } else if (status === 'success' && amt < 0) {
        const u = await q('SELECT id,bal,referred_by,ref_paid,active FROM users WHERE id=?', uid); if (!u) return;
        const bonus = num(await getSet('referral_bonus'), 0);
        const refMin = num(await getSet('referral_min'), 300); // anti-farming: tiny throw-away orders never pay a bonus
        let refOk = bonus > 0 && u.referred_by && !u.ref_paid && /^(?!Referral)/.test(svc || '') && -amt >= refMin;
        if (refOk) { const n30 = (await q("SELECT COUNT(*) n FROM tx WHERE uid=? AND svc='Referral bonus' AND status='credited' AND at > now() - interval '30 days'", u.referred_by)).n; if (Number(n30) >= 20) refOk = false; } // and one inviter can earn at most 20 bonuses a month
        if (refOk) { // the person who invited them earns a one-time bonus on their first completed order
          if ((await run('UPDATE users SET ref_paid=1 WHERE id=? AND ref_paid=0', uid)).changes) {
            const ok = await tx(async X => { const r = await X.run('UPDATE users SET bal=bal+? WHERE id=? AND active=1', bonus, u.referred_by); if (!r.changes) return false; await X.run('INSERT INTO tx(uid,svc,amt,status) VALUES(?,?,?,?)', u.referred_by, 'Referral bonus', bonus, 'credited'); return true; });
            if (ok) { await notify(u.referred_by, 'wallet', 'Referral bonus earned', 'Someone you invited completed their first order. ' + N(bonus) + ' was added to your wallet.', '#/referrals'); await emailUser(u.referred_by, 'You earned ' + N(bonus) + ' referral bonus', { title: 'Referral bonus earned', intro: N(bonus) + ' was added to your wallet because someone you invited completed their first order.', button: { label: 'See my referrals', url: site() + '/app#/referrals' } }); }
          }
        }
        const low = num(await getSet('low_bal'), 500);
        if (low > 0 && u.bal < low && !(await q("SELECT 1 x FROM notifs WHERE uid=? AND kind='low' AND at > now() - interval '24 hour'", uid)))
          { await notify(uid, 'low', 'Low wallet balance', 'Your balance is ' + N(u.bal) + '. Top up so your next order does not fail.', '#/deposit'); await emailUser(uid, 'Your DEBONE wallet is running low', { title: 'Your wallet is running low', intro: 'Your balance is <b>' + esc(N(u.bal)) + '</b>.', lines: ['Top up now so your next order does not fail.'], button: { label: 'Fund my wallet', url: site() + '/app#/deposit' } }); }
      }
    } catch (e) { console.error('onLog', e.message); }
  }
  async function onAgentDecision(uid, approve, reason) {
    if (!(await ready())) return;
    if (approve) { await notify(uid, 'agent', 'You are now a verified agent', 'Agent prices now apply to your account automatically.', '#/dashboard'); await emailUser(uid, 'Your agent application is approved', { title: 'You are a verified agent', intro: 'Good news: your agent application was approved.', lines: ['Agent prices now apply to your account automatically, including NIN modification and attestation requests for your customers. You can also use services reserved for agents.'], button: { label: 'Open my dashboard', url: site() + '/app#/dashboard' } }); }
    else { await notify(uid, 'agent', 'Agent application not approved', reason || 'Please check the reason and apply again.', '#/agent'); await emailUser(uid, 'About your agent application', { title: 'Agent application not approved', intro: 'We could not approve your agent application this time.', lines: ['Reason: ' + esc(reason || 'not stated'), 'You can fix this and apply again from the Agent Verification page. Until then you can use every service at the customer price.'], button: { label: 'Apply again', url: site() + '/app#/agent' } }); }
  }
  async function onPasswordChanged(uid) {
    if (!(await ready())) return;
    await notify(uid, 'security', 'Your password was changed', 'If this was not you, reset your password now and contact support.', '#/security');
    await emailUser(uid, 'Your DEBONE password was changed', { title: 'Your password was changed', intro: 'The password on your account was just changed and every other device was signed out.', lines: ['If you did this, there is nothing more to do.', '<b>If you did not</b>, reset your password immediately and contact support.'] });
  }
  let lastErrMail = 0;
  async function captureError(err, req) {
    try {
      await audit('system', 'error', ((req && req.method + ' ' + req.path + ': ') || '') + String(err && err.message || err).slice(0, 200));
      if (ADMIN_EMAIL && mail.ready() && Date.now() - lastErrMail > 15 * 60e3) {
        lastErrMail = Date.now(); const m = mail.layout({ title: 'Something broke on your site', intro: 'The server hit an unexpected error.', lines: [esc(((req && req.method + ' ' + req.path) || 'background job') + ': ' + String(err && err.message || err).slice(0, 300)), 'Open Admin, then System, to see the recent errors. You get at most one of these emails every 15 minutes.'] });
        await soon(mail.send({ to: ADMIN_EMAIL, subject: 'DEBONE site error', html: m.html, text: m.text }));
      }
    } catch {}
  }
  const gate = wrap(async (req, res, next) => { // maintenance mode: stops paid actions for everyone but the admin; funding and reading stay open
    if ((await getSet('maint_on')) !== '1') return next();
    const uid = req.session && req.session.uid, u = uid && await q('SELECT email FROM users WHERE id=?', uid);
    if (u && isAdmin(u.email)) return next();
    res.json({ ok: false, maintenance: true, msg: (await getSet('maint_msg')) || 'We are doing quick maintenance. Please try again in a few minutes. Your wallet is safe.' });
  });

  /* ---------- forgot password, reset and email verification ---------- */
  const SENT = { ok: true, msg: 'If that email has an account, we have sent a link to reset the password. It works for 30 minutes. Check your spam folder too.' };
  app.post('/api/pw/forgot', limit('forgot', 8, 15 * 60e3), need, wrap(async (req, res) => {
    const email = String(req.body.email || '').trim().toLowerCase().slice(0, 120);
    if (!/^\S+@\S+\.\S+$/.test(email)) return res.json({ ok: false, msg: 'Enter the email address of your account.' });
    if (!mail.ready()) return res.json({ ok: false, msg: 'Password reset by email is not switched on yet. Please contact support and we will reset it for you.' });
    if (!(await hit('forgotmail:' + email + ':' + req.ip, 3, 60 * 60e3)) || !(await hit('forgotmailall:' + email, 12, 60 * 60e3))) return res.json(SENT); // per address+IP so a stranger cannot use up the owner's reset emails
    const u = await q('SELECT id,name FROM users WHERE email=? AND active=1', email);
    if (u) {
      const t = await makeToken(u.id, 'reset', 30), m = mail.layout({ title: 'Reset your password', intro: 'We received a request to reset the password of your DEBONE Digital Hub account.', button: { label: 'Choose a new password', url: site(req) + '/app?reset=' + t }, note: 'This link works once and expires in 30 minutes. If you did not ask for it, ignore this email: your password stays the same.' });
      await soon(mail.send({ to: email, subject: 'Reset your DEBONE password', html: m.html, text: m.text }));
    }
    res.json(SENT);
  }));
  app.post('/api/pw/reset', limit('reset', 10, 15 * 60e3), need, wrap(async (req, res) => {
    const pass = String(req.body.pass || '');
    if (pass.length < 8 || pass.length > 100) return res.json({ ok: false, msg: 'Password must be 8 to 100 characters.' });
    const uid = await useToken(String(req.body.token || ''), 'reset');
    if (!uid) return res.json({ ok: false, msg: 'This reset link is not valid or has expired. Ask for a new one.' });
    await run('UPDATE users SET pass=?, email_verified=1 WHERE id=?', await bcrypt.hash(pass, 10), uid); // opening the emailed link also proves the address is theirs
    await killSessions(uid); await onPasswordChanged(uid); await audit('system', 'password_reset', 'user #' + uid + ' reset the password by email');
    res.json({ ok: true, msg: 'Your password was changed. You can sign in now.' });
  }));
  app.post('/api/email/verify', limit('verify', 20, 15 * 60e3), need, wrap(async (req, res) => {
    const uid = await useToken(String(req.body.token || ''), 'verify');
    if (!uid) return res.json({ ok: false, msg: 'This confirmation link is not valid or has expired. Sign in and ask for a new one.' });
    await run('UPDATE users SET email_verified=1 WHERE id=?', uid); await notify(uid, 'security', 'Email confirmed', 'Thank you. We can now send your receipts and reset links to this address.');
    res.json({ ok: true, msg: 'Email confirmed. Thank you.' });
  }));
  app.post('/api/email/resend', auth, limit('resend', 5, 60 * 60e3), need, wrap(async (req, res) => {
    if (!mail.ready()) return res.json({ ok: false, msg: 'Email is not switched on yet.' });
    if ((await q('SELECT email_verified v FROM users WHERE id=?', req.user.id)).v) return res.json({ ok: true, msg: 'Your email is already confirmed.' });
    const t = await makeToken(req.user.id, 'verify', 3 * 24 * 60), m = mail.layout({ title: 'Confirm your email', intro: 'Tap the button to confirm this email address for your DEBONE Digital Hub account.', button: { label: 'Confirm my email', url: site(req) + '/app?verify=' + t }, note: 'The link works for 3 days.' });
    const r = await soon(mail.send({ to: req.user.email, subject: 'Confirm your DEBONE email', html: m.html, text: m.text }));
    res.json(r.ok ? { ok: true, msg: 'Sent. Check your inbox and spam folder.' } : { ok: false, msg: 'We could not send the email right now. Please try again in a few minutes.' });
  }));

  /* ---------- notifications ---------- */
  app.post('/api/notifs', auth, need, wrap(async (req, res) => {
    const rows = await all('SELECT id,kind,title,body,link,seen,at FROM notifs WHERE uid=? ORDER BY id DESC LIMIT 40', req.user.id);
    res.json({ ok: true, rows, unread: (await q('SELECT COUNT(*) n FROM notifs WHERE uid=? AND seen=0', req.user.id)).n });
  }));
  app.post('/api/notifs/read', auth, need, wrap(async (req, res) => {
    if (req.body.all) await run('UPDATE notifs SET seen=1 WHERE uid=? AND seen=0', req.user.id); else await run('UPDATE notifs SET seen=1 WHERE uid=? AND id=?', req.user.id, num(req.body.id, 0));
    res.json({ ok: true, unread: (await q('SELECT COUNT(*) n FROM notifs WHERE uid=? AND seen=0', req.user.id)).n });
  }));

  /* ---------- receipts and statements ---------- */
  app.post('/api/receipt', auth, wrap(async (req, res) => {
    const t = await q('SELECT id,svc,amt,status,at FROM tx WHERE id=? AND uid=?', num(req.body.id, 0), req.user.id);
    if (!t) return res.json({ ok: false, msg: 'Receipt not found.' });
    res.json({ ok: true, receipt: { no: receiptNo(t.id), at: t.at, svc: t.svc, amt: t.amt, status: t.status, name: req.user.name || '', email: req.user.email, phone: req.user.phone || '' } });
  }));
  app.post('/api/statement', auth, limit('statement', 20, 60 * 60e3), wrap(async (req, res) => {
    const ok = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) && !isNaN(Date.parse(s));
    const from = ok(req.body.from) ? req.body.from : new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10), to = ok(req.body.to) ? req.body.to : new Date().toISOString().slice(0, 10);
    const rows = await all("SELECT id,svc,amt,status,at FROM tx WHERE uid=? AND at >= ?::date AND at < (?::date + 1) ORDER BY id LIMIT 5000", req.user.id, from, to);
    const sum = f => rows.filter(f).reduce((a, r) => a + r.amt, 0);
    res.json({ ok: true, from, to, name: req.user.name || '', email: req.user.email, phone: req.user.phone || '', rows: rows.map(r => ({ ...r, no: receiptNo(r.id) })), totals: { in: sum(r => r.amt > 0), out: -sum(r => r.amt < 0), count: rows.length }, truncated: rows.length >= 5000 });
  }));

  /* ---------- support tickets ---------- */
  const CATS = ['Wallet or payment', 'A failed or wrong order', 'Verification result', 'Agent account', 'Something else'];
  const tview = t => ({ id: t.id, subject: t.subject, category: t.category, status: t.status, at: t.at, upd: t.upd, email: t.email, name: t.name });
  app.post('/api/tickets/list', auth, need, wrap(async (req, res) => res.json({ ok: true, cats: CATS, rows: (await all('SELECT id,subject,category,status,at,upd FROM tickets WHERE uid=? ORDER BY upd DESC LIMIT 100', req.user.id)).map(tview) })));
  app.post('/api/tickets/new', auth, limit('tknew', 6, 60 * 60e3), need, wrap(async (req, res) => {
    const subject = String(req.body.subject || '').trim(), body = String(req.body.body || '').trim(), category = CATS.includes(req.body.category) ? req.body.category : CATS[4];
    if (subject.length < 4 || subject.length > 100) return res.json({ ok: false, msg: 'Write a short subject (4 to 100 letters).' });
    if (body.length < 10 || body.length > 2000) return res.json({ ok: false, msg: 'Describe the problem in 10 to 2000 letters. Include the phone number, meter number or date if it helps.' });
    if ((await q("SELECT COUNT(*) n FROM tickets WHERE uid=? AND status<>'closed'", req.user.id)).n >= 8) return res.json({ ok: false, msg: 'You already have several open tickets. Please wait for replies or close the ones you no longer need.' });
    const id = await tx(async X => { const t = (await X.run('INSERT INTO tickets(uid,subject,category) VALUES(?,?,?) RETURNING id', req.user.id, subject, category)).rows[0].id; await X.run('INSERT INTO ticket_msgs(tid,uid,staff,body) VALUES(?,?,0,?)', t, req.user.id, body); return t; });
    const a = ADMIN_EMAIL && await q('SELECT id FROM users WHERE lower(email)=?', ADMIN_EMAIL);
    if (a) await notify(a.id, 'ticket', 'New support ticket', subject + ' (' + req.user.email + ')', '#/a/tickets');
    if (ADMIN_EMAIL && mail.ready()) { const m = mail.layout({ title: 'New support ticket #' + id, intro: esc(subject), lines: ['From: ' + esc(req.user.email) + ' · ' + esc(category), esc(body).slice(0, 600).replace(/\n/g, '<br>')], button: { label: 'Reply in Admin', url: site(req) + '/app#/a/tickets' } }); await soon(mail.send({ to: ADMIN_EMAIL, subject: 'Support ticket #' + id + ': ' + subject.slice(0, 60), html: m.html, text: m.text })); }
    await emailUser(req.user.id, 'We received your support ticket #' + id, { title: 'We received your message', intro: 'Your ticket #' + id + ' "' + esc(subject) + '" is with our support team.', lines: ['We will reply in the app and by email.'], button: { label: 'Open the ticket', url: site(req) + '/app#/support/' + id } });
    res.json({ ok: true, id, msg: 'Ticket sent. We will reply here and by email.' });
  }));
  async function thread(t) { return all('SELECT id,staff,body,at FROM ticket_msgs WHERE tid=? ORDER BY id', t.id); }
  app.post('/api/tickets/get', auth, need, wrap(async (req, res) => {
    const t = await q('SELECT id,subject,category,status,at,upd FROM tickets WHERE id=? AND uid=?', num(req.body.id, 0), req.user.id); if (!t) return res.json({ ok: false, msg: 'Ticket not found.' });
    res.json({ ok: true, ticket: tview(t), msgs: await thread(t) });
  }));
  app.post('/api/tickets/reply', auth, limit('tkreply', 20, 60 * 60e3), need, wrap(async (req, res) => {
    const body = String(req.body.body || '').trim(), t = await q('SELECT id,subject FROM tickets WHERE id=? AND uid=?', num(req.body.id, 0), req.user.id);
    if (!t) return res.json({ ok: false, msg: 'Ticket not found.' }); if (body.length < 2 || body.length > 2000) return res.json({ ok: false, msg: 'Write your message (up to 2000 letters).' });
    await run('INSERT INTO ticket_msgs(tid,uid,staff,body) VALUES(?,?,0,?)', t.id, req.user.id, body); await run("UPDATE tickets SET status='open', upd=now() WHERE id=?", t.id);
    const a = ADMIN_EMAIL && await q('SELECT id FROM users WHERE lower(email)=?', ADMIN_EMAIL); if (a) await notify(a.id, 'ticket', 'Customer replied', t.subject, '#/a/tickets');
    res.json({ ok: true });
  }));
  app.post('/api/tickets/close', auth, need, wrap(async (req, res) => { await run("UPDATE tickets SET status='closed', upd=now() WHERE id=? AND uid=?", num(req.body.id, 0), req.user.id); res.json({ ok: true }); }));
  app.post('/api/admin/tickets/list', adm, need, wrap(async (req, res) => {
    const st = ['open', 'answered', 'closed'].includes(req.body.status) ? req.body.status : null;
    res.json({ ok: true, rows: (await all('SELECT t.id,t.subject,t.category,t.status,t.at,t.upd,u.email,u.name FROM tickets t JOIN users u ON u.id=t.uid ' + (st ? 'WHERE t.status=? ' : '') + "ORDER BY (t.status='open') DESC, t.upd DESC LIMIT 200", ...(st ? [st] : []))).map(tview), open: (await q("SELECT COUNT(*) n FROM tickets WHERE status='open'")).n });
  }));
  app.post('/api/admin/tickets/get', adm, need, wrap(async (req, res) => {
    const t = await q('SELECT t.id,t.subject,t.category,t.status,t.at,t.upd,u.email,u.name,u.phone,u.bal FROM tickets t JOIN users u ON u.id=t.uid WHERE t.id=?', num(req.body.id, 0)); if (!t) return res.json({ ok: false, msg: 'Ticket not found.' });
    res.json({ ok: true, ticket: { ...tview(t), phone: t.phone, bal: t.bal }, msgs: await thread(t) });
  }));
  app.post('/api/admin/tickets/reply', adm, limit('tkadm', 120, 60 * 60e3), need, wrap(async (req, res) => {
    const body = String(req.body.body || '').trim(), t = await q('SELECT id,uid,subject FROM tickets WHERE id=?', num(req.body.id, 0));
    if (!t) return res.json({ ok: false, msg: 'Ticket not found.' }); if (body.length < 2 || body.length > 2000) return res.json({ ok: false, msg: 'Write the reply (up to 2000 letters).' });
    await run('INSERT INTO ticket_msgs(tid,uid,staff,body) VALUES(?,?,1,?)', t.id, req.user.id, body); await run("UPDATE tickets SET status=?, upd=now() WHERE id=?", req.body.close ? 'closed' : 'answered', t.id);
    await notify(t.uid, 'ticket', 'Support replied to your ticket', t.subject, '#/support/' + t.id);
    await emailUser(t.uid, 'Reply to your support ticket: ' + t.subject.slice(0, 60), { title: 'We replied to your ticket', intro: esc(t.subject), lines: [esc(body).replace(/\n/g, '<br>')], button: { label: 'Open the ticket', url: site(req) + '/app#/support/' + t.id } });
    res.json({ ok: true });
  }));
  app.post('/api/admin/tickets/close', adm, need, wrap(async (req, res) => { await run("UPDATE tickets SET status='closed', upd=now() WHERE id=?", num(req.body.id, 0)); res.json({ ok: true }); }));

  /* ---------- referrals ---------- */
  app.post('/api/referral', auth, need, wrap(async (req, res) => {
    let u = await q('SELECT ref_code FROM users WHERE id=?', req.user.id);
    for (let i = 0; !u.ref_code && i < 5; i++) { try { await run('UPDATE users SET ref_code=? WHERE id=? AND ref_code IS NULL', refCode(), req.user.id); } catch {} u = await q('SELECT ref_code FROM users WHERE id=?', req.user.id); }
    const rows = await all("SELECT name,email,created,ref_paid FROM users WHERE referred_by=? ORDER BY id DESC LIMIT 100", req.user.id);
    const mask = e => { const [a, b] = String(e).split('@'); return a.slice(0, 2) + '***@' + (b || ''); };
    const earned = (await q("SELECT COALESCE(SUM(amt),0) n FROM tx WHERE uid=? AND svc='Referral bonus' AND status='credited'", req.user.id)).n;
    res.json({ ok: true, code: u.ref_code, link: site(req) + '/app?signup=1&ref=' + u.ref_code, bonus: num(await getSet('referral_bonus'), 0), earned, rows: rows.map(r => ({ who: (r.name || '').split(' ')[0] || mask(r.email), at: r.created, paid: !!r.ref_paid })) });
  }));

  /* ---------- download my data, delete my account ---------- */
  app.post('/api/account/export', auth, limit('export', 5, 60 * 60e3), wrap(async (req, res) => {
    const id = req.user.id, ok = await ready();
    const out = { exported_at: new Date().toISOString(), profile: await q('SELECT id,name,email,phone,created,agent_status' + (ok ? ',email_verified,ref_code' : '') + ' FROM users WHERE id=?', id),
      details: await all('SELECT gender,dob,state,city,address FROM profiles WHERE uid=?', id).catch(() => []),
      wallet_history: await all('SELECT id,svc,amt,status,at FROM tx WHERE uid=? ORDER BY id', id), requests: await all('SELECT id,label,price,status,at FROM reqs WHERE uid=? ORDER BY id', id),
      funding_transfers: await all('SELECT ref,amt,credited,status,at FROM transfers WHERE uid=? ORDER BY id', id), card_payments: await all('SELECT ref,amt,status,at FROM pay WHERE uid=? ORDER BY at', id),
      wallet_to_wallet_transfers: await all('SELECT ref,CASE WHEN from_uid=? THEN \'sent\' ELSE \'received\' END AS direction,amt,note,at FROM wallet_transfers WHERE from_uid=? OR to_uid=? ORDER BY id', id, id, id).catch(() => []),
      agent_application: await all('SELECT business,phone,address,state,regno,status,at FROM agent_apps WHERE uid=? ORDER BY id', id), note: 'Verification results are kept for 30 days and then deleted automatically. Open My Results to download any you still need.' };
    if (ok) { out.support_tickets = []; for (const t of await all('SELECT id,subject,category,status,at FROM tickets WHERE uid=? ORDER BY id', id)) out.support_tickets.push({ ...t, messages: await all('SELECT staff,body,at FROM ticket_msgs WHERE tid=? ORDER BY id', t.id) }); }
    res.json({ ok: true, data: out });
  }));
  app.post('/api/account/delete', auth, limit('acctdel', 5, 60 * 60e3), need, wrap(async (req, res) => {
    if (req.user.admin) return res.json({ ok: false, msg: 'The super admin account cannot be deleted here.' });
    const u = await q('SELECT id,email,pass,bal,totp_on,totp_secret,totp_last FROM users WHERE id=?', req.user.id);
    if (!(await bcrypt.compare(String(req.body.pass || ''), u.pass))) return res.json({ ok: false, msg: 'Your password is wrong.' });
    if (u.totp_on && !ctx.totpCheck(u.totp_secret, String(req.body.code || '').replace(/\s/g, ''), u.totp_last)) return res.json({ ok: false, needCode: true, msg: 'Enter the 6-digit code from your authenticator app.' });
    if (u.bal > 0) return res.json({ ok: false, msg: 'Your wallet still holds ' + N(u.bal) + '. Use it, or contact support to withdraw it, before deleting your account.' });
    if ((await q("SELECT COUNT(*) n FROM reqs WHERE uid=? AND status IN ('pending','review')", u.id)).n || (await q("SELECT COUNT(*) n FROM transfers WHERE uid=? AND status IN ('awaiting_transfer','awaiting_proof','proof_uploaded','whatsapp_sent')", u.id)).n)
      return res.json({ ok: false, msg: 'You still have an order or funding that is being processed. Wait for it to finish, then try again.' });
    if (req.body.confirm !== 'DELETE') return res.json({ ok: false, msg: 'Type DELETE to confirm.' });
    const old = u.email, rnd = crypto.randomBytes(16).toString('hex');
    await tx(async X => {
      for (const t of ['results', 'notifs', 'tokens', 'agent_apps', 'tickets']) await X.run('DELETE FROM ' + t + ' WHERE uid=?', u.id);
      await X.run("DELETE FROM settings WHERE k='payf:'||?::int", u.id);
      await X.run('UPDATE transfers SET proof=NULL WHERE uid=?', u.id); await X.run('DELETE FROM sess WHERE uid=?', u.id);
      if ((await X.q("SELECT to_regclass('profiles') t")).t) await X.run('DELETE FROM profiles WHERE uid=?', u.id);
      await X.run("UPDATE users SET name='Deleted user', email=?, phone=NULL, pass=?, active=0, totp_on=0, totp_secret=NULL, agent_status='none', ref_code=NULL, deleted_at=now() WHERE id=?", 'deleted-' + u.id + '@deleted.invalid', await bcrypt.hash(rnd, 10), u.id);
    });
    await audit('system', 'account_deleted', 'user #' + u.id + ' deleted their own account');
    if (mail.ready()) { const m = mail.layout({ title: 'Your account was deleted', intro: 'Your DEBONE Digital Hub account and personal details have been removed.', lines: ['Wallet and payment records are kept without your name or contact details, as financial rules require. If you did not do this, contact support at once.'] }); await soon(mail.send({ to: old, subject: 'Your DEBONE account was deleted', html: m.html, text: m.text })); }
    req.session.destroy(() => res.clearCookie('dv.sid').json({ ok: true, msg: 'Your account was deleted.' }));
  }));

  /* ---------- admin: announcements, maintenance, referral, system health, backup ---------- */
  app.post('/api/admin/announce/get', adm, wrap(async (req, res) => res.json({ ok: true, ...(await settings()) })));
  app.post('/api/admin/announce/set', adm, wrap(async (req, res) => {
    const b = req.body, text = String(b.announce_text || '').trim().slice(0, 300), kind = ['info', 'warn', 'good'].includes(b.announce_kind) ? b.announce_kind : 'info';
    const bonus = Math.max(0, Math.min(5000, Math.floor(num(b.referral_bonus, 0)))), low = Math.max(0, Math.min(100000, Math.floor(num(b.low_bal, 500))));
    if (b.announce_on && !text) return res.json({ ok: false, msg: 'Write the announcement text first.' });
    await setSet('announce_on', b.announce_on ? '1' : '0'); await setSet('announce_text', text); await setSet('announce_kind', kind);
    await setSet('maint_on', b.maint_on ? '1' : '0'); await setSet('maint_msg', String(b.maint_msg || '').trim().slice(0, 200));
    if (b.signup_alert !== undefined) await setSet('signup_alert', b.signup_alert ? '1' : '0'); if (b.referral_min !== undefined) await setSet('referral_min', String(Math.max(0, Math.min(100000, Math.floor(num(b.referral_min, 300)))))); await setSet('referral_bonus', String(bonus)); await setSet('low_bal', String(low));
    await audit(req.user.email, 'site_notice', 'announcement ' + (b.announce_on ? 'on' : 'off') + ', maintenance ' + (b.maint_on ? 'ON' : 'off') + ', referral bonus ' + bonus + ', low balance alert ' + low);
    res.json({ ok: true, msg: 'Saved.' });
  }));
  app.post('/api/admin/system', adm, wrap(async (req, res) => {
    const ok = await ready();
    const dbOk = await q('SELECT 1 n').then(() => true, () => false);
    res.json({ ok: true, version: '5.0', proReady: ok, db: dbOk,
      mail: { ready: mail.ready(), provider: mail.provider() || 'none' },
      env: { site: /^https:\/\/(?!yourdomain\.com)/i.test(E.BASE_URL || ''), verify: !!E.VP_API_KEY, easyaccess: !!E.EA_API_KEY, paystack: !!E.PAYSTACK_SECRET, cron: !!E.CRON_SECRET, mail: mail.ready() },
      mails: ok ? await all('SELECT at,to_email,subject,status,err FROM mail_log ORDER BY id DESC LIMIT 15') : [],
      errors: await all("SELECT at,detail FROM admin_log WHERE action='error' ORDER BY id DESC LIMIT 15"),
      counts: { users: (await q('SELECT COUNT(*) n FROM users WHERE active=1')).n, openTickets: ok ? (await q("SELECT COUNT(*) n FROM tickets WHERE status='open'")).n : 0 } });
  }));
  app.post('/api/admin/mailtest', adm, limit('mailtest', 5, 10 * 60e3), wrap(async (req, res) => {
    if (!mail.ready()) return res.json({ ok: false, msg: 'No email service is set up yet. Add BREVO_API_KEY (or RESEND_API_KEY) and MAIL_FROM in Vercel, then redeploy.' });
    const m = mail.layout({ title: 'Email is working', intro: 'This is a test email from your DEBONE Digital Hub admin page.', lines: ['Receipts, reset links and notices will reach your customers the same way.'] });
    const r = await mail.send({ to: req.user.email, subject: 'DEBONE test email', html: m.html, text: m.text });
    res.json(r.ok ? { ok: true, msg: 'Sent to ' + req.user.email + '. Check your inbox and spam folder.' } : { ok: false, msg: 'The email service refused it: ' + (r.err || 'unknown reason') });
  }));
  app.post('/api/admin/backup', adm, limit('backup', 4, 60 * 60e3), wrap(async (req, res) => {
    const ok = await ready(), cap = 'LIMIT 200000';
    const data = { made_at: new Date().toISOString(), note: 'Keep this file private. It holds customer details and wallet history. Passwords, secrets, ID documents and payment proofs are NOT included.',
      users: await all('SELECT id,name,email,phone,bal,active,agent_status,created' + (ok ? ',email_verified,ref_code,referred_by,deleted_at' : '') + ' FROM users ORDER BY id ' + cap),
      wallet_history: await all('SELECT id,uid,svc,amt,status,at FROM tx ORDER BY id ' + cap), card_payments: await all('SELECT ref,uid,amt,charged,status,at FROM pay ORDER BY at ' + cap),
      requests: await all('SELECT id,uid,svc,label,ref,price,status,input,at FROM reqs ORDER BY id ' + cap), bank_transfers: await all('SELECT ref,uid,amt,credited,status,reason,decided_by,at FROM transfers ORDER BY id ' + cap),
      prices: await all('SELECT * FROM prices ORDER BY k'), agent_applications: await all('SELECT id,uid,business,phone,address,state,regno,status,reason,decided_by,at FROM agent_apps ORDER BY id ' + cap),
      settings: await all("SELECT k,v FROM settings WHERE k NOT IN ('secret','book_form') AND k NOT LIKE 'bulk:%' AND k NOT LIKE '%key%' AND k NOT LIKE '%secret%' AND k NOT LIKE '%token%'"), admin_log: await all('SELECT id,at,admin,action,detail FROM admin_log ORDER BY id DESC LIMIT 5000') };
    data.wallet_to_wallet_transfers = await all('SELECT ref,from_uid,to_uid,amt,note,at FROM wallet_transfers ORDER BY id ' + cap).catch(() => []);
    if (ok) { data.tickets = await all('SELECT * FROM tickets ORDER BY id ' + cap); data.ticket_messages = await all('SELECT * FROM ticket_msgs ORDER BY id ' + cap); }
    await audit(req.user.email, 'backup_downloaded', Object.entries(data).filter(([, v]) => Array.isArray(v)).map(([k, v]) => k + ':' + v.length).join(' '));
    res.json({ ok: true, data });
  }));

  /* ---------- reminders for accounts that were opened but never used ---------- */
  const unsubTok = uid => crypto.createHmac('sha256', String(ctx.secret ? ctx.secret() : E.SESSION_SECRET || 'x')).update('unsub:' + uid).digest('hex').slice(0, 32);
  app.get('/api/unsub', limit('unsub', 30, 15 * 60e3), need, wrap(async (req, res) => {
    const uid = Number(req.query.u) || 0, t = String(req.query.t || ''), good = unsubTok(uid);
    const ok = uid > 0 && t.length === good.length && crypto.timingSafeEqual(Buffer.from(t), Buffer.from(good));
    if (ok) await setSet('nomail:' + uid, '1');
    res.set({ 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }).status(ok ? 200 : 400).send('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>DEBONE reminders</title><body style="font-family:Arial,sans-serif;max-width:460px;margin:60px auto;padding:0 18px;color:#2a2840"><h2>' + (ok ? 'You are unsubscribed' : 'This link is not valid') + '</h2><p>' + (ok ? 'We will not send you reminder emails any more. You will still get important emails about your account, payments and security.' : 'Please use the link from the latest email, or contact support.') + '</p><p><a href="/">Back to DEBONE</a></p></body>');
  }));
  /* When: never funded after 3, 14 and 45 days; funded but quiet for 30 and 90 days; unconfirmed email after 2 days.
     One reminder per run at most per person, at least 7 days apart, never after they opt out, at most 40 emails per run. */
  const STAGES = {
    verify2: u => !u.ev && u.age >= 2 && u.age < 3, n3: u => !u.funded && u.age >= 3 && u.age < 14, n14: u => !u.funded && u.age >= 14 && u.age < 45, n45: u => !u.funded && u.age >= 45,
    i30: u => u.funded && u.idle >= 30 && u.idle < 90, i90: u => u.funded && u.idle >= 90 };
  async function runNudges() {
    const out = { sent: 0 };
    if (!OK || !mail.ready() || !inMailHours(E)) return out;
    const last = Number(await getSet('nudge_last')) || 0; if (Date.now() - last < 6 * 36e5) return out; // look at most every 6 hours
    await setSet('nudge_last', String(Date.now()));
    const rows = await all(`SELECT u.id,u.name,u.email,u.bal,u.email_verified ev,(now()::date - u.created::date) age,
        (now()::date - COALESCE((SELECT MAX(at) FROM tx WHERE uid=u.id), u.created)::date) idle,
        EXISTS(SELECT 1 FROM tx WHERE uid=u.id AND amt>0 AND status='credited' AND svc NOT LIKE 'Referral%') funded
      FROM users u WHERE u.active=1 AND u.deleted_at IS NULL AND u.email NOT LIKE '%@deleted.invalid' AND COALESCE(u.agent_status,'')<>'staff' AND lower(u.email)<>? AND u.created > now() - interval '400 days'
      ORDER BY u.id DESC LIMIT 400`, ADMIN_EMAIL || '-');
    for (const u of rows) {
      if (out.sent >= 40) break;
      const st = Object.keys(STAGES).find(k => STAGES[k](u)); if (!st) continue;
      if (await q("SELECT 1 x FROM notifs WHERE uid=? AND (kind=? OR (kind LIKE 'nudge\\_%' AND at > now() - interval '7 day'))", u.id, 'nudge_' + st)) continue;
      if (await getSet('nomail:' + u.id)) continue;
      const first = esc((u.name || '').split(' ')[0] || 'there'), base = site(), un = base + '/api/unsub?u=' + u.id + '&t=' + unsubTok(u.id);
      const note = 'You get this because you created a DEBONE account. <a href="' + esc(un) + '">Stop these reminders</a>. We will still send important account and payment emails.';
      let subject, args, inapp;
      if (st === 'verify2') { const t = await makeToken(u.id, 'verify', 3 * 24 * 60); subject = 'Please confirm your email'; inapp = 'Confirm your email so you can always recover your account.'; args = { title: 'Confirm your email', intro: 'Hi ' + first + ', one small step is left.', lines: ['Confirming your email lets us send receipts and helps you get back in if you forget your password.'], button: { label: 'Confirm my email', url: base + '/app?verify=' + t } }; }
      else if (st === 'n3') { subject = 'Your DEBONE wallet is ready'; inapp = 'Fund your wallet to start verifying, paying bills and buying data.'; args = { title: 'Your wallet is ready', intro: 'Hi ' + first + ', your DEBONE account is open but you have not added money yet.', lines: ['Fund your wallet in a minute by card or bank transfer, then verify NIN or BVN, buy data and airtime, pay bills or send money to a friend.'], button: { label: 'Fund my wallet', url: base + '/app#/deposit' } }; }
      else if (st === 'n14') { subject = 'Need help getting started on DEBONE?'; inapp = 'Need help? Open the Guide or message support.'; args = { title: 'Need a hand getting started?', intro: 'Hi ' + first + ', we noticed you have not used your account yet.', lines: ['Open the Guide for a two-minute tour, or message support from inside the app. We reply fast.'], button: { label: 'Open the Guide', url: base + '/app#/guide' } }; }
      else if (st === 'n45') { subject = 'Your DEBONE account is waiting'; inapp = 'Your account is still here whenever you need it.'; args = { title: 'Your account is still here', intro: 'Hi ' + first + ', your DEBONE account is open and ready whenever you need a check, data or a bill payment.', lines: ['If you no longer want it, you can delete it any time under Security and Account.'], button: { label: 'Sign in', url: base + '/app' } }; }
      else { subject = 'We miss you at DEBONE'; inapp = u.bal > 0 ? 'You still have ' + N(u.bal) + ' in your wallet.' : 'Come back any time: your account is ready.'; args = { title: 'We miss you', intro: 'Hi ' + first + ', it has been a while.', lines: [u.bal > 0 ? 'You still have <b>' + esc(N(u.bal)) + '</b> waiting in your wallet.' : 'Your account is ready whenever you need a check, data or a bill payment.'], button: { label: 'Open my account', url: base + '/app' } }; }
      args.note = note;
      try { await notify(u.id, 'nudge_' + st, args.title, inapp, st === 'verify2' ? '#/profile' : '#/dashboard'); await emailUser(u.id, subject, args); out.sent++; } catch (e) { console.error('nudge', e.message); }
    }
    return out;
  }
  return { check, ready, publicInfo, runNudges, meInfo, onRegister, onLog, onAgentDecision, onPasswordChanged, captureError, gate, notify, mail, alertAdmin, emailUser, unsubTok };
};
