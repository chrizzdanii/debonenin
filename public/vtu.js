/* DEBONE Digital Hub - Buy Data, Cable TV, Electricity, Exam Pins, and the admin pricing page.
   Loaded before app.js; uses its helpers (h, ic, N, api, crumb, titleRow, emptyBox, toast, copyBtn ...) when a page is opened. */
window.VTU = (() => {
  const SVC = [['data', 'Buy Data', 'phone', 1], ['tv', 'Cable TV', 'tv', 0], ['electricity', 'Electricity', 'bolt', 0], ['exam', 'Exam Pins', 'cap', 0]];
  const on = k => !(CF && CF.vtu) || CF.vtu[k] !== 0;
  const tiles = () => SVC.map(s => ({ id: s[0], t: s[1], i: s[2], hot: s[3], tab: 'Data & Bills' }));
  const navItems = () => SVC.map(s => [s[0], s[1], s[2]]);
  const head = (m, id, title, pill) => { const s = SVC.find(x => x[0] === id); m.append(crumb(['Dashboard'], ['Data & Bills', '#/dashboard'], [title]), titleRow(s[2], title, pill)); };
  const catalog = async (m, key) => { // loads prices and plans; shows a friendly message instead of a broken page
    const box = h('div'); m.append(box);
    const r = await api('vtu/catalog');
    if (!r.ok) { box.append(h('p', {}, r.msg || 'Could not load this page.')); return null; }
    if (r.bal != null) setBal(r.bal);
    if (!r.on[key]) { box.append(h('div', { class: 'cd pad', style: 'max-width:620px' }, emptyBox('clock', 'Service temporarily unavailable', 'Please check back later. You have not been charged.'))); return null; }
    if (key === 'data' && !r.data.length) { box.append(h('div', { class: 'cd pad', style: 'max-width:620px' }, emptyBox('clock', 'No data plans right now', 'Please check back later.'))); return null; }
    if (!r[key] || !r[key].length && Array.isArray(r[key])) { box.append(h('div', { class: 'cd pad', style: 'max-width:620px' }, emptyBox('clock', 'Not available right now', 'Prices are being updated. Please try again in a few minutes.'), r.diag ? h('p', { style: 'color:var(--y);padding:0 24px 20px;font-size:13px' }, 'Admin only: ' + r.diag) : null)); return null; }
    box.remove(); return r;
  };
  const put = (el, ...kids) => el.replaceChildren(...kids.flat(9).filter(x => x != null && x !== false)); // replaceChildren does not flatten arrays like h() does
  const chips = (items, cur, pick) => { const w = h('div', { class: 'tabs', style: 'margin:0 0 4px' }); items.forEach(([v, l]) => w.append(h('button', { type: 'button', class: 'tab' + (v === cur ? ' on' : ''), on: { click: () => pick(v) } }, l))); return w; };
  const field = (label, icon, input, hint) => [h('label', { class: 'lbl' }, label, ' ', h('i', {}, '*')), h('div', { class: 'ig' }, ic(icon, 17), input), hint ? h('div', { class: 'mut', style: 'font-size:12px;margin-top:6px' }, hint) : null];
  const feeRow = (feeV) => h('div', { class: 'fee' }, ic('tag', 18), h('span', { style: 'font-weight:600' }, ME.admin ? 'Provider price (no markup):' : ME.staff ? 'Staff price:' : ME.agent ? 'Agent price:' : 'You pay:'), feeV);
  const walletRow = () => h('div', { class: 'sub' }, h('span', {}, 'Prepaid wallet deduction'), h('span', {}, 'Wallet Balance: ', h('b', { class: 'balv' }, balTxt())));

  /* ---------- result card: token, pins and details ---------- */
  function card(d) {
    const dl = h('dl', { class: 'kv' }), extra = [];
    Object.entries(d).forEach(([k, v]) => {
      if (k === 'Token') { extra.push(h('div', { class: 'tokb' }, h('small', {}, 'ELECTRICITY TOKEN'), h('b', {}, v), copyBtn(String(v).replace(/\D/g, ''), 'Copy token'))); return; }
      if (k === 'Pins' && Array.isArray(v)) { extra.push(h('div', { class: 'tokb' }, h('small', {}, 'YOUR PINS (' + v.length + ')'), v.map(p => h('b', { class: 'pinl' }, p)), copyBtn(v.join('\n'), 'Copy all pins'), h('div', { class: 'mut', style: 'font-size:12px;margin-top:8px' }, 'The two parts of each line are separated by <=>. Keep these safe: they are also saved in My Results for 30 days.'))); return; }
      dl.append(h('dt', {}, k), h('dd', {}, String(v)));
    });
    return h('div', { class: 'cb' }, h('span', { class: 'badge' }, ic('check', 13), 'Successful'), h('div', { style: 'height:14px' }), extra, dl);
  }
  function show(box, x) {
    box.replaceChildren();
    if (x.submitted) return box.append(emptyBox('clock', 'Order received', x.msg), h('div', { style: 'text-align:center;padding-bottom:26px' }, h('a', { class: 'btn', href: '#/requests' }, 'Track order')));
    box.append(card(x.data), h('p', { class: 'mut', style: 'font-size:12.5px;margin:-6px 20px 18px' }, 'Saved in ', h('a', { href: '#/results', style: 'color:var(--y);font-weight:700' }, 'My Results'), ' for 30 days.'));
  }
  const resultBox = (title, hint) => { const body = h('div'), res = h('div', { class: 'cd' }, h('div', { class: 'ch r' }, ic('check', 18), title), body); body.append(emptyBox('file', 'Your receipt will appear here', hint)); return { res, body }; };
  const buy = async (btn, msg, body, rb) => { if (body.kind !== 'data' && !await askOK('Pay for this order from your wallet? Please check the number and amount first. Delivered orders cannot be reversed.')) return false; btn.disabled = true; msg.className = 'msg'; msg.textContent = ''; const pr = progressBox('Processing your order…', ['Confirming your payment…', 'Sending to the network…', 'Waiting for confirmation…', 'Preparing your receipt…']); const prev = [...rb.body.childNodes]; rb.body.replaceChildren(pr); const x = await api('vtu/buy', body); btn.disabled = false; if (x.bal != null) setBal(x.bal);
    if (!x.ok) { pr.stop(); rb.body.replaceChildren(...prev); msg.textContent = x.msg || 'Something went wrong.'; return false; } await pr.finish(); show(rb.body, x); if (x.submitted) CF.pending = (CF.pending || 0) + 1; return true; };
  const planGrid = (plans, cur, pick) => h('div', { class: 'pgrid' }, plans.map(p => h('button', { type: 'button', class: 'plan' + (cur && cur.id === p.id ? ' on' : ''), on: { click: () => pick(p) } }, h('b', {}, p.name), p.validity ? h('small', {}, p.validity) : null, h('span', {}, N(p.price)))));

  /* ---------- Buy Data ---------- */
  /* tapping a plan opens this box, so nobody has to scroll past the plan list to find where to pay */
  function dataPopup(net, plan, last) {
    const phone = h('input', { placeholder: '08012345678', inputmode: 'numeric', autocomplete: 'off', maxlength: 14, value: last.phone || '', 'aria-label': 'Phone number' });
    const msg = h('div', { class: 'msg' }), go = h('button', { class: 'btn w', type: 'button' }, 'Confirm and pay ' + N(plan.price)), no = h('button', { class: 'btn out w', type: 'button', style: 'margin-top:10px' }, 'Cancel');
    const form = h('div', {}, h('dl', { class: 'kv' }, [['Network', net.name], ['Plan', plan.name + (plan.validity ? ' · ' + plan.validity : '')], [ME.admin ? 'Provider price' : 'You pay', N(plan.price)]].map(([k, v]) => [h('dt', {}, k), h('dd', {}, v)])),
      field('Phone number to receive the data', 'phone', phone, 'Check the number well. Delivered data cannot be reversed.'), walletRow(), msg, go);
    const out = { body: h('div') };
    const box = h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Buy data' }, h('div', { class: 'cd pad mbox' }, h('h2', { style: 'margin-bottom:12px' }, 'Buy data'), form, out.body, no));
    let busy = false; const close = () => { if (busy) return; box.remove(); window.removeEventListener('hashchange', leave); }, leave = () => { busy = false; close(); };
    no.onclick = close; box.addEventListener('click', e => { if (e.target === box) close(); }); window.addEventListener('hashchange', leave);
    go.onclick = async () => { msg.className = 'msg'; msg.textContent = ''; if (!/^(\+?234|0)[789]\d{9}$/.test(phone.value.replace(/[\s-]/g, ''))) { phone.focus(); return msg.textContent = 'Enter a valid 11-digit phone number.'; }
      last.phone = phone.value.trim(); busy = true; no.disabled = true; form.style.display = 'none';
      const ok = await buy(go, msg, { kind: 'data', network: net.code, dataplan: plan.id, mobileno: last.phone }, out);
      busy = false; no.disabled = false; if (ok) no.textContent = 'Close'; else form.style.display = ''; };
    document.body.append(box); phone.focus();
  }
  async function data(m) {
    head(m, 'data', 'Buy Data', 'Instant delivery'); const r = await catalog(m, 'data'); if (!r) return;
    let net = r.data[0], typ = net.types[0]; const left = h('div', { class: 'cb' }), last = {};
    const draw = () => { put(left, h('p', { class: 'd' }, 'Pick a network, then tap a plan. A box will open for the phone number and payment.'),
      h('label', { class: 'lbl' }, 'Network'), chips(r.data.map(n => [n.code, n.name]), net.code, c => { net = r.data.find(n => n.code === c); typ = net.types[0]; draw(); }),
      net.types.length > 1 ? [h('label', { class: 'lbl' }, 'Plan type'), chips(net.types.map(t => [t.key, t.label]), typ.key, k => { typ = net.types.find(t => t.key === k); draw(); })] : null,
      h('label', { class: 'lbl' }, 'Tap a plan to buy it'), planGrid(typ.plans, null, p => dataPopup(net, p, last))); };
    draw(); m.append(h('div', { class: 'cd' }, h('div', { class: 'ch' }, ic('phone', 18), 'Buy Data', h('span', { class: 'pl2' }, 'Instant')), left));
  }

  /* ---------- the pay box (same idea as Buy Data): tap something on the page, a box opens for the details and payment ---------- */
  function sheet(title) {
    const holder = h('div'), body = h('div'), no = h('button', { class: 'btn out w', type: 'button', style: 'margin-top:10px' }, 'Cancel');
    const box = h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, h('div', { class: 'cd pad mbox' }, h('h2', { style: 'margin-bottom:12px' }, title), holder, body, no));
    let busy = false; const close = () => { if (busy) return; box.remove(); window.removeEventListener('hashchange', leave); }, leave = () => { busy = false; close(); };
    no.onclick = close; box.addEventListener('click', e => { if (e.target === box) close(); }); window.addEventListener('hashchange', leave);
    /* pay(): hides the form, shows progress and the receipt inside the box; on a failure the form comes back with the reason */
    const pay = async (go, msg, order) => { busy = true; no.disabled = true; holder.style.display = 'none'; const ok = await buy(go, msg, order, { body }); busy = false; no.disabled = false; if (ok) no.textContent = 'Close'; else holder.style.display = ''; return ok; };
    return { holder, no, pay, open: () => { document.body.append(box); const f = holder.querySelector('input,select'); if (f) f.focus(); } };
  }
  const info = (...rows) => h('dl', { class: 'kv' }, rows.map(([k, v]) => [h('dt', {}, k), h('dd', {}, v)]));
  const verifiedBox = (v, lines) => h('div', { class: 'vinfo' }, h('b', {}, v.name || 'Found'), h('div', { class: 'mut' }, lines.filter(Boolean).join(' · ')));
  const tiles_ = (items, pick) => h('div', { class: 'pgrid' }, items.map(([t, sub, price, key]) => h('button', { type: 'button', class: 'plan', on: { click: () => pick(key) } }, h('b', {}, t), sub ? h('small', {}, sub) : null, price ? h('span', {}, price) : null)));
  const shell = (m, icon, title, left) => m.append(h('div', { class: 'cd' }, h('div', { class: 'ch' }, ic(icon, 18), title, h('span', { class: 'pl2' }, 'Instant')), left));

  /* ---------- Cable TV ---------- */
  function tvPopup(co, plan, last) {
    const S = sheet('Pay for ' + co.name); let verified = null; const msg = h('div', { class: 'msg' }), vbox = h('div');
    const iuc = h('input', { placeholder: 'Smart card / IUC number', inputmode: 'numeric', autocomplete: 'off', maxlength: 20, value: last.iuc || '', 'aria-label': 'Smart card number' });
    const vb = h('button', { class: 'btn out w', type: 'button', style: 'margin-top:12px' }, ic('shieldck', 16), 'Verify smart card'), go = h('button', { class: 'btn w', type: 'button', disabled: true, style: 'margin-top:12px' }, 'Confirm and pay ' + N(plan.price));
    const paint = () => { vbox.replaceChildren(); if (verified) vbox.append(verifiedBox(verified, [verified.package ? 'Current package: ' + verified.package : null, verified.status ? 'Status: ' + verified.status : null, verified.due ? 'Due: ' + verified.due : null])); go.disabled = !verified; vb.style.display = verified ? 'none' : ''; };
    iuc.addEventListener('input', () => { if (verified) { verified = null; paint(); } });
    vb.onclick = async () => { msg.textContent = ''; if (!iuc.value.trim()) { iuc.focus(); return msg.textContent = 'Enter the smart card number.'; } vb.disabled = true; const x = await api('vtu/verify', { kind: 'tv', company: co.code, iucno: iuc.value }); vb.disabled = false; if (!x.ok) { msg.className = 'msg'; return msg.textContent = x.msg; } verified = x.info; last.iuc = iuc.value.trim(); paint(); };
    go.onclick = () => { msg.className = 'msg'; msg.textContent = ''; S.pay(go, msg, { kind: 'tv', company: co.code, package: plan.id, iucno: iuc.value }); };
    put(S.holder, info(['Provider', co.name], ['Package', plan.name], [ME.admin ? 'Provider price' : 'You pay', N(plan.price)]),
      field('Smart card / IUC number', 'tv', iuc, 'Check the number well, then verify it. We show the name on the card before you pay.'), vb, vbox, walletRow(), msg, go); paint(); S.open();
  }
  async function tv(m) {
    head(m, 'tv', 'Cable TV', 'DSTV · GOtv · Startimes'); const r = await catalog(m, 'tv'); if (!r) return;
    let co = r.tv[0]; const left = h('div', { class: 'cb' }), last = {};
    const draw = () => put(left, h('p', { class: 'd' }, 'Pick your TV provider, then tap a package. A box will open for the smart card number and payment.'), h('label', { class: 'lbl' }, 'TV provider'),
      chips(r.tv.map(c => [c.code, c.name]), co.code, c => { co = r.tv.find(x => x.code === c); draw(); }), h('label', { class: 'lbl' }, 'Tap a package to pay'), planGrid(co.plans, null, p => tvPopup(co, p, last)));
    draw(); shell(m, 'tv', 'Cable TV', left);
  }

  /* ---------- Electricity ---------- */
  function electricityPopup(E_, disco, last) {
    const S = sheet(disco[1]); let type = last.type || 1, verified = null, total = null; const msg = h('div', { class: 'msg' }), vbox = h('div'), feeV = h('b', {}, '—'), tbox = h('div', { class: 'tabs', style: 'margin:0 0 4px' });
    const meter = h('input', { placeholder: 'Meter number', inputmode: 'numeric', autocomplete: 'off', maxlength: 24, value: last.meter || '', 'aria-label': 'Meter number' }), amt = h('input', { placeholder: 'Amount (minimum ₦' + E_.min.toLocaleString() + ')', inputmode: 'numeric', autocomplete: 'off', maxlength: 7, 'aria-label': 'Amount' });
    const vb = h('button', { class: 'btn out w', type: 'button', style: 'margin-top:12px' }, ic('shieldck', 16), 'Verify meter'), go = h('button', { class: 'btn w', type: 'button', disabled: true }, 'Confirm and pay');
    const body = () => ({ company: +disco[0], metertype: type, meterno: meter.value, amount: +amt.value.replace(/\D/g, '') });
    const paint = () => { vbox.replaceChildren(); if (verified) vbox.append(verifiedBox(verified, [verified.address, verified.type, verified.arrears ? 'Arrears: ' + N(verified.arrears) : null]), h('div', { class: 'fee' }, ic('tag', 18), h('span', { style: 'font-weight:600' }, ME.admin ? 'Provider price (no markup):' : 'You pay:'), h('b', {}, N(total)))); go.disabled = !verified; go.textContent = verified ? 'Confirm and pay ' + N(total) : 'Confirm and pay'; vb.style.display = verified ? 'none' : ''; };
    const reset = () => { if (verified) { verified = null; total = null; paint(); } };
    const types = () => { tbox.replaceChildren(...[[1, 'Prepaid'], [2, 'Postpaid']].map(([v, l]) => h('button', { type: 'button', class: 'tab' + (v === type ? ' on' : ''), on: { click: () => { type = v; last.type = v; reset(); types(); } } }, l))); };
    [meter, amt].forEach(x => x.addEventListener('input', reset));
    const quick = h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin-top:8px' }, [1000, 2000, 3000, 5000].filter(a => a >= E_.min).map(a => h('button', { type: 'button', class: 'btn out sm', on: { click: () => { amt.value = a; reset(); } } }, N(a))));
    vb.onclick = async () => { msg.textContent = ''; vb.disabled = true; const x = await api('vtu/verify', { kind: 'electricity', ...body() }); vb.disabled = false; if (!x.ok) { msg.className = 'msg'; return msg.textContent = x.msg; } verified = x.info; total = x.price; last.meter = meter.value.trim(); paint(); };
    go.onclick = () => { msg.className = 'msg'; msg.textContent = ''; S.pay(go, msg, { kind: 'electricity', ...body() }); };
    types(); put(S.holder, h('label', { class: 'lbl' }, 'Meter type'), tbox, field('Meter number', 'file', meter), field('Amount (₦)', 'tag', amt), quick, vb, vbox, walletRow(), msg, go); paint(); S.open();
  }
  async function electricity(m) {
    head(m, 'electricity', 'Electricity', 'Prepaid & postpaid'); const r = await catalog(m, 'electricity'); if (!r) return; const E_ = r.electricity, last = {};
    const left = h('div', { class: 'cb' }, h('p', { class: 'd' }, 'Tap your electricity company. A box will open for the meter number, amount and payment. Your token is shown there and saved in My Results.'), h('label', { class: 'lbl' }, 'Tap your electricity company'),
      tiles_(E_.discos.map(d => [d[1], '', '', d[0]]), k => electricityPopup(E_, E_.discos.find(d => String(d[0]) === String(k)), last)));
    shell(m, 'bolt', 'Electricity', left);
  }

  /* ---------- Exam pins ---------- */
  function examPopup(b) {
    const S = sheet(b.name + ' pins'); const msg = h('div', { class: 'msg' }), tot = h('b', {}, N(b.unit));
    const qty = h('input', { type: 'number', min: 1, max: 50, value: 1, inputmode: 'numeric', 'aria-label': 'Number of pins' }), go = h('button', { class: 'btn w', type: 'button' });
    const n = () => Math.max(0, Math.min(50, Math.floor(+qty.value) || 0)), upd = () => { tot.textContent = n() ? N(b.unit * n()) : '—'; go.textContent = n() ? 'Confirm and pay ' + N(b.unit * n()) : 'Confirm and pay'; go.disabled = !n(); };
    qty.addEventListener('input', upd);
    go.onclick = () => { msg.className = 'msg'; msg.textContent = ''; if (!n()) return msg.textContent = 'Enter how many pins you need (1 to 50).'; S.pay(go, msg, { kind: 'exam', exam_board: b.code, no_of_pins: n() }); };
    put(S.holder, info(['Exam', b.name], ['Price per pin', N(b.unit)]), field('Number of pins (1 to 50)', 'badge', qty), h('div', { class: 'fee' }, ic('tag', 18), h('span', { style: 'font-weight:600' }, ME.admin ? 'Provider price (no markup):' : 'You pay:'), tot), walletRow(), msg, go); upd(); S.open();
  }
  async function exam(m) {
    head(m, 'exam', 'Exam Pins', 'WAEC · NECO · NABTEB · NBAIS'); const r = await catalog(m, 'exam'); if (!r) return;
    const left = h('div', { class: 'cb' }, h('p', { class: 'd' }, 'Tap the exam you need. A box will open for the number of pins and payment. Your pins are shown there and saved in My Results.'), h('label', { class: 'lbl' }, 'Tap an exam to buy pins'), tiles_(r.exam.map(e => [e.name, 'per pin', N(e.unit), e.code]), k => examPopup(r.exam.find(e => e.code === k))));
    shell(m, 'cap', 'Exam Pins', left);
  }

  /* ---------- admin: connection, prices, plans ---------- */
  async function admin(m) {
    m.append(crumb(['Dashboard'], ['Admin'], ['Data & Bills Pricing']), titleRow('tag', 'Data & Bills Pricing', 'Admin'));
    const r = await api('admin/vtu/get'); if (!r.ok) return m.append(h('p', {}, r.msg || 'Could not load.'));
    m.append(h('p', { class: 'mut', style: 'margin:-8px 0 18px;max-width:820px' }, 'The provider sets the cost of every plan; you add your profit on top. Profit = a percentage of the cost plus a fixed naira amount (per pin for exam pins). Your own admin account always pays the provider cost. Customers can never pay less than agents. Staff profit is optional: leave both staff boxes empty and staff pay the agent price; fill them in to give staff their own price (0 and 0 = the exact provider cost).'));
    const st = h('div', { class: 'cd pad', style: 'margin-bottom:20px' }), balOut = h('span', { class: 'mut' });
    const bb = h('button', { class: 'btn out sm' }, ic('wallet', 14), 'Check provider balance'), rf = h('button', { class: 'btn out sm' }, ic('swap', 14), 'Refresh plans now');
    bb.onclick = async () => { bb.disabled = true; const x = await api('admin/vtu/balance'); bb.disabled = false; balOut.replaceChildren(x.ok ? h('span', {}, 'Provider wallet: ', h('b', {}, N(x.balance)), x.accounts && x.accounts.length ? h('span', { class: 'mut' }, ' · Fund it by transfer to ' + x.accounts.map(a => a.bank + ' ' + a.number).join(' / ')) : null) : h('span', { style: 'color:var(--er)' }, x.msg)); };
    rf.onclick = async () => { rf.disabled = true; const x = await api('admin/vtu/refresh'); rf.disabled = false; toast(x.msg); if (x.ok) { m.replaceChildren(); admin(m); } };
    const hook = location.origin + '/api/easyaccess/webhook' + (r.webhookKey ? '?key=YOUR_EA_WEBHOOK_KEY' : '');
    st.append(h('div', {}, h('div', { style: 'display:flex;gap:10px;align-items:center;flex-wrap:wrap' }, h('span', { class: 'badge ' + (r.key ? '' : 'r') }, r.key ? 'API key connected' : 'EA_API_KEY missing'), h('span', { class: 'badge ' + (r.mode === 'live' ? '' : 'y') }, r.mode === 'live' ? 'LIVE orders' : 'TEST mode: no real orders'), h('span', { class: 'mut' }, r.plansAt ? 'Plans updated ' + fmt(new Date(r.plansAt).toISOString()) : 'Plans not loaded yet'), h('div', { class: 'sp', style: 'margin-left:auto;display:flex;gap:8px' }, bb, rf)),
      h('div', { style: 'margin-top:10px' }, balOut), r.diag ? h('p', { style: 'color:var(--er);margin-top:10px;font-size:13px;word-break:break-word' }, 'Last plan refresh problem: ' + r.diag) : null, r.key ? null : h('p', { style: 'color:var(--y);margin-top:10px' }, 'Add EA_API_KEY in your Vercel Environment Variables (never in the code), then redeploy. See the README.'),
      h('p', { class: 'mut', style: 'margin-top:12px;font-size:12.5px' }, 'Webhook URL to save in the provider dashboard: ', h('b', { style: 'word-break:break-all' }, hook), ' ', copyBtn(hook, 'Copy')),
      r.guard ? null : h('p', { class: 'mut', style: 'font-size:12.5px' }, 'Price guard is OFF (EA_PRICE_GUARD=0).')));
    m.append(st);
    const onv = { ...r.on }, sw = h('div', { style: 'display:flex;gap:22px;flex-wrap:wrap;margin-bottom:16px' });
    const flip = async () => { const x = await api('admin/vtu/switch', { on: onv }); toast(x.msg); if (x.cancelled) return render(); if (x.ok) { const me = await api('me'); if (me.ok) CF = me; } };
    const min = h('input', { type: 'number', min: 0, value: r.min || 0, 'aria-label': 'Pause when provider balance is below', style: 'max-width:160px' });
    m.append(h('div', { class: 'cd pad', style: 'margin-bottom:20px' }, h('b', {}, 'Automatic pause'), h('p', { class: 'mut', style: 'margin:4px 0 10px' }, 'Pause all four services when your provider wallet is below this amount (₦), and turn them back on after you top up. 0 means never.' + (r.low ? ' PAUSED NOW: the balance is low.' : '')), h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' }, min, h('button', { type: 'button', class: 'btn sm', on: { click: async () => { const x = await api('admin/vtu/switch', { min: min.value }); toast(x.msg); } } }, 'Save limit'))));
    [['data', 'Data'], ['tv', 'Cable TV'], ['electricity', 'Electricity'], ['exam', 'Exam pins']].forEach(([k, l]) => { const b = h('button', { class: 'sw' + (onv[k] ? ' on' : ''), 'aria-label': l + ' on or off', on: { click: () => { onv[k] = onv[k] ? 0 : 1; b.classList.toggle('on', !!onv[k]); flip(); } } }); sw.append(h('label', { style: 'display:flex;gap:8px;align-items:center;font-weight:600' }, b, l)); });
    const c = h('div', { class: 'cd pad ov' }), t = h('table', { class: 'tbl' }, h('tr', {}, ['Service', 'Provider cost', 'Staff profit %', 'Staff profit ₦', 'Agent profit %', 'Agent profit ₦', 'Customer profit %', 'Customer profit ₦'].map(x => h('th', {}, x)))), inp = {};
    r.groups.forEach(g => { const mk = v => h('input', { type: 'number', min: 0, step: 'any', value: v, 'aria-label': g.label }), mkS = (v, l) => h('input', { type: 'number', min: 0, step: 'any', value: v == null ? '' : v, placeholder: 'same as agent', 'aria-label': g.label + ' ' + l }); inp[g.key] = { sp: mkS(g.sp, 'staff profit percent'), sf: mkS(g.sf, 'staff profit naira'), ap: mk(g.ap), af: mk(g.af), ip: mk(g.ip), if: mk(g.if) };
      const cost = g.svc === 'exam' ? (r.counts[g.key] ? N(r.counts[g.key]) + ' / pin' : 'not loaded') : g.svc === 'electricity' ? 'the amount' : (r.counts[g.key] || 0) + ' plans';
      t.append(h('tr', {}, h('td', { style: 'font-weight:600' }, g.label), h('td', { class: 'mut' }, cost), h('td', {}, inp[g.key].sp), h('td', {}, inp[g.key].sf), h('td', {}, inp[g.key].ap), h('td', {}, inp[g.key].af), h('td', {}, inp[g.key].ip), h('td', {}, inp[g.key].if))); });
    const save = h('button', { class: 'btn', style: 'margin-top:16px' }, 'Save prices');
    save.onclick = async () => { const mm = {}; r.groups.forEach(g => { const x = inp[g.key]; mm[g.key] = { ap: x.ap.value, af: x.af.value, ip: x.ip.value, if: x.if.value, sp: x.sp.value, sf: x.sf.value }; }); save.disabled = true; const x = await api('admin/vtu/save', { on: onv, m: mm, off: [...off], px: Object.fromEntries(Object.entries(pin).map(([id, x]) => [id, { c: x.c.value, a: x.a.value }])) }); save.disabled = false; toast(x.msg); if (x.ok) { const me = await api('me'); if (me.ok) CF = me; } };
    const off = new Set(r.services.filter(s => !s.on).map(s => s.key));
    const chips_ = h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin-bottom:18px' }, r.services.map(s => {
      const b = h('button', { type: 'button' }), paint = () => { const on = !off.has(s.key); b.className = 'btn sm' + (on ? '' : ' out'); b.setAttribute('aria-pressed', on); b.textContent = s.net + ' ' + s.label + (on ? ': on' : ': off'); };
      b.onclick = () => { off.has(s.key) ? off.delete(s.key) : off.add(s.key); paint(); }; paint(); return b; }));
    const aw = h('table', { class: 'tbl' }, h('tr', {}, ['MTN Awoof plan', 'Provider cost', 'Customer price ₦', 'Agent price ₦'].map(x => h('th', {}, x)))), pin = {};
    r.awoof.forEach(p => { const mk = (v, l) => h('input', { type: 'number', min: p.cost, step: 1, value: v || '', placeholder: 'automatic', 'aria-label': p.name + ' ' + l }); pin[p.id] = { c: mk(p.c, 'customer price'), a: mk(p.a, 'agent price') };
      aw.append(h('tr', {}, h('td', { style: 'font-weight:600' }, p.name + (p.validity ? ' · ' + p.validity : '')), h('td', { class: 'mut' }, N(p.cost)), h('td', {}, pin[p.id].c), h('td', {}, pin[p.id].a))); });
    c.append(sw, h('h3', { style: 'margin:0 0 8px;font-size:15px' }, 'Data services on sale'), chips_, t,
      h('h3', { style: 'margin:22px 0 8px;font-size:15px' }, 'MTN Awoof prices'), r.awoof.length ? aw : h('p', { class: 'mut' }, 'No Awoof plans loaded yet. Press Refresh plans now.'), save); m.append(c); labelTables(c);
    const q = h('div', { class: 'cd pad', style: 'margin-top:20px' }), ref = h('input', { placeholder: 'Provider reference, for example DATAeb84c154007…' }), qb = h('button', { class: 'btn out' }, ic('search', 16), 'Check order'), qo = h('div', { style: 'margin-top:12px' });
    qb.onclick = async () => { qb.disabled = true; const x = await api('admin/vtu/query', { reference: ref.value }); qb.disabled = false; qo.replaceChildren(x.ok ? h('div', {}, h('span', { class: 'badge ' + (x.state === 'success' ? '' : x.state === 'failed' ? 'r' : 'y') }, x.found ? (x.status || x.state) : 'No record found'), x.amount != null ? ' ' + N(x.amount) : '', x.date ? h('span', { class: 'mut' }, ' · ' + x.date) : null, x.response ? h('p', { class: 'mut', style: 'margin-top:8px' }, x.response) : null) : h('span', { style: 'color:var(--er)' }, x.msg)); };
    q.append(h('h3', { style: 'margin:0 0 10px;font-size:15px' }, 'Look up an order with the provider'), h('div', { style: 'display:flex;gap:10px;flex-wrap:wrap' }, h('div', { class: 'ig', style: 'flex:1;min-width:240px' }, ic('search', 17), ref), qb), qo); m.append(q);
  }

  return { data, tv, electricity, exam, admin, card, tiles, navItems };
})();
