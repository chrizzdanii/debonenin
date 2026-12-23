/* DEBONE Digital Hub - Bulk Upload page (#/bulk).
   Steps: 1 pick a service and download its simple Excel template, 2 upload the filled file, 3 check every row (nothing is charged),
   4 submit, 5 download the report. Server side: bulk-run.js. Loaded before app.js; uses its helpers (h, ic, N, api, crumb, titleRow ...). */
window.BULKUP = (() => {
  const put = (el, ...kids) => el.replaceChildren(...kids.flat(9).filter(x => x != null && x !== false));
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const readAsDataUrl = f => new Promise((ok, no) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = no; fr.readAsDataURL(f); });
  const csvCell = v => { let s = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s; return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  function saveCsv(name, rows) { const a = h('a', { href: URL.createObjectURL(new Blob(['\uFEFF' + rows.map(r => r.map(csvCell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' })), download: name }); document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); }
  const navItems = () => [['bulk', 'Bulk Upload', 'file']];
  const tiles = () => [{ id: 'bulk', t: 'Bulk Upload (Excel)', i: 'file', hot: 1, tab: 'Identity' }, { id: 'bulk', t: 'Bulk Upload (Excel)', i: 'file', hot: 0, tab: 'NIN Agency' }];

  async function page(m) {
    m.append(crumb(['Dashboard'], ['Bulk Upload']), titleRow('file', 'Bulk Upload', 'Excel · up to 100 rows'));
    const r = await api('bulk/services'); if (!r.ok) return m.append(h('p', { class: 'msg' }, r.msg || 'Could not load. Please try again.'));
    const card = h('div', { class: 'cd pad ov' }), work = h('div', { style: 'margin-top:20px' }); m.append(card, work);
    const groups = {}; r.services.forEach(s => (groups[s.group] = groups[s.group] || []).push(s));
    const sel = h('select', { 'aria-label': 'Service' }, h('option', { value: '' }, 'Choose a service…'), Object.keys(groups).map(g => h('optgroup', { label: g }, groups[g].map(s => h('option', { value: s.key }, s.label)))));
    const info = h('div', { style: 'margin:14px 0' }), file = h('input', { type: 'file', accept: '.xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'aria-label': 'Filled Excel or CSV file' });
    const check = h('button', { class: 'btn', type: 'button' }, ic('check', 16), 'Check my file');
    const again = h('input', { type: 'checkbox' });
    const step = (n, t) => h('div', { style: 'display:flex;gap:10px;align-items:center;margin:0 0 8px' }, h('span', { class: 'badge' }, String(n)), h('b', {}, t));
    put(card,
      h('p', { class: 'mut', style: 'margin:0 0 16px;max-width:760px' }, 'Have many people to process? Download the simple Excel template, fill one person per row, and upload it. We check every row first and nothing is charged until you press Submit. Results go to My Results and My Requests, just like a single request.'),
      step(1, 'Choose the service'), h('div', { class: 'ig', style: 'max-width:440px' }, ic('list'), sel), info,
      step(2, 'Upload your filled file'), h('div', { style: 'display:flex;gap:10px;flex-wrap:wrap;align-items:center' }, h('div', { class: 'ig', style: 'flex:1;min-width:230px;max-width:440px' }, ic('file'), file), check),
      h('label', { style: 'display:flex;gap:8px;align-items:center;margin-top:10px;font-size:13px' }, again, 'Also process people I already sent today (you will be charged again)'));
    const draw = () => {
      const s = r.services.find(x => x.key === sel.value); work.replaceChildren(); if (!s) return put(info);
      put(info, h('div', { class: 'mfee' }, h('div', {}, h('b', {}, s.label), h('div', { class: 'mut', style: 'font-size:13px' }, 'Your price: ' + (s.price != null ? N(s.price) : '-') + ' per row · Columns: ' + s.fields.join(', '))),
        h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin-top:10px' }, h('a', { class: 'btn out sm', href: '/api/bulk/template?service=' + encodeURIComponent(s.key), download: '' }, ic('file', 15), 'Download Excel template'), h('a', { class: 'btn out sm', href: '/api/bulk/template?service=' + encodeURIComponent(s.key) + '&fmt=csv', download: '' }, 'CSV version'))));
    };
    sel.onchange = draw; draw();

    check.onclick = async () => {
      if (!sel.value) return toast('Choose a service first.'); const f = file.files[0]; if (!f) return toast('Choose your filled file first.'); if (f.size > 1024 * 1024) return toast('That file is larger than 1 MB.');
      check.disabled = true; const p = await api('bulk/preview', { service: sel.value, name: f.name, again: again.checked, dataUrl: await readAsDataUrl(f) }); check.disabled = false;
      if (!p.ok) return toast(p.msg || 'Could not read that file.'); preview(p, f.name);
    };

    function preview(p, fname) {
      const c = p.counts, enough = p.bal >= p.total, state = new Map(); // n -> result
      const bar = h('div', { style: 'height:10px;background:var(--line);border-radius:99px;overflow:hidden;margin:12px 0 6px' }, h('div', { style: 'height:100%;width:0;background:var(--y);border-radius:99px;transition:width .3s' })), txt = h('div', { class: 'mut', style: 'font-weight:600' });
      const area = h('div'), tbl = h('table', { class: 'tbl' });
      const paint = () => {
        tbl.replaceChildren(h('tr', {}, h('th', {}, 'Row'), p.head.map(x => h('th', {}, x)), h('th', {}, 'Result')));
        p.rows.forEach(x => { const st = state.get(x.n), res = x.status === 'ok' ? (st ? h('span', { class: 'badge ' + (st.ok ? '' : 'r'), title: st.msg }, st.ok ? (st.submitted ? 'Submitted' : 'Done') : st.unsure ? 'Check' : 'Not done') : h('span', { class: 'badge y' }, 'Ready')) : h('span', { class: 'badge r' }, x.why);
          tbl.append(h('tr', {}, h('td', { class: 'mut' }, x.n), x.vals.map(v => h('td', { style: 'word-break:break-all' }, v || h('span', { class: 'mut' }, '-'))), h('td', {}, res, st && !st.ok ? h('div', { class: 'mut', style: 'font-size:12px;margin-top:4px;max-width:320px' }, st.msg) : null))); });
      };
      paint();
      const send = h('button', { class: 'btn', type: 'button' }, ic('send', 16), 'Submit ' + c.ok + ' request' + (c.ok === 1 ? '' : 's') + ' (' + N(p.total) + ')'), cancel = h('button', { class: 'btn out', type: 'button' }, 'Cancel');
      send.disabled = !c.ok || !enough;
      cancel.onclick = () => { work.replaceChildren(); file.value = ''; };
      send.onclick = async () => {
        if (!await askOK('Submit ' + c.ok + ' ' + p.service.label + ' request' + (c.ok === 1 ? '' : 's') + '? ' + N(p.total) + ' will be taken from your wallet. Any row that fails is returned to you automatically.')) return;
        send.disabled = cancel.disabled = true; let todo = p.items.slice(), stalled = 0, stopMsg = '';
        const total = todo.length, fill = bar.firstChild; let waits = 0;
        while (todo.length) {
          const rows = todo.slice(0, 3), y = await api('bulk/run', { service: p.service.key, batch: p.batch, price: p.price, items: rows });
          if (!y.ok) { if (++stalled > 8) { stopMsg = (y.msg || 'Stopped.') + ' Check your connection, then My Requests and Transactions. Uploading the same file again will skip rows already sent.'; break; } await sleep(5000); continue; } stalled = 0;
          y.done.forEach(d => state.set(d.n, d)); if (y.bal != null) setBal(y.bal);
          todo = todo.filter(it => !state.has(it.n));
          if (y.stop === 'price') { stopMsg = 'The price changed while you were sending, so the remaining rows were not sent and not charged. Press Check my file again to see the new price.'; break; }
          if (y.wait) { if (++waits > 30) { stopMsg = 'A row is taking too long. Check My Requests and Transactions before sending it again.'; break; } await sleep(4000); }
          if (y.stop === 'low') { stopMsg = 'Your wallet ran out of money, so the remaining rows were not sent and were not charged. Fund your wallet and upload the remaining rows again.'; break; }
          fill.style.width = Math.round(100 * (total - todo.length) / total) + '%'; txt.textContent = (total - todo.length) + ' of ' + total + ' processed…'; paint();
        }
        const ok = [...state.values()].filter(x => x.ok).length, unsure = [...state.values()].filter(x => x.unsure).length, bad = state.size - ok - unsure; paint(); fill.style.width = '100%';
        txt.textContent = ok + ' done' + (bad ? ', ' + bad + ' not done (not charged)' : '') + (unsure ? ', ' + unsure + ' to confirm (check Transactions)' : '') + (todo.length ? ', ' + todo.length + ' not sent' : '') + '.' + (stopMsg ? ' ' + stopMsg : '');
        const rep = h('button', { class: 'btn out', type: 'button' }, ic('file', 15), 'Download report');
        rep.onclick = () => saveCsv('DEBONE-bulk-report.csv', [['Row', ...p.head, 'Result', 'Details'], ...p.rows.map(x => { const st = state.get(x.n); return [x.n, ...x.vals, x.status !== 'ok' ? 'Skipped' : st ? (st.ok ? (st.submitted ? 'Submitted' : 'Done') : st.unsure ? 'Check' : 'Not done') : 'Not sent', x.status !== 'ok' ? x.why : st ? st.msg : '']; })]);
        put(area, h('div', { style: 'display:flex;gap:10px;flex-wrap:wrap;margin-top:14px' }, rep, h('a', { class: 'btn out', href: '#/requests' }, 'My Requests'), h('a', { class: 'btn out', href: '#/results' }, 'My Results'), todo.length ? h('a', { class: 'btn', href: '#/deposit' }, ic('plus', 15), 'Fund wallet') : null));
      };
      put(work, h('div', { class: 'cd pad ov' }, h('h3', { style: 'margin:0 0 6px' }, 'Check of ' + fname),
        h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin:8px 0 12px' }, h('span', { class: 'badge' }, c.ok + ' ready'), c.bad ? h('span', { class: 'badge r' }, c.bad + ' with a mistake (skipped)') : null, c.dup ? h('span', { class: 'badge r' }, c.dup + ' repeated (skipped)') : null, c.sent ? h('span', { class: 'badge y' }, c.sent + ' already sent (skipped)') : null, h('span', { class: 'badge y' }, 'Total ' + N(p.total)), h('span', { class: 'badge ' + (enough ? '' : 'r') }, 'Your wallet ' + N(p.bal))),
        !enough ? h('p', { class: 'msg', role: 'alert' }, 'Your wallet is short by ' + N(p.total - p.bal) + '. Fund it first, then press Check my file again.') : null,
        c.bad ? h('p', { class: 'mut', style: 'margin:0 0 10px' }, 'Rows with a mistake are skipped. Fix them in your file and upload only those rows again, or just continue with the ready ones.') : null,
        h('div', { class: 'ov', style: 'max-height:380px;overflow:auto;border:1px solid var(--line);border-radius:12px' }, tbl),
        h('div', { style: 'display:flex;gap:10px;flex-wrap:wrap;margin-top:16px' }, send, cancel, !enough ? h('a', { class: 'btn', href: '#/deposit' }, ic('plus', 15), 'Fund wallet') : null),
        bar, txt, area));
    }
  }
  return { page, navItems, tiles };
})();
