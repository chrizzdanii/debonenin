/* Admin screen: Live Analytics. Refreshes every 10 seconds while open. */
const LIVE = {
  async page(m) {
    const box = h('div', { class: 'ax' }, h('p', { class: 'mut' }, 'Loading live data…'));
    const list = h('div'), when = h('select', { 'aria-label': 'Visitors period' }, [[0, 'Today'], [1, 'Yesterday'], [6, 'Last 7 days']].map(([v, l]) => h('option', { value: v }, l)));
    m.append(crumb(['Dashboard'], ['Admin'], ['Live Analytics']), titleRow('chart', 'Live Analytics', 'Admin'), box, h('section', { class: 'cd pad', style: 'margin-top:20px' }, h('h3', {}, 'Visitors: who, when and last page'), when, list));
    let drawn = '';
    const visitors = rows => { const sig = JSON.stringify(rows); if (sig === drawn) return; drawn = sig;
      const t = h('table', { class: 'tbl' }, h('tr', {}, ['Who', 'Online', 'Arrived', 'Left / last seen', 'Last page', 'Pages viewed', 'Journey', 'Device', 'Came from'].map(x => h('th', {}, x))));
      rows.forEach(v => t.append(h('tr', {}, [v.name || v.email || 'Guest ' + v.vid.slice(0, 4), v.online ? 'Online' : 'Left', fmt(v.first), fmt(v.last), v.page, v.views, v.path, v.device, v.ref || 'Direct'].map(c => h('td', {}, String(c))))));
      list.replaceChildren(h('p', { class: 'mut' }, rows.length + ' visitors'), h('div', { style: 'overflow-x:auto' }, t)); };    const num = n => Number(n || 0).toLocaleString('en-NG');
    const dur = s => s == null ? 'signed in' : s < 60 ? s + 's' : Math.round(s / 60) + ' min';
    const dev = d => d === 'Computer' ? 'panel' : 'phone';
    const panel = (icon, title, body, wide) => h('section', { class: 'cd ax-panel' + (wide ? ' wide' : '') }, h('h3', {}, ic(icon, 17), title), body);
    const none = t => h('p', { class: 'mut' }, t);
    const kpi = (icon, tone, label, v, note, up) => h('div', { class: 'cd ax-kpi ' + tone }, h('span', { class: 'ax-ic' }, ic(icon, 20)), h('span', { class: 'mut' }, label), h('b', {}, num(v)), h('small', { class: up === undefined ? 'mut' : up ? 'up' : 'dn' }, note));
    const versus = (a, b) => [b ? (a >= b ? '▲ ' : '▼ ') + Math.abs(Math.round((a - b) / b * 100)) + '% vs all of yesterday' : 'No visits yesterday', b ? a >= b : undefined];
    const bars = (rows, icon) => { const max = Math.max(1, ...rows.map(x => x.n)); return rows.length ? h('ul', { class: 'ax-bars' }, rows.map(x => h('li', { style: '--w:' + (x.n / max * 100) + '%' }, ic(icon(x.k), 15), h('span', { title: x.k }, x.k), h('b', {}, num(x.n)), x.p === undefined ? '' : h('small', {}, num(x.p) + (x.p === 1 ? ' visitor' : ' visitors'))))) : none('Nothing yet.'); };
    const area = per => {
      const max = Math.max(1, ...per), pts = per.map((n, i) => (i * 600 / 29).toFixed(1) + ',' + (130 - n / max * 120).toFixed(1)).join(' ');
      return h('div', {}, h('div', { class: 'ax-chart', role: 'img', 'aria-label': 'Views per minute, highest ' + max, html: '<svg viewBox="0 0 600 130" preserveAspectRatio="none"><path class="g" d="M0 10H600M0 70H600M0 130H600"/><polygon points="0,130 ' + pts + ' 600,130"/><polyline points="' + pts + '"/></svg>' }), h('div', { class: 'ax-axis mut' }, h('span', {}, '30 min ago'), h('span', {}, 'Peak: ' + Math.max(...per) + ' per minute'), h('span', {}, 'Now')));
    };
    const columns = days => { const d = days.slice().reverse(), max = Math.max(1, ...d.map(x => x.n)); return d.length ? h('div', { class: 'ax-cols' }, d.map(x => h('div', { title: x.k + ': ' + x.n + ' views, ' + x.p + ' visitors' }, h('b', {}, num(x.n)), h('i', { style: 'height:' + Math.max(3, x.n / max * 110) + 'px' }), h('small', {}, x.k)))) : none('Nothing yet.'); };
    const load = async () => {
      if (!box.isConnected && box.dataset.on) return;
      if (!document.hidden) try {
        const r = await (await fetch('/api/admin/live', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ back: when.value }) })).json();
        if (!r.ok) box.replaceChildren(h('p', {}, r.msg || 'Could not load.'));
        else {
          visitors(r.people);
          const s = r.sum, per = Array.from({ length: 30 }, (_, i) => (r.mins.find(x => x.m === 29 - i) || {}).n || 0);
          box.replaceChildren(
            h('div', { class: 'ax-hero' }, h('div', {}, h('span', { class: 'ax-live' }, 'Live'), h('strong', {}, num(r.now.length)), h('p', {}, r.now.length === 1 ? 'person on the website now' : 'people on the website now')),
              h('p', {}, 'Updated ' + new Date().toLocaleTimeString() + '. Days follow Nigeria time. Your own visits are not counted.')),
            h('div', { class: 'ax-kpis' }, kpi('eye', 'v', 'Page views today', s.views, ...versus(s.views, s.yviews)), kpi('users', 'g', 'Visitors today', s.people, ...versus(s.people, s.ypeople)), kpi('clock', 'o', 'Last 7 days', s.week, 'page views'), kpi('chart', 'b', 'Last 30 days', s.month, 'page views'), kpi('globe', 'v', 'All time', s.total, 'page views')),
            h('div', { class: 'ax-grid' },
              panel('bolt', 'Views per minute', area(per), true),
              panel('users', 'Who is here now', r.now.length ? h('ul', { class: 'ax-feed' }, r.now.map(v => h('li', {}, h('span', { class: 'ax-ic' }, ic(dev(v.device), 16)), h('div', {}, h('b', {}, v.name || v.email || 'Visitor'), h('small', {}, 'Viewing ' + v.page)), h('div', { class: 'r' }, h('b', {}, dur(v.secs)), h('small', {}, 'from ' + (v.ref || 'Direct')))))) : none('No one is browsing right now. New visitors appear here within seconds.'), true),
              panel('file', 'Top pages today', bars(r.pages, () => 'file')),
              panel('globe', 'Where visitors came from today', bars(r.refs, () => 'globe')),
              panel('phone', 'Devices today', bars(r.devices, dev)),
              panel('list', 'Most viewed pages, all time', bars(r.ever, () => 'file')),
              panel('chart', 'Last 14 days', columns(r.days), true)));
        }
      } catch {}
      box.dataset.on = 1; setTimeout(load, 10000);
    };
    when.onchange = async () => { const r = await api('admin/live', { back: when.value }); if (r.ok) visitors(r.people); };
    load();
  }
};

/* Admin screen: what people asked the chatbot and voice assistant. */
const ASSIST = { async page(m) {
  m.append(h('h2', {}, 'Chat & Voice History'), h('p', { class: 'mut' }, 'Newest 1,000, kept 90 days. Numbers and email addresses are hidden.'));
  const r = await api('admin/assist');
  if (!r.ok) return m.append(h('p', {}, 'Setup needed: run supabase/20-assist-log.sql once.'));
  const t = h('table', { class: 'tbl' }, h('tr', {}, ['Who', 'Type status', 'Question or command', 'Result status', 'When'].map(x => h('th', {}, x))));
  r.rows.forEach(x => t.append(h('tr', {}, [x.name || x.email || 'Guest', x.kind === 'voice' ? 'Voice' : 'Chat', x.q, x.ok ? 'Answered' : 'Failed', fmt(x.at)].map(c => h('td', {}, String(c))))));
  m.append(r.rows.length ? h('div', { style: 'overflow-x:auto' }, t) : h('p', { class: 'mut' }, 'Nothing yet.'));
} };
