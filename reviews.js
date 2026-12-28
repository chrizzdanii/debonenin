/* Real customer reviews (approved by the admin) and the signup "heard about us" report. Needs supabase/19-reviews-source.sql. */
module.exports = (app, { q, all, run, auth, adm, wrap, limit, audit }) => {
  const safe = fn => wrap(async (req, res) => { try { await fn(req, res); } catch { res.json({ ok: false, rows: [], msg: 'Reviews are not set up yet. Please try again later.' }); } });
  app.post('/api/reviews', safe(async (req, res) => res.json({ ok: true, rows: await all('SELECT name, stars, body FROM reviews WHERE approved ORDER BY at DESC LIMIT 100') })));
  app.post('/api/review/submit', auth, limit('review', 5, 3600e3), safe(async (req, res) => {
    const b = req.body || {}, stars = Number(b.stars), body = String(b.body || '').trim().slice(0, 400), name = String(req.user.name || '').trim().split(/\s+/).map((w, i) => i ? w[0] + '.' : w).slice(0, 2).join(' ') || 'Customer';
    if (!Number.isInteger(stars) || stars < 1 || stars > 5 || body.length < 15) return res.json({ ok: false, msg: 'Choose a star rating and write at least 15 characters.' });
    if (!b.consent) return res.json({ ok: false, msg: 'Please allow us to show your review.' });
    if (!await q("SELECT 1 AS x FROM tx WHERE uid=? AND status='success' LIMIT 1", req.user.id)) return res.json({ ok: false, msg: 'You can review us after your first completed service.' });
    await run('INSERT INTO reviews(uid,name,stars,body) VALUES(?,?,?,?) ON CONFLICT (uid) DO UPDATE SET name=excluded.name, stars=excluded.stars, body=excluded.body, approved=false, at=now()', req.user.id, name, stars, body);
    res.json({ ok: true, msg: 'Thank you! Your review will appear once it is approved.' });
  }));
  app.post('/api/admin/reviews', adm, safe(async (req, res) => {
    const id = Number(req.body.id), act = req.body.act;
    if (id && (act === 'show' || act === 'hide')) { await run('UPDATE reviews SET approved=? WHERE uid=?', act === 'show', id); await audit(req.user.email, 'review_' + act, String(id)); }
    res.json({ ok: true, rows: await all('SELECT uid, name, stars, body, approved FROM reviews ORDER BY approved, at DESC LIMIT 200'), heard: await all("SELECT COALESCE(heard,'Not answered') AS k, count(*)::int AS n FROM users GROUP BY 1 ORDER BY 2 DESC") });
  }));
};
