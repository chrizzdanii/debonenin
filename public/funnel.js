/* Admin: Sign-up Funnel (where new customers stop before funding) and the customer journey view. Also sends the page tracking. */
const FUNNEL = (() => {
  let last = '', lastAt = 0;
  // fire-and-forget: never slows the page and never shows an error
  function track(view) {
    try {
      if (!ME || ME.admin || !view) return;
      const now = Date.now(); if (view === last && now - lastAt < 20000) return; last = view; lastAt = now;
      fetch('/api/track', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ page: view }), keepalive: true }).catch(() => {});
    } catch (e) { /* tracking must never break the site */ }
  }
  const say = id => { if (!id) return 'Never opened anything'; try { const all = NAV().flatMap(s => s[1]); const f = all.find(r => r[0] === id); if (f) return f[1]; } catch (e) { /* fall through */ } const p = (typeof PAGES !== 'undefined' ? PAGES : []).find(x => x.id === id); return p ? p.t : id.replace(/[\/_-]+/g, ' '); };
  const ago = d => d ? fmt(d) : '—';

  async function journey(u) {
    const r = await api('admin/user/journey', { id: u.id }); if (!r.ok) return toast(r.msg || 'Could not load.');
    const list = h('div', { style: 'max-height:55vh;overflow:auto' });
    if (!r.visits.length) list.append(h('p', { class: 'mut' }, 'No pages recorded yet for this customer.'));
    else { const t = h('table', { class: 'tbl' }, h('tr', {}, ['Page', 'When'].map(x => h('th', {}, x)))); r.visits.forEach(v => t.append(h('tr', {}, h('td', {}, say(v.page)), h('td', { class: 'mut', style: 'white-space:nowrap' }, fmt(v.at))))); list.append(t); }
    modal((u.name || u.email) + ' – pages opened', h('p', { class: 'mut', style: 'margin:0 0 10px' }, 'Newest first. Last page: ', h('b', {}, say(r.user.last_page)), r.user.last_page_at ? ' at ' + fmt(r.user.last_page_at) : ''), list);
  }

  async function page(m) {
    m.append(crumb(['Dashboard'], ['Sign-up Funnel']), titleRow('chart', 'Sign-up Funnel', 'New customers → funded wallet'));
    m.append(h('div', { class: 'cd pad', style: 'margin-bottom:16px' }, h('h3', { style: 'margin:0 0 4px' }, 'Download customer activity'), h('p', { class: 'mut', style: 'margin:0 0 12px;font-size:13.5px;max-width:760px' }, 'One row per customer: last page they visited, last login, wallet, funding and spending, and the stage they stopped at (signed up only, started funding, funded but never used, active, dormant) with a suggested follow-up. Use it to see why people sign up but do not fund or buy.'), h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' }, [['All customers', 0], ['Joined last 7 days', 7], ['Last 30 days', 30], ['Last 90 days', 90]].map(([l, d]) => h('a', { class: 'btn out sm', href: '/api/admin/export/activity?fmt=xlsx&days=' + d, download: '' }, ic('file', 15), l + ' (Excel)')), h('a', { class: 'btn out sm', href: '/api/admin/export/activity?fmt=csv', download: '' }, 'CSV'))));
    const body = h('div', {}); let days = 30;
    const sel = h('select', { 'aria-label': 'Period' }, [[7, 'Last 7 days'], [30, 'Last 30 days'], [90, 'Last 90 days'], [365, 'Last 12 months']].map(([v, l]) => h('option', { value: v, selected: v === days }, l)));
    m.append(h('div', { class: 'cd pad', style: 'display:flex;gap:12px;align-items:center;flex-wrap:wrap' }, h('b', {}, 'Customers who signed up in'), sel, h('span', { class: 'mut', style: 'font-size:13px' }, 'Staff and suspended accounts are left out.')), body);
    async function load() {
      body.replaceChildren(h('p', { class: 'mut', style: 'padding:14px' }, 'Loading…'));
      const r = await api('admin/funnel', { days }); body.replaceChildren();
      if (!r.ok) return body.append(h('div', { class: 'cd pad' }, emptyBox('lock', 'Could not load', r.msg || 'Try again.')));
      const s = r.steps, top = s.joined || 1;
      const rows = [['Signed up', s.joined, 'Created an account'], ['Confirmed email', s.verified, 'Clicked the link in the welcome email'], ['Opened Fund Wallet', s.opened, r.tracking ? 'Saw the funding page' : 'Needs the setup below'], ['Started a payment', s.started, 'Asked for bank details or started Paystack'], ['Funded the wallet', s.funded, 'Money actually arrived'], ['Placed an order', s.ordered, 'Bought a service']];
      const fun = h('div', { class: 'cd pad', style: 'margin-top:14px' }, h('h3', { style: 'margin:0 0 12px' }, 'Where new customers stop'));
      rows.forEach(([l, n, d], i) => {
        const pct = Math.round(n / top * 100), prev = i ? rows[i - 1][1] : n, lost = i && prev ? Math.round((prev - n) / prev * 100) : 0;
        fun.append(h('div', { style: 'margin:10px 0' }, h('div', { style: 'display:flex;justify-content:space-between;gap:10px;font-size:14px' }, h('span', {}, h('b', {}, l), ' ', h('span', { class: 'mut', style: 'font-size:12.5px' }, d)), h('span', {}, h('b', {}, n), ' · ' + pct + '%' + (i && lost > 0 ? ' · ' + lost + '% left here' : ''))),
          h('div', { style: 'height:10px;border-radius:6px;background:var(--line);overflow:hidden;margin-top:5px' }, h('div', { style: 'height:100%;width:' + Math.max(pct, n ? 2 : 0) + '%;background:var(--pri,#0a7)' }))));
      });
      body.append(fun);
      if (!r.tracking) body.append(h('div', { class: 'cd pad', style: 'margin-top:14px' }, emptyBox('lock', 'One database update is needed for page tracking', 'In Supabase open the SQL editor, run the file supabase/10-activity-funnel.sql once, then reload this page. The numbers above already work; "Opened Fund Wallet" and the last page each customer visited start filling after that.')));
      if (r.tracking && r.stopped.length) { const t = h('table', { class: 'tbl' }, h('tr', {}, ['Last page they were on', 'Customers who never funded'].map(x => h('th', {}, x)))); r.stopped.forEach(x => t.append(h('tr', {}, h('td', {}, say(x.page === '(never opened anything)' ? '' : x.page)), h('td', {}, h('b', {}, x.n))))); body.append(h('div', { class: 'cd pad', style: 'margin-top:14px;overflow:auto' }, h('h3', { style: 'margin:0 0 4px' }, 'Where people were when they stopped'), h('p', { class: 'mut', style: 'margin:0 0 10px;font-size:13px' }, 'The last page each non-funding customer opened. A big number on one page is the thing to fix.'), t)); }
      const t = h('table', { class: 'tbl' }, h('tr', {}, ['Customer', 'Joined', 'Email', ...(r.tracking ? ['Last page', 'Pages opened', ''] : []), 'Payment', 'Online status'].map(x => h('th', {}, x))));
      r.people.forEach(p => t.append(h('tr', {}, h('td', {}, p.name || '—', h('div', { class: 'mut', style: 'font-size:12px' }, p.email)), h('td', { class: 'mut', style: 'white-space:nowrap' }, ago(p.created)), h('td', {}, h('span', { class: 'badge ' + (p.email_verified ? '' : 'y') }, p.email_verified ? 'Confirmed' : 'Not confirmed')),
        ...(r.tracking ? [h('td', {}, say(p.last_page), p.last_page_at ? h('div', { class: 'mut', style: 'font-size:12px' }, fmt(p.last_page_at)) : ''), h('td', {}, p.visits), h('td', {}, h('button', { class: 'btn out sm', type: 'button', on: { click: () => journey(p) } }, 'See pages'))] : []),
        h('td', {}, p.started ? h('span', { class: 'badge y' }, 'Started, not paid') : h('span', { class: 'mut' }, 'Never started')), h('td', {}, p.online ? 'Online' : 'Offline'))));
      body.append(h('div', { class: 'cd pad', style: 'margin-top:14px;overflow:auto' }, h('h3', { style: 'margin:0 0 4px' }, 'Customers who have not funded (' + r.people.length + (r.people.length === 100 ? '+, newest 100' : '') + ')'), h('p', { class: 'mut', style: 'margin:0 0 10px;font-size:13px' }, 'Reach out to the ones who started a payment but did not finish: they wanted to pay and something stopped them.'), r.people.length ? t : h('p', { class: 'mut' }, 'Everyone in this period has funded. 🎉')));
    }
    const vm = h('div', {}); m.append(vm);
    api('admin/voice/misses').then(r => { if (!r || !r.ok) return; const c = h('div', { class: 'cd pad', style: 'margin-top:14px;overflow:auto' }, h('h3', { style: 'margin:0 0 4px' }, 'Searches that found nothing'), h('p', { class: 'mut', style: 'margin:0 0 10px;font-size:13px' }, 'Words customers said or typed in the finder (last 30 days, no names). Tell me the common ones and I will teach the finder.'));
      if (!r.on) c.append(emptyBox('lock', 'One database update is needed', 'Run supabase/11-voice-misses.sql in Supabase once, then reload.')); else if (!r.rows.length) c.append(h('p', { class: 'mut' }, 'Nothing yet. Good: the finder understood everyone.')); else { const t = h('table', { class: 'tbl' }, h('tr', {}, ['What they said', 'Times', 'Last'].map(x => h('th', {}, x)))); r.rows.forEach(x => t.append(h('tr', {}, h('td', {}, x.phrase), h('td', {}, h('b', {}, x.n)), h('td', { class: 'mut' }, fmt(x.last))))); c.append(t); } vm.append(c); });
    sel.onchange = () => { days = Number(sel.value); load(); }; load();
  }
  return { page, track, say, journey };
})();
