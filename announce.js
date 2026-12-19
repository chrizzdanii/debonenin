/* DEBONE Digital Hub - email announcements (admin only). Sends to uploaded agent emails (past and future uploads), registered users, or both.
   One announcement runs at a time and is kept in the settings table, so it can be continued after a closed tab or a daily email limit. */
'use strict';
const Mailer = require('./mailer.js');
module.exports = function mountAnnounce({ app, E, q, all, run, adm, wrap, limit, audit, getSet, setSet, lockKey, getLock, freeLock }) {
  const mail = Mailer.create(E, (to, subject, status, err) => run('INSERT INTO mail_log(to_email,subject,status,err) VALUES(?,?,?,?)', to, String(subject).slice(0, 200), status, String(err || '').slice(0, 300)));
  const ADMIN = (E.ADMIN_EMAIL || '').trim().toLowerCase(), GROUPS = ['agents', 'users', 'all', 'none']; // none = only the typed emails
  const site = req => (/^https:\/\/(?!yourdomain\.com)/i.test(E.BASE_URL || '') ? E.BASE_URL : req.protocol + '://' + req.get('host')).replace(/\/$/, '');
  /* the button for one person: registered = just open the site; invited as agent before = that same agent link (renewed 14 days); anyone else = normal sign-up */
  async function buttonFor(to, base, withLink) {
    const open = { url: base + '/app.html', label: 'Open DEBONE' };
    if (!withLink || (await all('SELECT 1 x FROM users WHERE lower(email)=?', to)).length) return open;
    const [l] = await all('SELECT token FROM agent_links WHERE lower(email)=? AND used_at IS NULL AND revoked_at IS NULL ORDER BY created DESC LIMIT 1', to).catch(() => []);
    if (!l) return { url: base + '/register', label: 'Register now' };
    await run("UPDATE agent_links SET expires_at=GREATEST(expires_at, now() + interval '14 days') WHERE token=? AND expires_at IS NOT NULL", l.token);
    return { url: base + '/app.html?agent=' + l.token, label: 'Register as an agent' };
  }
  const load = async () => { try { return JSON.parse((await getSet('announce_job')) || 'null'); } catch { return null; } };
  const stopped = async () => new Set((await all('SELECT email FROM agent_invite_optouts').catch(() => [])).map(r => r.email));
  async function people(group) {
    const inv = group === 'users' || group === 'none' ? [] : await all('SELECT DISTINCT lower(email) e FROM agent_links WHERE email IS NOT NULL').catch(() => []);
    const reg = group === 'agents' || group === 'none' ? [] : await all('SELECT lower(email) e FROM users');
    const out = await stopped();
    return [...new Set([...inv, ...reg].map(r => r.e))].filter(e => /^\S+@\S+\.\S+$/.test(e) && !/@deleted\.invalid$/.test(e) && !out.has(e));
  }
  /* Plain, personal-looking email. Gmail sends a message to Promotions when it looks like marketing: coloured banner, big button,
     many images or styles. So announcements are sent as simple text with a plain link, the way a person writes. */
  function build(subject, message, button) {
    const paras = message.split(/\n{2,}/).map(p => mail.esc(p).replace(/\n/g, '<br>'));
    const link = button ? `<p style="margin:0 0 14px">${mail.esc(button.label)}: <a href="${mail.esc(button.url)}">${mail.esc(button.url)}</a></p>` : '';
    const html = `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#222">${paras.map(x => `<p style="margin:0 0 14px">${x}</p>`).join('')}${link}<p style="margin:18px 0 0">DEBONE Digital Hub</p><p style="margin:10px 0 0;font-size:12px;color:#777">To stop these emails, reply with the word STOP.</p></div>`;
    const text = message + (button ? '\n\n' + button.label + ': ' + button.url : '') + '\n\nDEBONE Digital Hub\nTo stop these emails, reply with the word STOP.';
    return { html, text };
  }
  const deliver = (to, subject, message, button) => { const m = build(subject, message, button); return mail.send({ to, subject, html: m.html, text: m.text, replyTo: ADMIN || undefined }); };
  const view = j => j && { subject: j.subject, total: j.total, sent: j.sent, failed: j.failed, left: j.todo.length };
  const read = b => ({ subject: String(b.subject || '').trim().slice(0, 150), message: String(b.message || '').replace(/\r/g, '').trim().slice(0, 5000), group: GROUPS.includes(b.group) ? b.group : '' });

  app.post('/api/admin/mailing/get', adm, wrap(async (req, res) => {
    const counts = {}; for (const g of GROUPS) counts[g] = (await people(g)).length;
    res.json({ ok: true, mailReady: mail.ready(), counts, job: view(await load()) });
  }));
  app.post('/api/admin/mailing/test', adm, limit('anntest', 20, 60 * 60e3), wrap(async (req, res) => {
    const x = read(req.body || {}); if (!x.subject || !x.message) return res.json({ ok: false, msg: 'Type a subject and a message.' });
    const r = await deliver(req.user.email, '[TEST] ' + x.subject, x.message, req.body.link ? { url: site(req) + '/register', label: 'Register now' } : { url: site(req) + '/app.html', label: 'Open DEBONE' });
    res.json({ ok: r.ok, msg: r.ok ? 'Test sent to ' + req.user.email : 'Not sent: ' + (r.err || 'email service is not set up') });
  }));
  app.post('/api/admin/mailing/stop', adm, wrap(async (req, res) => {
    const e = String((req.body || {}).email || '').trim().toLowerCase(); if (!/^\S+@\S+\.\S+$/.test(e)) return res.json({ ok: false, msg: 'Enter a valid email.' });
    if (!(await stopped()).has(e)) await run('INSERT INTO agent_invite_optouts(email) VALUES(?)', e);
    res.json({ ok: true, msg: e + ' will not get more emails.' });
  }));
  /* action: new = save a new announcement (replaces the old one), send = send the next few */
  app.post('/api/admin/mailing/run', adm, limit('annrun', 900, 60 * 60e3), wrap(async (req, res) => {
    if (!mail.ready()) return res.json({ ok: false, msg: 'No email service is set up yet.' });
    const lock = lockKey('announce'); if (!(await getLock(lock))) return res.json({ ok: false, msg: 'Still sending. Wait a moment.' });
    try {
      const b = req.body || {}; let j;
      if (b.action === 'new') {
        const x = read(b); if (!x.subject || !x.message || !x.group) return res.json({ ok: false, msg: 'Choose who to send to, then type a subject and a message.' });
        const stop = await stopped(), typed = (String(b.extra || '').toLowerCase().match(/[^\s,;<>]+@[^\s,;<>]+\.[a-z]{2,}/g) || []).slice(0, 2000).filter(e => !stop.has(e));
        const todo = [...new Set([...(await people(x.group)), ...typed])]; if (!todo.length) return res.json({ ok: false, msg: 'There is nobody in that group.' });
        j = { subject: x.subject, message: x.message, total: todo.length, link: !!b.link, sent: 0, failed: 0, todo };
        await audit(req.user.email, 'announcement', x.subject + ' to ' + todo.length + ' (' + x.group + ')');
      } else {
        j = await load(); if (!j) return res.json({ ok: false, msg: 'There is nothing to send.' });
        const out = await stopped(); let halt = '';
        for (let i = 0; i < 8 && j.todo.length && !halt; i++) {
          const to = j.todo[0]; if (out.has(to)) { j.todo.shift(); j.total--; continue; }
          const r = await deliver(to, j.subject, j.message, await buttonFor(to, site(req), j.link));
          if (r.ok) j.sent++; else if (r.skipped || /HTTP 400|HTTP 422/.test(r.err)) j.failed++; else { halt = r.err; break; } // limit or service problem: keep this address for later
          j.todo.shift(); await setSet('announce_job', JSON.stringify(j));
        }
        if (halt) return res.json({ ok: false, job: view(j), msg: 'Sending paused (your email service may have reached its daily limit). Press Continue later. ' + String(halt).slice(0, 160) });
      }
      await setSet('announce_job', JSON.stringify(j)); res.json({ ok: true, job: view(j) });
    } finally { await freeLock(lock); }
  }));
};
