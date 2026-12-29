/* Sign-up to funding report and "last page visited" tracking.
   Plugged into server.js. Needs supabase/10-activity-funnel.sql; until it is run the site works normally and the admin page says "Setup needed". */
module.exports = function install({ app, auth, adm, wrap, limit, q, all, run, audit }) {
  let OK = false, checkedAt = 0;
  const ready = async () => { // rechecks once a minute, so running the SQL needs no restart
    if (Date.now() - checkedAt < 60e3) return OK;
    checkedAt = Date.now();
    try { await q('SELECT last_page, last_page_at FROM users LIMIT 1'); await q('SELECT 1 x FROM page_visits LIMIT 1'); OK = true; } catch { OK = false; }
    return OK;
  };
  // page names are cleaned to a short safe form; ids are removed so "transfer/AB12" is stored as "transfer"
  const clean = raw => {
    let p = String(raw || '').toLowerCase().trim().replace(/^[#\/]+/, '').split('?')[0];
    if (!/^[a-z0-9\/_-]{1,60}$/.test(p)) return '';
    const parts = p.split('/'); p = parts[0] + (parts[0] === 'svc' || parts[0] === 'service' ? '/' + (parts[1] || '') : '');
    return p.slice(0, 40);
  };
  const recent = new Map(); // uid|page -> time, so refreshing a page does not fill the log
  const tracked = async (uid, page) => {
    const k = uid + '|' + page, now = Date.now();
    if (now - (recent.get(k) || 0) < 20e3) return false;
    recent.set(k, now);
    if (recent.size > 5000) for (const [kk, t] of recent) if (now - t > 60e3) recent.delete(kk);
    return true;
  };

  app.post('/api/track', auth, limit('track', 120, 60e3), wrap(async (req, res) => {
    if (req.user.admin) return res.json({ ok: true });
    const page = clean(req.body && req.body.page);
    if (!page) return res.json({ ok: false });
    if (!(await ready())) return res.json({ ok: true, off: true });
    if (await tracked(req.user.id, page)) {
      await run('INSERT INTO page_visits(uid,page) VALUES(?,?)', req.user.id, page);
      await run('UPDATE users SET last_page=?, last_page_at=now() WHERE id=?', page, req.user.id);
    }
    res.json({ ok: true });
  }));

  /* phrases the voice / smart finder could not match: stored without any name, numbers removed, so the owner can teach the finder */
  let missOK = false, missAt = 0;
  const missReady = async () => { if (Date.now() - missAt < 60e3) return missOK; missAt = Date.now(); try { await q('SELECT 1 x FROM voice_misses LIMIT 1'); missOK = true; } catch { missOK = false; } return missOK; };
  app.post('/api/voice/miss', auth, limit('vmiss', 30, 60e3), wrap(async (req, res) => {
    const t = String((req.body && req.body.phrase) || '').toLowerCase().replace(/[^a-z0-9\s'-]/g, ' ').replace(/\d{3,}/g, '#').replace(/\s+/g, ' ').trim().slice(0, 80);
    if (t.length >= 3 && !req.user.admin && await missReady()) await run('INSERT INTO voice_misses(phrase) VALUES(?)', t);
    res.json({ ok: true });
  }));
  app.post('/api/admin/voice/misses', adm, wrap(async (req, res) => {
    if (!(await missReady())) return res.json({ ok: true, on: false, rows: [] });
    const rows = await all("SELECT phrase, COUNT(*) n, MAX(at) last FROM voice_misses WHERE at > now() - interval '30 day' GROUP BY phrase ORDER BY n DESC, last DESC LIMIT 40");
    res.json({ ok: true, on: true, rows: rows.map(r => ({ phrase: r.phrase, n: Number(r.n), last: r.last })) });
  }));

  // "funded" means real money came in (card, bank transfer or admin top-up), not a referral bonus or a received transfer
  const FUNDED = "EXISTS (SELECT 1 FROM tx t WHERE t.uid=u.id AND t.amt>0 AND t.status='credited' AND t.svc LIKE 'Wallet funding%')";
  const STARTED = "(EXISTS (SELECT 1 FROM pay p WHERE p.uid=u.id) OR EXISTS (SELECT 1 FROM transfers r WHERE r.uid=u.id))";
  const ORDERED = "EXISTS (SELECT 1 FROM tx t WHERE t.uid=u.id AND t.amt<0 AND t.status='success')";

  app.post('/api/admin/funnel', adm, wrap(async (req, res) => {
    const days = [7, 30, 90, 365].includes(Number(req.body.days)) ? Number(req.body.days) : 30;
    const on = await ready(), owner = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase() || '-';
    const W = "u.created > now() - (? * interval '1 day') AND u.active=1 AND NOT COALESCE(u.agent_status='staff',false) AND lower(u.email) <> ?";
    const c = await q(`SELECT COUNT(*) joined,
      COUNT(*) FILTER (WHERE u.email_verified=1) verified,
      ${on ? "COUNT(*) FILTER (WHERE EXISTS (SELECT 1 FROM page_visits v WHERE v.uid=u.id AND v.page='deposit')) opened," : '0 opened,'}
      COUNT(*) FILTER (WHERE ${STARTED}) started,
      COUNT(*) FILTER (WHERE ${FUNDED}) funded,
      COUNT(*) FILTER (WHERE ${ORDERED}) ordered
      FROM users u WHERE ${W}`, days, owner);
    const num = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Number(v) || 0]));
    const steps = num(c);
    let stopped = [], people = [];
    if (on) {
      stopped = await all(`SELECT COALESCE(u.last_page,'(never opened anything)') page, COUNT(*) n FROM users u WHERE ${W} AND NOT ${FUNDED} GROUP BY 1 ORDER BY n DESC LIMIT 12`, days, owner);
      people = await all(`SELECT u.id,u.name,u.email,u.created,u.email_verified,u.last_page,u.last_page_at,
        (SELECT COUNT(*) FROM page_visits v WHERE v.uid=u.id) visits, ${STARTED} started
        FROM users u WHERE ${W} AND NOT ${FUNDED} ORDER BY u.created DESC LIMIT 100`, days, owner);
    } else {
      people = await all(`SELECT u.id,u.name,u.email,u.created,u.email_verified, ${STARTED} started FROM users u WHERE ${W} AND NOT ${FUNDED} ORDER BY u.created DESC LIMIT 100`, days, owner);
    }
    const on5 = new Set((await all("SELECT id FROM users WHERE last_seen > now() - interval '5 minutes'").catch(() => [])).map(x => x.id)); people.forEach(p => { p.online = on5.has(p.id); });
    res.json({ ok: true, tracking: on, days, steps, stopped: stopped.map(r => ({ page: r.page, n: Number(r.n) })), people: people.map(p => ({ ...p, visits: Number(p.visits) || 0 })) });
  }));

  app.post('/api/admin/user/journey', adm, wrap(async (req, res) => {
    const id = Number(req.body.id) || 0;
    if (!(await ready())) return res.json({ ok: false, msg: 'Page tracking is not switched on yet. Run supabase/10-activity-funnel.sql in Supabase.' });
    const u = await q('SELECT id,name,email,created,last_page,last_page_at FROM users WHERE id=?', id);
    if (!u) return res.json({ ok: false, msg: 'Customer not found.' });
    const visits = await all('SELECT page, at FROM page_visits WHERE uid=? ORDER BY at DESC LIMIT 40', id);
    res.json({ ok: true, user: u, visits });
  }));

  return { ready, clean, cleanup: async () => { await run("DELETE FROM page_visits WHERE at < now() - interval '60 day'").catch(() => {}); await run("DELETE FROM voice_misses WHERE at < now() - interval '90 day'").catch(() => {}); } };
};
