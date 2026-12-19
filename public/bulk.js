/* DEBONE Digital Hub - admin screen for bulk agent invitations (shown on Admin -> Agents & Invites).
   Server side: bulk-invites.js. Needs supabase/9-bulk-agent-invites.sql.
   Flow: choose file -> Check list (nothing is sent) -> Send me a test email (optional) -> Send invitations -> live progress -> report. */
const BULK = (() => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const STATE = { sent: ['Email sent', ''], registered: ['Registered', ''], queued: ['Waiting to send', 'y'], sending: ['Sending', 'y'], failed: ['Email failed', 'r'], expired: ['Link expired', 'r'], cancelled: ['Cancelled', 'r'], none: ['Not sent', 'y'] };
  const SKIP = { bad_email: 'Invalid email', dup_in_file: 'Repeated in file', has_account: 'Already on DEBONE', already_invited: 'Already invited', opted_out: 'Unsubscribed' };
  const col = (t, a) => h('th', a || {}, t);
  const readAsDataUrl = f => new Promise((ok, no) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = no; fr.readAsDataURL(f); });
  function saveCsv(name, csv) { const a = h('a', { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })), download: name }); document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); }
  async function report(batch) { const r = await api('admin/bulkinvite/report', { batch }); if (!r.ok) return toast(r.msg || 'Could not make the report.'); saveCsv(r.name, r.csv); toast(r.rows + ' rows saved as ' + r.name); }
  const bar = () => { const fill = h('div', { style: 'height:100%;width:0;background:var(--y);border-radius:99px;transition:width .3s' }), txt = h('div', { class: 'mut', style: 'margin-top:8px;font-weight:600', 'aria-live': 'polite' }, 'Starting...'), el = h('div', { style: 'margin:14px 0' }, h('div', { style: 'height:12px;background:var(--card2);border-radius:99px;overflow:hidden' }, fill), txt); return { el, set: (pct, t) => { fill.style.width = Math.max(2, Math.min(100, pct)) + '%'; txt.textContent = t; } }; };

  /* keep calling "send" until nothing is waiting. Safe to stop: the batch can be continued later from the list below. */
  async function drive(batch, tick) {
    let idle = 0, errs = 0, last = null;
    for (let i = 0; i < 500; i++) {
      const s = await api('admin/bulkinvite/send', { batch });
      if (!s.ok) { if (++errs > 3) return { err: s.msg || 'Sending stopped.', counts: last }; await sleep(3000); continue; } errs = 0; last = s.counts; tick(s.counts);
      if (!s.remaining) return { counts: s.counts };
      if (!s.claimed) { if (++idle > 40) return { counts: s.counts, stalled: true }; await sleep(5000); } else idle = 0; // everything left is cooling down before a retry
    }
    return { counts: last, stalled: true };
  }
  const summary = (c, onRetry, batch, after) => h('div', {},
    h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin:6px 0 12px' }, h('span', { class: 'badge' }, c.sent + ' sent'), c.registered ? h('span', { class: 'badge' }, c.registered + ' registered') : null, c.failed ? h('span', { class: 'badge r' }, c.failed + ' failed') : null, c.pending ? h('span', { class: 'badge y' }, c.pending + ' still waiting') : null),
    h('div', { style: 'display:flex;gap:10px;flex-wrap:wrap' }, c.failed ? h('button', { class: 'btn', on: { click: onRetry } }, 'Retry the ' + c.failed + ' that failed') : null, h('button', { class: 'btn out', on: { click: () => report(batch) } }, ic('download', 16), 'Download report'), after || null));

  async function card() {
    const box = h('div', { class: 'cd pad ov', style: 'margin-bottom:20px' }, h('h3', { style: 'margin:0 0 6px' }, 'Bulk agent invitations'),
      h('p', { class: 'mut', style: 'margin-bottom:14px;max-width:780px' }, 'Upload a spreadsheet (.xlsx or .csv) with two columns: Business Name and Email Address. Each new, valid email gets its OWN one-time agent link and an invitation email straight away. A link only works for the email it was sent to, only once, and expires. Whoever registers with it becomes a verified agent immediately. Nothing is sent until you press the final Send button.'));
    const work = h('div'), hist = h('div', { style: 'margin-top:24px' }); box.append(work, hist);
    const first = await api('admin/bulkinvite/batches'); if (!first.ok) { work.append(h('p', { class: 'msg' }, first.msg || 'Could not load.')); return box; }

    const file = h('input', { type: 'file', accept: '.xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'aria-label': 'Spreadsheet of businesses' }), days = h('input', { type: 'number', min: 1, max: 90, value: 14, 'aria-label': 'Links valid for days', style: 'max-width:90px' });
    const check = h('button', { class: 'btn' }, ic('file', 16), 'Check list'), out = h('div', { style: 'margin-top:16px' });
    work.append(h('div', { style: 'display:flex;gap:10px;flex-wrap:wrap;align-items:center' }, h('div', { class: 'ig', style: 'flex:1;min-width:230px' }, ic('file'), file), h('label', { class: 'mut' }, 'Links valid for (days)'), days, check), out);
    if (!first.mailReady) out.append(h('p', { class: 'msg', role: 'alert' }, 'No email service is set up yet, so invitations cannot be sent. Add BREVO_API_KEY (or RESEND_API_KEY) and MAIL_FROM in Vercel and redeploy. You can still check a list.'));

    check.onclick = async () => {
      const f = file.files[0]; if (!f) return toast('Choose a spreadsheet first.'); if (f.size > 1.5 * 1024 * 1024) return toast('That file is larger than 1.5 MB.');
      check.disabled = true; const r = await api('admin/bulkinvite/preview', { name: f.name, dataUrl: await readAsDataUrl(f) }); check.disabled = false;
      if (!r.ok) return toast(r.msg || 'Could not read that file.'); preview(r, f.name);
    };

    function preview(r, fname) {
      out.replaceChildren(); const c = r.counts, skipped = r.rows.length - c.ok;
      const chips = h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px' }, h('span', { class: 'badge' }, c.ok + ' ready to invite'));
      Object.keys(SKIP).forEach(k => { if (c[k]) chips.append(h('span', { class: 'badge r' }, c[k] + ' ' + SKIP[k].toLowerCase())); });
      out.append(h('h3', { style: 'margin:0 0 4px' }, 'Check ' + fname), h('p', { class: 'mut', style: 'margin-bottom:10px' }, r.rows.length + ' rows read. ' + (skipped ? skipped + ' will be skipped (see the reason on each row).' : 'Everything looks good.')), chips);
      const t = h('table', { class: 'tbl' }, h('tr', {}, col('Row'), col('Business'), col('Email'), col('Result')));
      r.rows.slice(0, 300).forEach(x => t.append(h('tr', {}, h('td', { class: 'mut' }, x.n), h('td', {}, x.business || h('span', { class: 'mut' }, '—')), h('td', { style: 'word-break:break-all' }, x.email), h('td', {}, h('span', { class: 'badge' + (x.status === 'ok' ? '' : ' r') }, x.status === 'ok' ? 'Ready' : x.label)))));
      out.append(h('div', { class: 'ov', style: 'max-height:340px;overflow:auto;border:1px solid var(--line);border-radius:12px' }, t)); if (r.rows.length > 300) out.append(h('p', { class: 'mut' }, 'Showing the first 300 rows.'));
      const test = h('button', { class: 'btn out' }, 'Send me a test email'), send = h('button', { class: 'btn' }, ic('send', 16), 'Send ' + c.ok + ' invitation' + (c.ok === 1 ? '' : 's') + ' now'), cancel = h('button', { class: 'btn out' }, 'Start over');
      send.disabled = !c.ok || !r.mailReady; const ready = r.rows.find(x => x.status === 'ok');
      test.onclick = async () => { test.disabled = true; const x = await api('admin/bulkinvite/test', { days: days.value, business: ready && ready.business }); test.disabled = false; toast(x.msg); };
      cancel.onclick = () => { out.replaceChildren(); file.value = ''; };
      const area = h('div', { style: 'margin-top:16px' }); out.append(h('div', { style: 'display:flex;gap:10px;flex-wrap:wrap;margin-top:16px' }, test, send, cancel), area);
      send.onclick = async () => {
        if (!await askOK('Send ' + c.ok + ' invitation email' + (c.ok === 1 ? '' : 's') + ' now? Each business gets its own link, valid for ' + days.value + ' days. This cannot be undone.')) return;
        send.disabled = test.disabled = cancel.disabled = check.disabled = true; area.replaceChildren(h('p', { class: 'mut' }, 'Creating the links...'));
        const s = await api('admin/bulkinvite/start', { rows: r.rows.filter(x => x.status === 'ok').map(x => ({ business: x.business, email: x.email })), days: days.value, filename: fname });
        if (!s.ok) { area.replaceChildren(h('p', { class: 'msg', role: 'alert' }, s.msg || 'Could not start.')); send.disabled = test.disabled = cancel.disabled = check.disabled = false; return; }
        await sendRun(area, s.batch, s.created); check.disabled = false; refresh();
      };
    }
    async function sendRun(area, batch, total) {
      const p = bar(); area.replaceChildren(h('h3', { style: 'margin:0' }, 'Sending invitations'), h('p', { class: 'mut', style: 'margin:4px 0 0' }, 'Please keep this page open until it finishes. If you close it, you can continue from the list below.'), p.el);
      const res = await drive(batch, c => p.set(100 * (c.sent + c.failed) / Math.max(1, c.total), (c.sent + c.failed) + ' of ' + c.total + ' done' + (c.failed ? ' · ' + c.failed + ' failed' : '')));
      if (!res.counts) { area.replaceChildren(h('p', { class: 'msg', role: 'alert' }, res.err || 'Sending stopped.')); return; }
      area.replaceChildren(h('h3', { style: 'margin:0 0 4px' }, res.stalled || res.err ? 'Sending paused' : 'Done'), res.err ? h('p', { class: 'msg', role: 'alert' }, res.err) : null,
        summary(res.counts, async () => { const x = await api('admin/bulkinvite/resend', { batch, scope: 'failed', days: days.value }); if (!x.ok) return toast(x.msg); await sendRun(area, batch, total); refresh(); }, batch));
      toast(res.counts.sent + ' of ' + res.counts.total + ' invitations sent');
    }

    /* ---------- earlier batches ---------- */
    async function refresh() {
      const r = await api('admin/bulkinvite/batches'); hist.replaceChildren(); if (!r.ok || !r.rows.length) return;
      hist.append(h('h3', { style: 'margin:0 0 10px' }, 'Earlier batches'));
      const t = h('table', { class: 'tbl' }, h('tr', {}, ['Date', 'File', 'Invitations', 'Emails sent', 'Registered', 'Problems', ''].map(x => col(x))));
      r.rows.forEach(b => {
        const act = h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' }), view = h('button', { class: 'btn out sm' }, 'Open'); view.onclick = () => openBatch(b.id); act.append(view);
        if (b.pending > 0) { const go = h('button', { class: 'btn sm' }, 'Continue (' + b.pending + ')'); go.onclick = async () => { go.disabled = true; const area = h('div'); modal('Sending invitations', area); await sendRun(area, b.id, b.total); refresh(); }; act.append(go); }
        t.append(h('tr', {}, h('td', { class: 'mut' }, fmt(b.created)), h('td', {}, b.filename || '—'), h('td', {}, b.total), h('td', {}, b.sent), h('td', {}, h('b', {}, b.registered)), h('td', {}, b.failed ? h('span', { class: 'badge r' }, b.failed + ' failed') : b.pending ? h('span', { class: 'badge y' }, b.pending + ' waiting') : h('span', { class: 'mut' }, '—')), h('td', {}, act)));
      });
      hist.append(h('div', { class: 'ov' }, t));
    }
    async function openBatch(id, old) {
      const r = await api('admin/bulkinvite/list', { batch: id }); if (!r.ok) return toast(r.msg || 'Could not open.'); if (old) old.remove();
      const area = h('div'), c = r.counts;
      const rem = h('button', { class: 'btn out sm' }, 'Remind those who have not registered');
      const again = async (body, ok) => { const x = await api('admin/bulkinvite/resend', { days: 7, ...body }); if (!x.ok) return toast(x.msg); toast(x.queued + ' email' + (x.queued === 1 ? '' : 's') + ' queued'); const holder = h('div'); const md2 = modal('Sending invitations', holder); await sendRun(holder, id, x.queued); md2.remove(); refresh(); openBatch(id, md); };
      const waiting = r.rows.filter(x => x.state === 'sent').length; rem.onclick = async () => { if (waiting && await askOK('Send a friendly reminder, with a fresh 7 days, to ' + waiting + ' business' + (waiting === 1 ? '' : 'es') + ' that have not registered yet?')) again({ batch: id, scope: 'waiting' }); }; rem.disabled = !waiting;
      const t = h('table', { class: 'tbl' }, h('tr', {}, ['Business', 'Email', 'Status', ''].map(x => col(x))));
      r.rows.forEach(x => {
        const [lab, cls] = STATE[x.state] || [x.state, 'y'], act = h('div', { style: 'display:flex;gap:6px;flex-wrap:wrap' });
        if (['failed', 'sent', 'expired', 'queued'].includes(x.state)) { const rs = h('button', { class: 'btn out sm' }, x.state === 'sent' ? 'Resend' : x.state === 'queued' ? 'Send now' : 'Send again'); rs.onclick = () => again({ scope: 'one', token: x.token }); act.append(rs); }
        if (['failed', 'sent', 'expired', 'queued'].includes(x.state) && x.state !== 'expired') { const cn = h('button', { class: 'btn out sm' }, 'Cancel'); cn.onclick = async () => { if (!await askOK('Cancel this invitation? The link will stop working.')) return; const y = await api('admin/agentlink/revoke', { token: x.token }); toast(y.msg); openBatch(id, md); }; act.append(cn); }
        t.append(h('tr', {}, h('td', {}, h('b', {}, x.business || '—')), h('td', { style: 'word-break:break-all' }, x.email), h('td', {}, h('span', { class: 'badge' + (cls ? ' ' + cls : '') }, lab), x.state === 'registered' && x.used_at ? h('div', { class: 'mut', style: 'font-size:12px;margin-top:4px' }, fmt(x.used_at)) : x.state === 'sent' && x.sent_at ? h('div', { class: 'mut', style: 'font-size:12px;margin-top:4px' }, 'sent ' + fmt(x.sent_at)) : null, x.send_error && x.state === 'failed' ? h('div', { class: 'mut', style: 'font-size:12px;margin-top:4px;max-width:260px' }, x.send_error) : null), h('td', {}, act)));
      });
      const head = h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px' }, h('span', { class: 'badge' }, c.sent + ' sent'), h('span', { class: 'badge' }, c.registered + ' registered'), c.failed ? h('span', { class: 'badge r' }, c.failed + ' failed') : null, c.pending ? h('span', { class: 'badge y' }, c.pending + ' waiting') : null, c.expired ? h('span', { class: 'badge r' }, c.expired + ' expired') : null, c.cancelled ? h('span', { class: 'badge r' }, c.cancelled + ' cancelled') : null);
      const tools = h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px' }, c.failed ? h('button', { class: 'btn sm', on: { click: () => again({ batch: id, scope: 'failed' }) } }, 'Retry the ' + c.failed + ' that failed') : null, rem, h('button', { class: 'btn out sm', on: { click: () => report(id) } }, ic('download', 14), 'Download report'));
      area.append(h('p', { class: 'mut', style: 'margin-bottom:10px' }, r.batch.filename + ' · ' + fmt(r.batch.created)), head, tools, h('div', { class: 'ov', style: 'max-height:55vh;overflow:auto' }, t));
      var md = modal('Batch #' + id, area);
    }
    await refresh(); return box;
  }
  return { card };
})();
