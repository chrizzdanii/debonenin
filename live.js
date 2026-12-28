/* Live Analytics. No IP address or typed data is stored, only a random browser code. Needs supabase/18-live-analytics.sql. */
module.exports = (app, { q, all, run, adm, wrap, limit, isAdmin }) => {
  const clean = p => String(p || '').toLowerCase().split('?')[0].replace(/[^a-z0-9#\/._-]/g, '').replace(/(#\/(?!a\/|svc\/)[a-z0-9_-]+)\/.*$/, '$1').slice(0, 60) || '/';
  app.post('/api/live', limit('live', 600, 60e3), wrap(async (req, res) => {
    const b = req.body || {}, vid = String(b.v || ''), ua = String(req.headers['user-agent'] || '');
    if (!/^[a-z0-9]{8,32}$/.test(vid) || /bot|crawl|spider|headless|lighthouse/i.test(ua)) return res.json({ ok: true });
    const u = req.session && req.session.uid ? await q('SELECT id,email FROM users WHERE id=?', req.session.uid) : null;
    try {
      if (u && isAdmin(u.email)) { await run('DELETE FROM live_now WHERE vid=?', vid); return res.json({ ok: true }); } // your own visits are not counted
      const page = clean(b.p), dev = /ipad|tablet/i.test(ua) ? 'Tablet' : /mobi|android|iphone/i.test(ua) ? 'Phone' : 'Computer';
      const ref = String(b.r || '').replace(/[^a-z0-9.-]/gi, '').slice(0, 60), uid = u ? u.id : null;
      await run('INSERT INTO live_now(vid,uid,page,device,ref) VALUES(?,?,?,?,?) ON CONFLICT (vid) DO UPDATE SET uid=excluded.uid, page=excluded.page, seen=now(), first_at=CASE WHEN live_now.seen < now() - interval \'30 minutes\' THEN now() ELSE live_now.first_at END', vid, uid, page, dev, ref);
      if (b.view) {
        await run('INSERT INTO hits(vid,uid,page,device,ref) VALUES(?,?,?,?,?)', vid, uid, page, dev, ref);
        await run('INSERT INTO page_totals(page,views) VALUES(?,1) ON CONFLICT (page) DO UPDATE SET views=page_totals.views+1', page);
      }
    } catch { /* tables not set up yet: never disturb a visitor */ }
    res.json({ ok: true });
  }));
  app.post('/api/admin/live', adm, wrap(async (req, res) => {
    const day = col => `(${col} AT TIME ZONE 'Africa/Lagos')::date`, today = day('now()');
    const top = (col, where) => all(`SELECT ${col} k, count(*)::int n, count(DISTINCT vid)::int p FROM hits WHERE ${where} GROUP BY 1 ORDER BY 2 DESC LIMIT 15`);
    try {
      await run("DELETE FROM live_now WHERE seen < now() - interval '1 day'"); await run("DELETE FROM hits WHERE at < now() - interval '90 days'");
      const isToday = `${day('at')} = ${today}`;
      const [now, mins, sum, days, pages, ever, refs, devices] = await Promise.all([
        all("SELECT l.page, l.device, l.ref, u.name, u.email, extract(epoch from now()-l.first_at)::int secs FROM live_now l LEFT JOIN users u ON u.id=l.uid WHERE l.seen > now() - interval '70 seconds' ORDER BY l.seen DESC LIMIT 200"),
        all("SELECT floor(extract(epoch from now()-at)/60)::int m, count(*)::int n FROM hits WHERE at > now() - interval '30 minutes' GROUP BY 1"),
        q(`SELECT count(*) FILTER (WHERE ${isToday})::int AS views, count(DISTINCT vid) FILTER (WHERE ${isToday})::int AS people, count(*) FILTER (WHERE ${day('at')} = ${today} - 1)::int AS yviews, count(DISTINCT vid) FILTER (WHERE ${day('at')} = ${today} - 1)::int AS ypeople, count(*) FILTER (WHERE at > now() - interval '7 days')::int AS week, count(*) FILTER (WHERE at > now() - interval '30 days')::int AS month, (SELECT COALESCE(sum(views),0) FROM page_totals)::int AS total FROM hits`),
        all(`SELECT to_char(${day('at')},'DD Mon') k, count(*)::int n, count(DISTINCT vid)::int p FROM hits WHERE at > now() - interval '14 days' GROUP BY ${day('at')},1 ORDER BY ${day('at')} DESC`),
        top('page', isToday), all('SELECT page k, views::int n FROM page_totals ORDER BY views DESC LIMIT 30'),
        top("COALESCE(NULLIF(ref,''),'Direct')", isToday), top('device', isToday)]);
      res.json({ ok: true, now, mins, sum, days, pages, ever, refs, devices });
    } catch { res.json({ ok: false, msg: 'Setup needed: run supabase/18-live-analytics.sql once in the Supabase SQL editor.' }); }
  }));
};
