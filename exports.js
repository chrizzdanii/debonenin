/* DEBONE Digital Hub - admin downloads.
   1) Price list (Word, PDF or Excel) for agents or customers: every service with today's price, ready to send to agents.
   2) Customer activity report (Excel or CSV): one row per customer with the stage they stopped at, their last page, wallet and
      funding history, so you can see WHY people sign up but never fund or use a service, and who to follow up.
   Admin only. Files are made on request and never stored. */
'use strict';
const docs = require('./docs.js');

module.exports = function mountExports({ app, auth, getSet, adm, wrap, limit, q, all, audit, S, priceView, staffPrices, staffSet, getVTU, getMAN, getFUN, E, N0 }) {
  const stamp = () => new Date().toLocaleDateString('en-NG', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Lagos' });
  const site = () => String(E.BASE_URL || '').replace(/^https?:\/\//, '').replace(/\/+$/, '') || 'debonedigital.com';
  const money = n => '₦' + Number(n || 0).toLocaleString('en-NG');
  const send = (res, name, type, buf) => { res.set('Cache-Control', 'no-store'); res.set('Content-Disposition', 'attachment; filename="' + name + '"'); res.type(type).send(buf); };

  /* ---------- 1. price list ---------- */
  async function sections(role) {
    const u = role === 'customer' ? {} : role === 'staff' ? { staff: true } : { agent: true }, sp = role === 'staff' ? await staffPrices() : {}, out = [];
    const rows = Object.fromEntries((await all('SELECT k,price,price_ind,cost,active,agent_only FROM prices')).map(r => [r.k, r]));
    const groups = {};
    for (const sv of Object.values(S)) { const r = rows[sv.key]; if (!r || !r.active) continue; (groups[sv.group] = groups[sv.group] || []).push([sv.label, priceView(r, u, role === 'staff' ? staffSet(sp, sv.key) : 0), r.agent_only ? 'Agents only' : '']); }
    for (const g of Object.keys(groups)) out.push({ title: g, head: ['Service', 'Price', 'Note'], widths: [62, 18, 20], rows: groups[g], right: [1] });
    const MAN = getMAN && getMAN(); if (MAN && MAN.priceList) { const l = await MAN.priceList(u).catch(() => []), by = {}; l.forEach(x => (by[x.group] = by[x.group] || []).push([x.label, x.price, ''])); for (const g of Object.keys(by)) out.push({ title: 'NIN modification: ' + g, head: ['Service', 'Price', 'Note'], widths: [62, 18, 20], rows: by[g], right: [1] }); }
    const VTU = getVTU && getVTU(); let cat = null; try { cat = VTU && VTU.ready() ? await VTU.catalogFor(u) : null; } catch {}
    if (cat) {
      (cat.data || []).forEach(n => n.types.forEach(t => out.push({ title: n.name + ' data - ' + t.label, head: ['Plan', 'Validity', 'Price'], widths: [56, 24, 20], rows: t.plans.map(p => [p.name, p.validity || '', p.price]), right: [2] })));
      (cat.tv || []).forEach(t => out.push({ title: t.name + ' cable TV', head: ['Package', 'Validity', 'Price'], widths: [56, 24, 20], rows: t.plans.map(p => [p.name, p.validity || '', p.price]), right: [2] }));
      if ((cat.exam || []).length) out.push({ title: 'Exam pins', head: ['Pin', 'Details', 'Price'], widths: [40, 40, 20], rows: cat.exam.map(e => [e.name, e.plan || '', e.unit]), right: [2] });
      if (cat.electricity) out.push({ title: 'Electricity', head: ['Service', 'Note', ''], widths: [34, 56, 10], rows: [['Prepaid and postpaid meters', 'Any amount from ' + money(cat.electricity.min) + ' to ' + money(cat.electricity.max) + '; a small service fee applies.', '']] });
    }
    return out;
  }
  const who = { agent: 'Agent', customer: 'Customer', staff: 'Staff' };
  const changed = async () => { const v = await getSet('prices_updated_at'); return v ? new Date(v).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Lagos' }) : ''; };
  async function priceFile(req, res, role) {
    const fmt = ['docx', 'pdf', 'xlsx'].includes(req.query.fmt) ? req.query.fmt : 'pdf';
    const secs = await sections(role), title = 'DEBONE Digital Hub - ' + who[role] + ' Price List', base = 'DEBONE-' + who[role] + '-Price-List-' + new Date().toISOString().slice(0, 10);
    const cell = (v, i, t) => t.right && t.right.includes(i) && typeof v === 'number' ? money(v) : String(v == null ? '' : v);
    if (req.user.admin) await audit(req.user.email, 'export_prices', role + ' ' + fmt);
    const last = await changed();
    if (fmt === 'xlsx') {
      const sheets = secs.map((s, i) => ({ name: String(s.title).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || 'Prices ' + (i + 1), widths: s.widths.map(w => Math.max(10, Math.round(w * 0.7))), freeze: 1, rows: [s.head.map(v => ({ v, s: 'head' })), ...s.rows.map(r => r.map((v, k) => typeof v === 'number' ? { v, s: 'num' } : v))] }));
      const used = new Set(); sheets.forEach(s => { let n = s.name, k = 2; while (used.has(n.toLowerCase())) n = s.name.slice(0, 28) + ' ' + k++; used.add(n.toLowerCase()); s.name = n; });
      return send(res, base + '.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', docs.xlsx(sheets.length ? sheets : [{ name: 'Prices', rows: [['No prices found']] }]));
    }
    const blocks = [{ h: title, big: true }, { p: 'Valid as at ' + stamp() + (last ? ' · prices last changed ' + last : '') + ' · ' + site(), small: true },
      { p: role === 'agent' ? 'These are the prices charged to verified agents. Your wallet is debited for each request, and the money is returned automatically if a request cannot be completed.' : role === 'staff' ? 'Staff prices.' : 'Your prices.' }, { gap: true }];
    secs.forEach(s => { blocks.push({ h: s.title }); blocks.push({ table: { head: s.head, widths: s.widths, right: s.right, rows: s.rows.map(r => r.map((v, i) => cell(v, i, s))), bold: [0] } }); });
    blocks.push({ p: 'Prices can change when our providers change theirs. The price shown in your dashboard at the time of the request is the price you pay.', small: true });
    const o = { footer: 'DEBONE Digital Hub · ' + site() + ' · ' + who[role] + ' price list · ' + stamp() };
    if (fmt === 'docx') return send(res, base + '.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', docs.docx(blocks, o));
    send(res, base + '.pdf', 'application/pdf', docs.pdf(blocks, o));
  }
  app.get('/api/admin/export/prices', adm, limit('exprice', 30, 10 * 60e3), wrap((req, res) => priceFile(req, res, ['agent', 'customer', 'staff'].includes(req.query.role) ? req.query.role : 'agent')));
  /* each signed-in person downloads ONLY their own price list. The role comes from the account, never from the address bar. */
  app.get('/api/prices/mine', auth, limit('myprice', 30, 10 * 60e3), wrap((req, res) => priceFile(req, res, req.user.staff ? 'staff' : req.user.agent ? 'agent' : 'customer')));
  app.post('/api/prices/info', auth, wrap(async (req, res) => res.json({ ok: true, updated: await changed() })));

  /* ---------- 2. customer activity report ---------- */
  const days = d => d ? Math.floor((Date.now() - new Date(d).getTime()) / 864e5) : '';
  const when = d => d ? new Date(d).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Lagos' }) : '';
  const pageName = p => !p ? '' : ({ dashboard: 'Dashboard', deposit: 'Fund wallet', wallet: 'My Wallet', send: 'Send money', transactions: 'Transactions', requests: 'My Requests', results: 'My Results', agent: 'Agent verification', profile: 'Profile settings', security: 'Security', support: 'Support', referrals: 'Refer & earn', guide: 'Guide', bulk: 'Bulk upload', book: 'Enrolment booking', modify: 'NIN modification', attest: 'NIN attestation', dobold: 'NIN DOB above 5 years', ipemod: 'IPE modification', selfmod: 'Self-service modification', delink: 'Modification after delinking', modjobs: 'My modification requests', data: 'Buy data', tv: 'Cable TV', electricity: 'Electricity', exam: 'Exam pins', transfer: 'Transfer' }[p] || p.replace(/^(svc|service)\//, 'Service: ').replace(/_/g, ' '));
  const STAGES = [
    ['Never opened anything', 'Signed up and never came back', 'Send the welcome / how-to-fund email.'],
    ['Signed up only', 'Looked around, did not try to fund', 'Show them how cheap and fast funding is. Offer help on WhatsApp.'],
    ['Started funding, did not finish', 'Opened a payment but it was not completed', 'Ask what stopped them: card declined, bank transfer too slow or fee too high.'],
    ['Funded, never used a service', 'Money is in the wallet, nothing bought', 'Remind them what they can do with the money; offer to guide them.'],
    ['Active customer', 'Funds and uses services', 'Keep them happy. Invite to become an agent.'],
    ['Dormant', 'Used before, quiet for 30+ days', 'Send a come-back message with the new services.'],
  ];
  app.get('/api/admin/export/activity', adm, limit('exact', 20, 10 * 60e3), wrap(async (req, res) => {
    const fmt = req.query.fmt === 'csv' ? 'csv' : 'xlsx', since = [0, 7, 30, 90, 365].includes(Number(req.query.days)) ? Number(req.query.days) : 0;
    const have = new Set((await all("SELECT column_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name='users'")).map(r => r.column_name));
    const fun = getFUN && getFUN(), tracking = !!(fun && await fun.ready());
    const cols = ['id', 'name', 'email', 'phone', 'agent_status', 'bal', 'active', 'created', ...['email_verified', 'last_login', 'last_seen'].filter(c => have.has(c)), ...(tracking ? ['last_page', 'last_page_at'] : [])];
    const owner = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
    const where = [have.has('deleted_at') ? 'u.deleted_at IS NULL' : 'TRUE', since ? "u.created > now() - (" + since + " * interval '1 day')" : 'TRUE'].join(' AND ');
    const users = await all('SELECT ' + cols.map(c => 'u.' + c).join(',') + ' FROM users u WHERE ' + where + ' ORDER BY u.id DESC LIMIT 20000');
    const m = {}, put = (name, rows) => { m[name] = Object.fromEntries(rows.map(r => [r.uid, r])); };
    put('fund', await all("SELECT uid, COUNT(*) n, SUM(amt) total, MAX(at) last FROM tx WHERE amt>0 AND status='credited' AND svc LIKE 'Wallet funding%' GROUP BY uid"));
    put('pay', await all('SELECT uid, COUNT(*) n, MAX(at) last FROM pay GROUP BY uid'));
    put('tr', await all('SELECT uid, COUNT(*) n, MAX(at) last FROM transfers GROUP BY uid'));
    put('use', await all("SELECT uid, COUNT(*) n, -SUM(amt) total, MAX(at) last FROM tx WHERE amt<0 AND status IN ('success','submitted','no record') GROUP BY uid"));
    put('lastsvc', await all("SELECT DISTINCT ON (uid) uid, svc, at FROM tx WHERE amt<0 AND status IN ('success','submitted','no record') ORDER BY uid, at DESC"));
    if (tracking) put('vis', await all('SELECT uid, COUNT(*) n FROM page_visits GROUP BY uid'));
    const rows = users.filter(u => String(u.email).toLowerCase() !== owner && u.agent_status !== 'staff').map(u => {
      const f = m.fund[u.id], p = m.pay[u.id], t = m.tr[u.id], use = m.use[u.id], ls = m.lastsvc[u.id], vis = m.vis && m.vis[u.id];
      const seen = u.last_seen || u.last_login || u.last_page_at || (use && use.last) || null, quiet = days(seen || u.created);
      const stage = use && f ? (quiet >= 30 ? STAGES[5] : STAGES[4]) : f ? STAGES[3] : (p || t) ? STAGES[2] : tracking && !u.last_page && !u.last_login ? STAGES[0] : STAGES[1];
      const role = u.agent_status === 'approved' ? 'Agent' : 'Customer';
      return { u, role, f, p, t, use, ls, vis, seen, quiet, stage };
    });
    const header = ['Name', 'Email', 'Phone', 'Account type', 'Account status', 'Joined', 'Days since joining', 'Email verified', 'Last login', 'Last active', 'Days since last active', 'Last page they were on', 'Time on that page', 'Pages opened (60 days)', 'Wallet balance (₦)', 'Times funded', 'Total funded (₦)', 'Last funded', 'Payments started', 'Services used', 'Total spent (₦)', 'Last service', 'Last service date', 'Where they stopped', 'What it means', 'Suggested follow-up'];
    const table = rows.map(({ u, role, f, p, t, use, ls, vis, seen, quiet, stage }) => [u.name || '', u.email, u.phone || '', role, u.active ? 'Active' : 'Blocked', when(u.created), days(u.created), have.has('email_verified') ? (u.email_verified ? 'Yes' : 'No') : '', when(u.last_login), when(seen), seen ? quiet : '', pageName(u.last_page), when(u.last_page_at), vis ? Number(vis.n) : tracking ? 0 : '', Number(u.bal) || 0, f ? Number(f.n) : 0, f ? Number(f.total) : 0, f ? when(f.last) : '', (p ? Number(p.n) : 0) + (t ? Number(t.n) : 0), use ? Number(use.n) : 0, use ? Number(use.total) : 0, ls ? ls.svc : '', ls ? when(ls.at) : '', stage[0], stage[1], stage[2]]);
    await audit(req.user.email, 'export_activity', fmt + ', ' + table.length + ' customers');
    const base = 'DEBONE-customer-activity-' + new Date().toISOString().slice(0, 10);
    if (fmt === 'csv') return send(res, base + '.csv', 'text/csv; charset=utf-8', docs.csv([header, ...table]));
    const count = Object.fromEntries(STAGES.map(s => [s[0], 0])); rows.forEach(r => count[r.stage[0]]++);
    const num = new Set([6, 10, 13, 14, 15, 16, 18, 19, 20]);
    const sum = [[{ v: 'Customer activity report', s: 'title' }], { h: 22, cells: [{ v: 'Made ' + stamp() + (since ? ' · customers who joined in the last ' + since + ' days' : ' · all customers') + ' · ' + table.length + ' people', s: 'note' }] }, [''],
      [{ v: 'Where they stopped', s: 'head' }, { v: 'People', s: 'head' }, { v: 'Share', s: 'head' }, { v: 'What it means', s: 'head' }, { v: 'Suggested follow-up', s: 'head' }],
      ...STAGES.map(s => [{ v: s[0], s: 'bold' }, { v: count[s[0]], s: 'num' }, table.length ? Math.round(100 * count[s[0]] / table.length) + '%' : '', s[1], s[2]]), [''],
      { h: 48, cells: [{ v: 'Tip: open the "Customers" sheet, click the arrow on "Where they stopped" and pick a stage to see exactly who to follow up. "Last page they were on" shows the last place a customer visited, which is usually where they gave up.', s: 'note' }] }];
    const buf = docs.xlsx([
      { name: 'Summary', widths: [34, 12, 10, 42, 70], grid: false, merges: ['A2:E2', 'A12:E12'], rows: sum },
      { name: 'Customers', widths: [22, 30, 15, 12, 11, 20, 10, 10, 20, 20, 10, 24, 20, 12, 14, 10, 14, 20, 10, 10, 14, 26, 20, 30, 38, 60], freeze: 1, autofilter: 'A1:' + docs.colName(header.length - 1) + (table.length + 1), rows: [{ h: 34, cells: header.map(v => ({ v, s: 'head' })) }, ...table.map(r => r.map((v, i) => typeof v === 'number' && num.has(i) ? { v, s: 'num' } : v))] },
    ]);
    send(res, base + '.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buf);
  }));
};
