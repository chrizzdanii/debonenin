/* App screens: write a review (customer) and reviews + signup sources (admin). */
const REVIEWS = {
  async write(m) {
    const stars = h('select', {}, [5, 4, 3, 2, 1].map(n => h('option', { value: n }, '★'.repeat(n)))), body = h('textarea', { rows: 4, maxlength: 400, placeholder: 'What did you use, and how was it?' }), ok = h('input', { type: 'checkbox' });
    const send = h('button', { class: 'btn' }, 'Send review');
    send.onclick = async () => { const r = await api('review/submit', { stars: stars.value, body: body.value, consent: ok.checked }); toast(r.msg); };
    m.append(h('h2', {}, 'Rate DEBONE'), h('label', { class: 'lbl' }, 'Your rating'), stars, h('label', { class: 'lbl' }, 'Your review'), body, h('label', { style: 'display:flex;gap:8px;margin:12px 0' }, ok, h('span', {}, 'Show my review on the website with my first name and initial.')), send);
  },
  async admin(m) {
    const box = h('div'); m.append(h('h2', {}, 'Reviews & Signup Sources'), box);
    const load = async d => {
      const r = await api('admin/reviews', d || {}); if (!r.ok) return box.replaceChildren(h('p', {}, 'Setup needed: run supabase/19-reviews-source.sql once.'));
      box.replaceChildren(h('h3', {}, 'How customers heard about us'), h('table', { class: 'tbl' }, r.heard.map(x => h('tr', {}, h('td', {}, x.k), h('td', {}, String(x.n))))), h('h3', { style: 'margin-top:22px' }, 'Reviews'),
        ...(r.rows.length ? r.rows.map(v => h('div', { style: 'border:1px solid var(--line);border-radius:12px;padding:12px;margin-bottom:10px' }, h('b', {}, v.name + ' · ' + '★'.repeat(v.stars)), h('p', {}, v.body), h('button', { class: 'btn out', on: { click: () => load({ id: v.uid, act: v.approved ? 'hide' : 'show' }) } }, v.approved ? 'Hide' : 'Approve'))) : [h('p', { class: 'mut' }, 'No reviews yet.')]));
    };
    load();
  }
};
