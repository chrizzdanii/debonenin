/* Admin operations: stuck orders (money taken but no final answer), sales report, audit log search and CSV exports.
   Plugged into server.js. Needs supabase/7-order-safety-and-disputes.sql for Stuck Orders; everything else works without it. */
module.exports = function install({ app, adm, wrap, limit, q, all, run, tx, log, audit }) {
  const STUCK_MIN = 3; // an order still open after this many minutes is "stuck"
  const N = n => '₦' + Number(n || 0).toLocaleString('en-NG');
  const ready = async () => { try { await q('SELECT 1 x FROM order_holds LIMIT 1'); return true; } catch { return false; } };
  const need = wrap(async (req, res, next) => (await ready()) ? next() : res.json({ ok: false, msg: 'Stuck Orders is not switched on yet. Run supabase/7-order-safety-and-disputes.sql in Supabase.' }));
  const stuckCount = async () => { try { return Number((await q("SELECT COUNT(*) n FROM order_holds WHERE settled_at IS NULL AND created < now() - (? * interval '1 minute')", STUCK_MIN)).n) || 0; } catch { return 0; } };

  /* ---------- stuck orders ---------- */
  app.post('/api/admin/holds', adm, need, wrap(async (req, res) => {
    const open = await all("SELECT h.id,h.label,h.amt,h.created,u.email,u.name FROM order_holds h JOIN users u ON u.id=h.uid WHERE h.settled_at IS NULL AND h.created < now() - (? * interval '1 minute') ORDER BY h.created LIMIT 200", STUCK_MIN);
    const done = await all("SELECT h.id,h.label,h.amt,h.created,h.settled_at,h.outcome,h.note,h.by,u.email FROM order_holds h JOIN users u ON u.id=h.uid WHERE h.settled_at IS NOT NULL AND h.outcome IN ('refunded','delivered') ORDER BY h.settled_at DESC LIMIT 20");
    res.json({ ok: true, open, done, minutes: STUCK_MIN });
  }));
  app.post('/api/admin/hold/resolve', adm, limit('holdres', 60, 60 * 60e3), need, wrap(async (req, res) => {
    const id = Number(req.body.id) || 0, action = String(req.body.action || ''), note = String(req.body.note || '').replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, 200);
    if (!['refund', 'delivered'].includes(action)) return res.json({ ok: false, msg: 'Choose Refund or Delivered.' });
    const r = await tx(async X => {
      const h = await X.q('SELECT * FROM order_holds WHERE id=? FOR UPDATE', id); if (!h) return { err: 'Order not found.' };
      if (h.settled_at) return { err: 'This order was already settled.' };
      if (Date.now() - new Date(h.created).getTime() < STUCK_MIN * 60e3) return { err: 'This order is still being processed. Wait a few minutes before you settle it.' };
      await X.run('UPDATE order_holds SET settled_at=now(), outcome=?, note=?, by=? WHERE id=?', action === 'refund' ? 'refunded' : 'delivered', note, req.user.email, id);
      if (action === 'refund') { await X.run('UPDATE users SET bal=bal+? WHERE id=?', h.amt, h.uid); await log(h.uid, h.label, -h.amt, 'charged', X); await log(h.uid, h.label, h.amt, 'refunded', X); }
      else await log(h.uid, h.label, -h.amt, 'success', X);
      return { h };
    });
    if (r.err) return res.json({ ok: false, msg: r.err });
    await audit(req.user.email, action === 'refund' ? 'hold_refund' : 'hold_delivered', '#' + id + ' ' + r.h.label + ' ' + N(r.h.amt) + (note ? ': ' + note : ''));
    res.json({ ok: true, msg: action === 'refund' ? N(r.h.amt) + ' was returned to the customer.' : 'Marked as delivered. The customer keeps the charge.' });
  }));

  /* ---------- sales report ---------- */
  app.post('/api/admin/report', adm, wrap(async (req, res) => {
    const days = Math.max(1, Math.min(365, Math.floor(Number(req.body.days) || 30)));
    const d = "at >= (current_date - (? * interval '1 day'))";
    const [perDay, top, totals, users, p2p] = await Promise.all([
      all(`SELECT at::date AS day,
             COALESCE(SUM(CASE WHEN amt>0 AND status='credited' AND svc LIKE 'Wallet funding%' THEN amt END),0) AS funded,
             COALESCE(SUM(CASE WHEN amt<0 AND status IN ('success','no record','submitted') THEN -amt END),0) AS sales,
             COUNT(*) FILTER (WHERE amt<0 AND status IN ('success','no record','submitted')) AS orders
           FROM tx WHERE ${d} GROUP BY at::date ORDER BY day`, days),
      all(`SELECT svc, COUNT(*) AS orders, COALESCE(SUM(-amt),0) AS total FROM tx WHERE amt<0 AND status IN ('success','no record','submitted') AND ${d} GROUP BY svc ORDER BY total DESC LIMIT 10`, days),
      q(`SELECT COALESCE(SUM(CASE WHEN amt>0 AND status='credited' AND svc LIKE 'Wallet funding%' THEN amt END),0) AS funded,
                COALESCE(SUM(CASE WHEN amt<0 AND status IN ('success','no record','submitted') THEN -amt END),0) AS sales,
                COUNT(*) FILTER (WHERE amt<0 AND status IN ('success','no record','submitted')) AS orders,
                COALESCE(SUM(CASE WHEN status='refunded' THEN amt END),0) AS refunds FROM tx WHERE ${d}`, days),
      q(`SELECT COUNT(*) n FROM users WHERE created >= (current_date - (? * interval '1 day'))`, days),
      q(`SELECT COUNT(*) n, COALESCE(SUM(amt),0) total FROM wallet_transfers WHERE reversed_at IS NULL AND ${d}`, days).catch(() => ({ n: 0, total: 0 }))]);
    const n = x => Number(x) || 0;
    res.json({ ok: true, days, totals: { funded: n(totals.funded), sales: n(totals.sales), orders: n(totals.orders), refunds: n(totals.refunds), newUsers: n(users.n), p2pCount: n(p2p.n), p2pTotal: n(p2p.total) },
      perDay: perDay.map(r => ({ day: String(r.day).slice(0, 10), funded: n(r.funded), sales: n(r.sales), orders: n(r.orders) })), top: top.map(r => ({ svc: r.svc, orders: n(r.orders), total: n(r.total) })) });
  }));

  /* ---------- audit log ---------- */
  app.post('/api/admin/audit', adm, wrap(async (req, res) => {
    const s = String(req.body.q || '').trim().slice(0, 60).replace(/[\\%_]/g, c => '\\' + c);
    const rows = s ? await all("SELECT at,admin,action,detail FROM admin_log WHERE admin ILIKE ? OR action ILIKE ? OR detail ILIKE ? ORDER BY id DESC LIMIT 300", '%' + s + '%', '%' + s + '%', '%' + s + '%')
      : await all('SELECT at,admin,action,detail FROM admin_log ORDER BY id DESC LIMIT 300');
    res.json({ ok: true, rows });
  }));

  /* ---------- CSV export ---------- */
  const cell = v => { let s = v == null ? '' : v instanceof Date ? v.toISOString() : String(v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; }; // a leading = + - @ would run as a formula in Excel
  const csv = (head, rows) => '﻿' + [head.map(cell).join(','), ...rows.map(r => head.map(h => cell(r[h])).join(','))].join('\r\n') + '\r\n';
  const dateOk = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
  app.post('/api/admin/export', adm, limit('export', 20, 60 * 60e3), wrap(async (req, res) => {
    const what = String(req.body.what || ''), from = dateOk(req.body.from) ? req.body.from : '2000-01-01', to = dateOk(req.body.to) ? req.body.to : '2999-12-31';
    let head, rows;
    if (what === 'transactions') { head = ['id', 'at', 'email', 'service', 'amount', 'status']; rows = await all("SELECT t.id, t.at, u.email, t.svc AS service, t.amt AS amount, t.status FROM tx t LEFT JOIN users u ON u.id=t.uid WHERE t.at::date BETWEEN ?::date AND ?::date ORDER BY t.id DESC LIMIT 50000", from, to); }
    else if (what === 'users') { head = ['id', 'name', 'email', 'phone', 'balance', 'active', 'agent_status', 'created']; rows = await all("SELECT id, name, email, phone, bal AS balance, active, agent_status, created FROM users WHERE created::date BETWEEN ?::date AND ?::date AND email NOT LIKE '%@deleted.invalid' ORDER BY id LIMIT 50000", from, to); }
    else if (what === 'transfers') { head = ['ref', 'at', 'from', 'to', 'amount', 'note', 'reversed_at']; try { rows = await all("SELECT w.ref, w.at, f.email AS \"from\", r.email AS \"to\", w.amt AS amount, w.note, w.reversed_at FROM wallet_transfers w LEFT JOIN users f ON f.id=w.from_uid LEFT JOIN users r ON r.id=w.to_uid WHERE w.at::date BETWEEN ?::date AND ?::date ORDER BY w.id DESC LIMIT 50000", from, to); } catch { return res.json({ ok: false, msg: 'User transfers are not switched on yet.' }); } }
    else if (what === 'audit') { head = ['at', 'admin', 'action', 'detail']; rows = await all("SELECT at, admin, action, detail FROM admin_log WHERE at::date BETWEEN ?::date AND ?::date ORDER BY id DESC LIMIT 50000", from, to); }
    else return res.json({ ok: false, msg: 'Choose what to export.' });
    await audit(req.user.email, 'export_csv', what + ' ' + from + ' to ' + to + ' (' + rows.length + ' rows)');
    res.json({ ok: true, name: 'debone-' + what + '-' + new Date().toISOString().slice(0, 10) + '.csv', csv: csv(head, rows), rows: rows.length });
  }));

  return { stuckCount };
};
