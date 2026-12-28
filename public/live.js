/* Admin screen: Live Analytics. Refreshes every 10 seconds while open. */
const LIVE = {
  async page(m) {
    const box = h('div'); m.append(h('h2', {}, 'Live Analytics'), box);
    const table = (title, heads, rows) => { const t = h('table', { class: 'tbl' }, h('tr', {}, heads.map(x => h('th', {}, x)))); rows.forEach(r => t.append(h('tr', {}, r.map(c => h('td', {}, String(c)))))); return h('div', { style: 'margin-top:22px;overflow-x:auto' }, h('h3', {}, title), rows.length ? t : h('p', { class: 'mut' }, 'Nothing yet.')); };
    const card = (label, v, note) => h('div', { style: 'flex:1;min-width:140px;border:1px solid #8884;border-radius:14px;padding:14px' }, h('div', { class: 'mut' }, label), h('div', { style: 'font-size:30px;font-weight:700' }, String(v)), h('div', { class: 'mut' }, note || ''));
    const load = async () => {
      if (!box.isConnected && box.dataset.on) return;
      if (!document.hidden) try {
        const r = await (await fetch('/api/admin/live', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).json();
        if (!r.ok) box.replaceChildren(h('p', {}, r.msg || 'Could not load.'));
        else {
          const s = r.sum, per = Array.from({ length: 30 }, (_, i) => (r.mins.find(x => x.m === 29 - i) || {}).n || 0), max = Math.max(1, ...per);
          box.replaceChildren(
            h('p', { class: 'mut' }, 'Updated ' + new Date().toLocaleTimeString() + ' · days follow Nigeria time · your own visits are not counted'),
            h('div', { style: 'display:flex;gap:12px;flex-wrap:wrap' }, card('On the website now', r.now.length, 'active in the last minute'), card('Page views today', s.views, 'yesterday: ' + s.yviews), card('Visitors today', s.people, 'yesterday: ' + s.ypeople), card('Last 7 days', s.week, 'page views'), card('Last 30 days', s.month, 'page views'), card('All time', s.total, 'page views')),
            h('h3', { style: 'margin-top:22px' }, 'Views per minute, last 30 minutes'),
            h('div', { style: 'display:flex;align-items:flex-end;gap:2px;height:80px' }, per.map(n => h('div', { title: n + ' views', style: 'flex:1;background:#7c3aed;border-radius:3px 3px 0 0;height:' + Math.max(2, n / max * 100) + '%' }))),
            table('People on the website now', ['Who', 'Page', 'Device', 'Came from', 'Time on site'], r.now.map(v => [v.name || v.email || 'Visitor', v.page, v.device, v.ref || 'Direct', v.secs < 60 ? v.secs + 's' : Math.round(v.secs / 60) + ' min'])),
            table('Top pages today', ['Page', 'Views', 'Visitors'], r.pages.map(x => [x.k, x.n, x.p])),
            table('All pages, all time (top 30)', ['Page', 'Views'], r.ever.map(x => [x.k, x.n])),
            table('Where visitors came from today', ['Source', 'Views', 'Visitors'], r.refs.map(x => [x.k, x.n, x.p])),
            table('Devices today', ['Device', 'Views', 'Visitors'], r.devices.map(x => [x.k, x.n, x.p])),
            table('Last 14 days', ['Day', 'Views', 'Visitors'], r.days.map(x => [x.k, x.n, x.p])));
        }
      } catch {}
      box.dataset.on = 1; setTimeout(load, 10000);
    };
    load();
  }
};
