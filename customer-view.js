/* DEBONE Digital Hub: the admin's full view of ONE customer (profile, money, orders, support). Admin only.
   Never sends passwords, PINs, two-step secrets, ID files or saved NIN/BVN records. Every viewing is written to the Audit Log. */
'use strict';
module.exports = function mountCustomerView({ app, adm, wrap, limit, q, all, audit }) {
  app.post('/api/admin/user/details', adm, limit('udetail', 120, 10 * 60e3), wrap(async (req, res) => {
    const id = Number(req.body.id) || 0;
    const u = await q('SELECT * FROM users WHERE id=?', id); if (!u) return res.json({ ok: false, msg: 'User not found.' });
    // a table that has not been set up yet simply shows as empty
    const list = (sql, ...a) => all(sql, ...a).catch(e => { if (e.code === '42P01' || e.code === '42703') return []; throw e; });
    const user = {}; for (const k of ['id', 'name', 'email', 'phone', 'agent_status', 'bal', 'active', 'created', 'agreed_at', 'totp_on', 'last_login', 'last_seen', 'last_page', 'last_page_at', 'email_verified']) if (k in u) user[k] = u[k];
    const [money, agent, tx, requests, deposits, paystack, sent, tickets, bookings, jobs] = await Promise.all([
      q(`SELECT COALESCE(SUM(amt) FILTER (WHERE status='credited' AND svc LIKE 'Wallet funding%'),0) funded, COALESCE(-SUM(amt) FILTER (WHERE status!='credited'),0) spent FROM tx WHERE uid=?`, id),
      list('SELECT id,business,phone,address,state,regno,status,reason,at,doc IS NOT NULL AS has_doc FROM agent_apps WHERE uid=? ORDER BY id DESC LIMIT 5', id),
      list('SELECT at,svc,amt,status FROM tx WHERE uid=? ORDER BY id DESC LIMIT 50', id),
      list('SELECT id,at,label,price,status FROM reqs WHERE uid=? ORDER BY id DESC LIMIT 30', id),
      list('SELECT at,ref,amt,credited,status,reason FROM transfers WHERE uid=? ORDER BY id DESC LIMIT 20', id),
      list('SELECT at,ref,amt,status FROM pay WHERE uid=? ORDER BY at DESC LIMIT 20', id),
      list('SELECT w.at,w.ref,w.amt,w.from_uid,f.email AS sender,t.email AS receiver FROM wallet_transfers w JOIN users f ON f.id=w.from_uid JOIN users t ON t.id=w.to_uid WHERE w.from_uid=? OR w.to_uid=? ORDER BY w.id DESC LIMIT 20', id, id),
      list('SELECT at,subject,status FROM tickets WHERE uid=? ORDER BY id DESC LIMIT 10', id),
      list('SELECT at,ref,kind,name,phone,day,status FROM enrol_bookings WHERE uid=? ORDER BY id DESC LIMIT 10', id),
      list('SELECT at,ref,label,price,status FROM manual_jobs WHERE uid=? ORDER BY id DESC LIMIT 20', id),
    ]);
    await audit(req.user.email, 'view_customer', u.email);
    res.json({ ok: true, user, money, agent, tx, requests, deposits, paystack, sent: sent.map(w => ({ at: w.at, ref: w.ref, amt: w.amt, out: w.from_uid === id, other: w.from_uid === id ? w.receiver : w.sender })), tickets, bookings, jobs });
  }));
};
