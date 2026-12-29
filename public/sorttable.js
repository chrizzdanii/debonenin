/* Adds "Sort by" to every list table. A table marked data-sort="off" sorts on the server instead. */
(() => {
  const saved = {};
  const value = td => {
    const s = (td ? td.textContent : '').trim();
    if (window.DV_TIMES && s in window.DV_TIMES) return window.DV_TIMES[s];
    const ago = s.match(/^(\d+) (min|hr|d) ago$/); if (ago) return Date.now() - ago[1] * { min: 6e4, hr: 36e5, d: 864e5 }[ago[2]];
    if (s === 'just now') return Date.now();
    const n = s.replace(/[\u20a6,\s]/g, ''); if (/^[+-]?\d+(\.\d+)?$/.test(n)) return Number(n);
    return s === '' || s === '\u2014' || s === '-' ? null : s.toLowerCase();
  };
  const cmp = (a, b, d) => a === null ? (b === null ? 0 : 1) : b === null ? -1 : d * (typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b), undefined, { numeric: true }));
  function enhance(t) {
    if (t.dataset.sort || t.classList.contains('chatpr')) return;
    const all = [...t.querySelectorAll('tr')], head = all[0], rows = all.slice(1);
    if (!head || rows.length < 2 || !head.querySelector('th') || rows.some(r => r.querySelector('th,td[colspan]'))) return;
    t.dataset.sort = 'on';
    const names = [...head.children].map(c => c.textContent.trim()), key = location.hash + '|' + names.join();
    const state = saved[key] || (saved[key] = { col: -1, dir: 1 });
    const sel = document.createElement('select'), btn = document.createElement('button'), bar = document.createElement('div'), lab = document.createElement('label');
    sel.add(new Option('Newest / default', -1)); names.forEach((n, i) => { if (n) sel.add(new Option(n, i)); });
    btn.type = 'button'; btn.className = 'btn out sm'; bar.className = 'sortbar'; lab.append('Sort by ', sel); bar.append(lab, btn);
    const find = document.createElement('input'), picks = [];
    find.type = 'search'; find.placeholder = 'Search this list…'; find.setAttribute('aria-label', 'Search this list'); find.value = state.find || ''; bar.prepend(find);
    names.forEach((n, i) => {
      if (!/status|^payment$|^online$|^email$|^device$/i.test(n)) return;
      const vals = [...new Set(rows.map(r => r.children[i]?.textContent.trim()))].filter(Boolean); if (vals.length < 2 || vals.length > 8) return;
      const p = document.createElement('select'); p.setAttribute('aria-label', 'Filter by ' + n); p.add(new Option('All: ' + n.replace(/ status$/i, ''), '')); vals.forEach(v => p.add(new Option(v, v)));
      p.value = state['f' + i] || ''; p.onchange = () => { state['f' + i] = p.value; apply(); }; picks.push([i, p]); bar.append(p);
    });
    find.oninput = () => { state.find = find.value; apply(); };
    const apply = () => {
      rows.forEach(r => { const hit = r.textContent.toLowerCase().includes(find.value.trim().toLowerCase()) && picks.every(([i, p]) => !p.value || r.children[i]?.textContent.trim() === p.value); r.style.display = hit ? '' : 'none'; });
      sel.value = state.col; btn.hidden = state.col < 0; btn.textContent = state.dir > 0 ? '\u2191 Ascending' : '\u2193 Descending';
      const list = state.col < 0 ? rows : [...rows].sort((a, b) => cmp(value(a.children[state.col]), value(b.children[state.col]), state.dir));
      list.forEach(r => r.parentNode.append(r));
    };
    sel.onchange = () => { state.col = Number(sel.value); state.dir = /date|when|updated|amount|balance|fee|paid|credit|checked/i.test(names[state.col] || '') ? -1 : 1; apply(); };
    btn.onclick = () => { state.dir = -state.dir; apply(); };
    t.before(bar); apply();
  }
  let timer;
  new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(() => document.querySelectorAll('table.tbl').forEach(enhance), 40); }).observe(document.documentElement, { childList: true, subtree: true });
})();
