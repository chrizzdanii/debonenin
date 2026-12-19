/* DEBONE Digital Hub - admin pages for stuck orders, transfer reports, the sales report and the audit log (with CSV downloads).
   Server side: ops.js and wallet-transfer.js. Needs supabase/7-order-safety-and-disputes.sql for Stuck Orders and Transfer Reports. */
const OPS = (() => {
  const setup = (m, what) => m.append(h('div', { class: 'cd pad' }, emptyBox('lock', 'One database update is needed', 'In Supabase open the SQL editor, run the file supabase/7-order-safety-and-disputes.sql once, then reload this page. ' + what)));
  async function download(what, from, to) {
    const r = await api('admin/export', { what, from: from || '', to: to || '' }); if (!r.ok) return toast(r.msg || 'Could not export.');
    const a = h('a', { href: URL.createObjectURL(new Blob([r.csv], { type: 'text/csv;charset=utf-8' })), download: r.name }); document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); toast(r.rows + ' rows saved as ' + r.name);
  }
  const csvBtn = (what, label) => h('button', { class: 'btn out sm', type: 'button', on: { click: e => { const b = e.currentTarget; b.disabled = true; download(what).finally(() => { b.disabled = false; }); } } }, ic('download', 14), label || 'Download CSV');

  /* ---------- stuck orders ---------- */
  async function holds(m) {
    m.append(crumb(['Dashboard'], ['Admin'], ['Stuck Orders']), titleRow('clock', 'Stuck Orders', 'Admin'));
    const r = await api('admin/holds'); if (!r.ok) return (r.msg && /database|Supabase|switched on/i.test(r.msg) ? setup(m, '') : m.append(h('p', {}, r.msg || 'Could not load.')));
    m.append(h('div', { class: 'cd pad', style: 'margin-bottom:18px' }, h('p', { class: 'mut', style: 'margin:0' }, 'An order is listed here when the customer’s money was taken but the order never got a final answer (for example the server stopped, or the provider did not reply) for more than ' + r.minutes + ' minutes. Check with the provider, then press Refund (give the money back) or Delivered (the customer got it, keep the charge). Each order can be settled once.')));
    const box = h('div', { class: 'cd pad ov' });
    const draw = async () => { const x = await api('admin/holds'); box.replaceChildren(); if (!x.ok) return box.append(h('p', {}, x.msg || ''));
      if (!x.open.length) box.append(emptyBox('check', 'Nothing is stuck', 'Every paid order has a final answer.'));
      else { const t = h('table', { class: 'tbl' }, h('tr', {}, ['Taken', 'Customer', 'Order', 'Amount', ''].map(c => h('th', {}, c))));
        x.open.forEach(o => { const rf = h('button', { class: 'btn sm', type: 'button' }, 'Refund'), dl = h('button', { class: 'btn out sm', type: 'button' }, 'Delivered');
          const go = async (action, ask) => { const note = await askText(ask, ''); if (note == null) return; rf.disabled = dl.disabled = true; const y = await api('admin/hold/resolve', { id: o.id, action, note }); toast(y.msg || 'Done'); if (y.ok) draw(); else rf.disabled = dl.disabled = false; };
          rf.onclick = () => go('refund', 'Refund ' + N(o.amt) + ' to ' + o.email + '? Add a short note (optional):'); dl.onclick = () => go('delivered', 'Mark as delivered and keep the ' + N(o.amt) + ' charge? Add a short note (optional):');
          t.append(h('tr', {}, h('td', { class: 'mut' }, fmt(o.created)), h('td', {}, h('div', {}, o.name || '—'), h('div', { class: 'mut', style: 'font-size:12px' }, o.email)), h('td', {}, o.label), h('td', { style: 'font-weight:700' }, N(o.amt)), h('td', {}, h('div', { style: 'display:flex;gap:8px' }, rf, dl)))); });
        box.append(t); }
      if (x.done.length) { box.append(h('h3', { style: 'margin:22px 0 8px' }, 'Recently settled')); const t2 = h('table', { class: 'tbl' }, h('tr', {}, ['Settled', 'Customer', 'Order', 'Amount', 'Result'].map(c => h('th', {}, c))));
        x.done.forEach(o => t2.append(h('tr', {}, h('td', { class: 'mut' }, fmt(o.settled_at)), h('td', {}, o.email), h('td', {}, o.label), h('td', {}, N(o.amt)), h('td', {}, h('span', { class: 'badge' }, o.outcome === 'refunded' ? 'Refunded' : 'Delivered'), o.note ? h('div', { class: 'mut', style: 'font-size:12px' }, o.note) : null)))); box.append(t2); }
      labelTables(box); };
    m.append(box); draw();
  }

  /* ---------- transfer reports ---------- */
  async function disputes(m) {
    m.append(crumb(['Dashboard'], ['Admin'], ['Transfer Reports']), titleRow('send', 'Transfer Reports', 'Admin'));
    m.append(h('div', { class: 'cd pad', style: 'margin-bottom:18px' }, h('p', { class: 'mut', style: 'margin:0' }, 'A sender can report a transfer (for example a wrong person, or a payment they did not agree on). The receiver is asked for their side. Read both, then press Reverse (moves the money back, only if the receiver still has it) or Keep (the transfer stays, and the sender is told why).')));
    const box = h('div', { class: 'cd pad ov' }); let status = 'open';
    const tabs = h('div', { style: 'display:flex;gap:8px;margin-bottom:14px' }), tb = (k, l) => h('button', { class: 'btn ' + (status === k ? '' : 'out') + ' sm', type: 'button', on: { click: () => { status = k; draw(); } } }, l);
    const draw = async () => { tabs.replaceChildren(tb('open', 'Open'), tb('closed', 'Closed')); const x = await api('admin/p2p/disputes', { status }); box.replaceChildren(tabs);
      if (!x.ok) return box.append(/set up|database/i.test(x.msg || '') ? emptyBox('lock', 'One database update is needed', 'Run supabase/7-order-safety-and-disputes.sql in Supabase, then reload.') : h('p', {}, x.msg || ''));
      if (!x.rows.length) return box.append(emptyBox('check', status === 'open' ? 'No open reports' : 'No closed reports', ''));
      x.rows.forEach(d => { const act = status === 'open' ? h('div', { style: 'display:flex;gap:8px;margin-top:10px;flex-wrap:wrap' }) : null;
        if (act) { const rv = h('button', { class: 'btn sm', type: 'button' }, 'Reverse'), kp = h('button', { class: 'btn out sm', type: 'button' }, 'Keep');
          const go = async (decision, ask) => { const note = await askText(ask, ''); if (note == null) return; rv.disabled = kp.disabled = true; const y = await api('admin/p2p/dispute/decide', { id: d.id, decision, note }); toast(y.msg || 'Done'); if (y.ok) draw(); else rv.disabled = kp.disabled = false; };
          rv.onclick = () => go('reverse', 'Reverse ' + N(d.amt) + ' from ' + d.remail + ' back to ' + d.femail + '? Add a note (optional):'); kp.onclick = () => go('reject', 'Keep this transfer as it is. Tell the sender why (required):'); act.append(rv, kp); }
        box.append(h('div', { class: 'rowk', style: 'display:block;padding:14px 0;border-top:1px solid var(--line)' },
          h('div', { style: 'display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap' }, h('b', {}, N(d.amt) + ' · ' + d.ref), h('span', { class: 'mut' }, fmt(d.opened_at))),
          h('div', { class: 'mut', style: 'font-size:12.5px;margin:4px 0' }, 'From ' + d.femail + ' to ' + d.remail),
          h('div', { style: 'word-break:break-word' }, h('b', {}, 'Sender says: '), '“' + d.reason + '”'),
          h('div', { style: 'word-break:break-word' }, h('b', {}, 'Receiver: '), d.reply_at ? (d.agrees ? 'agrees. ' : 'disagrees. ') + (d.reply ? '“' + d.reply + '”' : '') : h('span', { class: 'mut' }, 'has not answered yet')),
          status === 'closed' ? h('div', { style: 'margin-top:4px' }, h('span', { class: 'badge' }, d.decision === 'reversed' ? 'Reversed' : 'Kept'), d.note ? ' ' + d.note : '') : null, act)); }); };
    m.append(box); draw();
  }

  /* ---------- sales report ---------- */
  async function report(m) {
    m.append(crumb(['Dashboard'], ['Admin'], ['Sales Report']), titleRow('chart', 'Sales Report', 'Admin'));
    let days = 30; const body = h('div', {}), tb = h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px;align-items:center' });
    const draw = async () => { tb.replaceChildren(...[7, 30, 90].map(d => h('button', { class: 'btn ' + (days === d ? '' : 'out') + ' sm', type: 'button', on: { click: () => { days = d; draw(); } } }, 'Last ' + d + ' days')), csvBtn('transactions', 'Download transactions'), csvBtn('users', 'Download users'), csvBtn('transfers', 'Download user transfers'));
      const r = await api('admin/report', { days }); body.replaceChildren(); if (!r.ok) return body.append(h('p', {}, r.msg || 'Could not load.'));
      const st = (l, v, s) => h('div', { class: 'cd stat' }, h('small', {}, l), h('b', {}, v), s ? h('span', { class: 'mut', style: 'font-size:12px' }, s) : null), t = r.totals;
      body.append(h('div', { class: 'sg' }, st('MONEY ADDED', N(t.funded), 'Bank transfer + card'), st('CUSTOMER SPENDING', N(t.sales), t.orders + ' paid orders'), st('REFUNDS', N(t.refunds)), st('NEW USERS', t.newUsers), st('USER TRANSFERS', t.p2pCount, N(t.p2pTotal) + ' moved')));
      const mx = Math.max(1, ...r.perDay.map(d => Math.max(d.funded, d.sales)));
      const c = h('div', { class: 'cd pad ov', style: 'margin-top:18px' }, h('h3', { style: 'margin:0 0 10px' }, 'Day by day'));
      if (!r.perDay.length) c.append(h('p', { class: 'mut' }, 'No activity in this period.'));
      r.perDay.forEach(d => c.append(h('div', { style: 'display:grid;grid-template-columns:78px 1fr;gap:10px;align-items:center;margin:6px 0;font-size:12.5px' }, h('span', { class: 'mut' }, d.day.slice(5)),
        h('div', {}, h('div', { style: 'height:8px;border-radius:4px;background:var(--ok);width:' + Math.round(d.funded / mx * 100) + '%;min-width:' + (d.funded ? 3 : 0) + 'px' }), h('div', { style: 'height:8px;border-radius:4px;background:var(--y);margin-top:3px;width:' + Math.round(d.sales / mx * 100) + '%;min-width:' + (d.sales ? 3 : 0) + 'px' }), h('span', { class: 'mut' }, 'Added ' + N(d.funded) + ' · Spent ' + N(d.sales) + ' · ' + d.orders + ' orders')))));
      c.append(h('p', { class: 'mut', style: 'font-size:12px;margin:10px 0 0' }, 'Green = money added to wallets. Purple = customer spending.')); body.append(c);
      const tp = h('div', { class: 'cd pad ov', style: 'margin-top:18px' }, h('h3', { style: 'margin:0 0 10px' }, 'Top services'));
      if (!r.top.length) tp.append(h('p', { class: 'mut' }, 'No orders in this period.')); else { const t2 = h('table', { class: 'tbl' }, h('tr', {}, ['Service', 'Orders', 'Spent'].map(x => h('th', {}, x)))); r.top.forEach(x => t2.append(h('tr', {}, h('td', {}, x.svc), h('td', {}, x.orders), h('td', { style: 'font-weight:700' }, N(x.total))))); tp.append(t2); labelTables(tp); }
      body.append(tp); };
    m.append(tb, body); draw();
  }

  /* ---------- audit log ---------- */
  async function audit(m) {
    m.append(crumb(['Dashboard'], ['Admin'], ['Audit Log']), titleRow('list', 'Audit Log', 'Admin'));
    const q = h('input', { placeholder: 'Search an admin, action or detail…', 'aria-label': 'Search the audit log' }), body = h('div', {});
    const draw = async () => { const r = await api('admin/audit', { q: q.value }); body.replaceChildren(); if (!r.ok) return body.append(h('p', {}, r.msg || ''));
      if (!r.rows.length) return body.append(h('p', { class: 'mut' }, 'Nothing found.'));
      const t = h('table', { class: 'tbl' }, h('tr', {}, ['When', 'Who', 'What', 'Details'].map(x => h('th', {}, x)))); r.rows.forEach(x => t.append(h('tr', {}, h('td', { class: 'mut' }, fmt(x.at)), h('td', {}, x.admin), h('td', {}, h('span', { class: 'badge' }, x.action)), h('td', { style: 'word-break:break-word' }, x.detail || '')))); body.append(t); labelTables(body); };
    let timer = 0; q.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(draw, 300); });
    m.append(h('div', { class: 'cd pad ov' }, h('div', { style: 'display:flex;gap:12px;flex-wrap:wrap;align-items:center;margin-bottom:14px' }, h('div', { class: 'ig', style: 'flex:1;min-width:220px;max-width:420px' }, ic('search', 17), q), csvBtn('audit', 'Download CSV')), body)); draw();
  }
  /* ---------- email announcements ---------- */
  async function announce(m) {
    m.append(crumb(['Dashboard'], ['Admin'], ['Email Announcements']), titleRow('send', 'Email Announcements', 'Admin'));
    const r = await api('admin/mailing/get'); if (!r.ok) return m.append(h('p', {}, r.msg || 'Could not load.'));
    const group = h('select', { 'aria-label': 'Send to' }, [['all', 'Everyone'], ['agents', 'Uploaded agent emails'], ['users', 'Registered users'], ['none', 'Only the emails I type below']].map(([v, l]) => h('option', { value: v }, v === 'none' ? l : l + ' (' + r.counts[v] + ')')));
    const extra = h('textarea', { rows: 3, placeholder: 'Other emails (optional), separated by commas or new lines', 'aria-label': 'Other emails', style: 'width:100%' }), link = h('input', { type: 'checkbox' }); link.checked = true;
    const subject = h('input', { placeholder: 'Subject', maxlength: 150, 'aria-label': 'Subject' }), message = h('textarea', { rows: 8, maxlength: 5000, placeholder: 'Type your announcement. Leave an empty line between paragraphs.', 'aria-label': 'Message', style: 'width:100%' });
    const stat = h('p', { class: 'mut' }), test = h('button', { class: 'btn out', type: 'button' }, 'Send test to me'), send = h('button', { class: 'btn', type: 'button' }, 'Send announcement'), cont = h('button', { class: 'btn out', type: 'button' }, 'Continue sending');
    const paint = j => { stat.textContent = j ? '“' + j.subject + '”: ' + j.sent + ' of ' + j.total + ' sent, ' + j.left + ' waiting, ' + j.failed + ' failed.' : ''; cont.style.display = j && j.left ? '' : 'none'; };
    const busy = v => { test.disabled = send.disabled = cont.disabled = v; };
    const form = () => ({ extra: extra.value, link: link.checked, group: group.value, subject: subject.value, message: message.value });
    const loop = async () => { for (;;) { const x = await api('admin/mailing/run', { action: 'send' }); if (x.job) paint(x.job); if (!x.ok) return toast(x.msg || 'Sending paused.'); if (!x.job.left) return toast('Announcement sent.'); if (!stat.isConnected) return; } };
    test.onclick = async () => { busy(true); const x = await api('admin/mailing/test', form()); busy(false); toast(x.msg); };
    send.onclick = async () => { if (!await askOK('Send this to ' + group.selectedOptions[0].textContent + '? It replaces any unfinished announcement.')) return; busy(true); const x = await api('admin/mailing/run', { action: 'new', ...form() }); if (x.ok) { paint(x.job); await loop(); } else toast(x.msg); busy(false); };
    cont.onclick = async () => { busy(true); await loop(); busy(false); };
    const stop = h('input', { placeholder: 'Email that replied STOP', 'aria-label': 'Email to stop' }), sb = h('button', { class: 'btn out sm', type: 'button', on: { click: async () => { const x = await api('admin/mailing/stop', { email: stop.value }); toast(x.msg); if (x.ok) stop.value = ''; } } }, 'Stop emails to this address');
    paint(r.job);
    m.append(h('div', { class: 'cd pad', style: 'max-width:720px' }, r.mailReady ? null : h('p', { style: 'color:var(--er)' }, 'No email service is set up yet.'), h('label', { class: 'lbl' }, 'Send to'), h('div', { class: 'ig' }, group), h('label', { class: 'lbl' }, 'Subject'), h('div', { class: 'ig' }, subject), h('label', { class: 'lbl' }, 'Message'), h('div', { class: 'mbox' }, message), h('label', { class: 'lbl' }, 'Other emails'), h('div', { class: 'mbox' }, extra), h('label', { style: 'display:flex;gap:8px;align-items:center;margin-top:8px' }, link, 'Add a register link for people who have not registered'), h('div', { style: 'display:flex;gap:10px;flex-wrap:wrap;margin-top:12px' }, send, test, cont), stat),
      h('div', { class: 'cd pad', style: 'max-width:720px;margin-top:18px;display:flex;gap:10px;flex-wrap:wrap' }, h('div', { class: 'ig', style: 'flex:1;min-width:220px' }, stop), sb));
  }
  return { holds, disputes, report, audit, announce };
})();
