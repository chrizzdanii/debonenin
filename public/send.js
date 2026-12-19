/* DEBONE Digital Hub - Send Money: send naira from your wallet to another user (found by email address or phone number),
   see your transfers and receipts, and the admin page for transfers and limits. Server side: wallet-transfer.js. */
const SEND = (() => {
  const newOp = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join(''); // one id per confirm screen: pressing twice or retrying can never send twice
  const initial = s => (String(s || '?').trim()[0] || '?').toUpperCase();
  const person = (name, hint, extra) => h('div', { class: 'rcp' }, h('div', { class: 'av2' }, initial(name)), h('div', { style: 'min-width:0' }, h('b', {}, name), h('span', {}, hint)), extra || null);

  /* ---------- a receipt, as text you can copy or share ---------- */
  const receiptLines = (t, who) => ['DEBONE Digital Hub · Transfer receipt', (t.dir === 'in' ? 'Received: ' : 'Sent: ') + N(t.amount), (t.dir === 'in' ? 'From: ' : 'To: ') + who, t.note ? 'Note: ' + t.note : null, 'Reference: ' + t.ref, 'Date: ' + fmt(t.at)].filter(Boolean);
  const rows = lines => h('div', {}, lines.map(([a, b]) => h('div', { class: 'rowk' }, h('span', { class: 'mut' }, a), h('b', { style: 'text-align:right;word-break:break-word;max-width:62%' }, b))));
  function receiptModal(t) {
    const who = t.party + (t.hint ? ' (' + t.hint + ')' : '');
    const cp = h('button', { class: 'btn out', type: 'button', on: { click: () => { const txt = receiptLines(t, who).join('\n'); if (navigator.share) navigator.share({ title: 'Transfer receipt ' + t.ref, text: txt }).catch(() => {}); else copyTxt(txt); } } }, ic('copy', 16), 'Share / copy');
    const md = h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Transfer receipt', on: { click: e => { if (e.target === md) md.remove(); } } },
      h('div', { class: 'cd pad mbox' }, h('h2', { style: 'margin-bottom:4px' }, t.dir === 'in' ? 'Money received' : 'Transfer sent'),
        h('div', { class: 'ramt ' + (t.dir === 'in' ? 'in' : 'out') }, (t.dir === 'in' ? '+' : '-') + N(t.amount)),
        rows([[t.dir === 'in' ? 'From' : 'To', who], ['Note', t.note || '—'], ['Reference', t.ref], ['Date', fmt(t.at)], ['Fee', 'None']].concat(t.reversed ? [['Status', 'Reversed by support']] : [])),
        h('div', { style: 'margin-top:18px;display:flex;gap:10px;flex-wrap:wrap' }, cp, h('button', { class: 'btn out', type: 'button', on: { click: () => window.print() } }, ic('receipt', 16), 'Print / save PDF'), t.dir === 'out' && !t.reversed ? h('button', { class: 'btn out', type: 'button', on: { click: () => { md.remove(); reportDialog(t, () => { const b = document.getElementById('p2p-reports'); if (b) reports(b); }); } } }, 'Report a problem') : null, h('button', { class: 'btn', type: 'button', on: { click: () => md.remove() } }, 'Close'))));
    document.body.append(md); return md;
  }

  /* ---------- reporting a transfer: the sender reports, the receiver answers, support decides ---------- */
  function askBox(title, intro, fields, okLabel, onOk) {
    const msg = h('div', { class: 'msg', role: 'alert' }), go = h('button', { class: 'btn', type: 'button' }, okLabel);
    const md = h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': title, on: { click: e => { if (e.target === md) md.remove(); } } },
      h('div', { class: 'cd pad mbox' }, h('h2', { style: 'margin-bottom:6px' }, title), h('p', { class: 'mut', style: 'margin:0 0 12px' }, intro), fields, msg,
        h('div', { style: 'margin-top:14px;display:flex;gap:10px;flex-wrap:wrap' }, go, h('button', { class: 'btn out', type: 'button', on: { click: () => md.remove() } }, 'Cancel'))));
    go.onclick = async () => { go.disabled = true; msg.className = 'msg'; const r = await onOk(); go.disabled = false; msg.textContent = r.msg || ''; if (r.ok) { msg.className = 'msg good'; toast(r.msg || 'Done'); setTimeout(() => md.remove(), 700); } };
    document.body.append(md); return md;
  }
  function reportDialog(t, done) {
    const why = h('textarea', { rows: 4, maxlength: 300, placeholder: 'What went wrong? For example: I sent it to the wrong person.', 'aria-label': 'What went wrong', style: 'width:100%' });
    askBox('Report this transfer', 'Tell us what happened with the ' + N(t.amount) + ' you sent to ' + t.party + '. We will ask the receiver for their side, and support decides. The money only moves back if support reverses it.', why, 'Send report', async () => { const r = await api('p2p/dispute/open', { ref: t.ref, reason: why.value }); if (r.ok && done) done(); return r; });
  }
  function replyDialog(d, done) {
    const why = h('textarea', { rows: 4, maxlength: 300, placeholder: 'Your side of the story', 'aria-label': 'Your answer', style: 'width:100%' }), agree = h('input', { type: 'checkbox' });
    askBox('Answer this report', d.party + ' reported the ' + N(d.amount) + ' transfer ' + d.ref + ' and said: “' + d.reason + '”.', h('div', {}, h('label', { style: 'display:flex;gap:8px;align-items:center;margin-bottom:10px;font-weight:600' }, agree, 'I agree the money should go back'), why), 'Send answer', async () => { const r = await api('p2p/dispute/reply', { id: d.id, agrees: agree.checked, reply: why.value }); if (r.ok && done) done(); return r; });
  }
  const STAT = { open: 'Waiting for support', closed: 'Closed' };
  async function reports(host) {
    const r = await api('p2p/disputes'); host.replaceChildren(); if (!r.ok || !r.rows || !r.rows.length) return;
    host.append(h('h3', { style: 'margin:0 0 10px' }, 'Reported transfers'));
    r.rows.forEach(d => {
      const act = d.needsReply ? h('button', { class: 'btn sm', type: 'button', on: { click: () => replyDialog(d, () => reports(host)) } }, 'Answer') : null;
      host.append(h('div', { class: 'rowk', style: 'align-items:flex-start;gap:12px;flex-wrap:wrap' },
        h('div', { style: 'min-width:0;flex:1' }, h('div', { style: 'font-weight:700' }, (d.role === 'sender' ? 'You reported ' : 'Reported by ') + d.party + ' · ' + N(d.amount)), h('div', { class: 'mut', style: 'font-size:12.5px;word-break:break-word' }, '“' + d.reason + '”'),
          d.reply ? h('div', { class: 'mut', style: 'font-size:12.5px;word-break:break-word' }, 'Answer: “' + d.reply + '”') : null,
          d.status === 'closed' ? h('div', { style: 'font-size:12.5px;margin-top:4px' }, d.decision === 'reversed' ? 'Decision: the money was moved back.' : 'Decision: the transfer was kept.' + (d.note ? ' ' + d.note : '')) : null),
        h('div', { style: 'display:flex;gap:8px;align-items:center' }, h('span', { class: 'badge' }, d.needsReply ? 'Needs your answer' : STAT[d.status] || d.status), act)));
    });
  }

  /* ---------- my transfers ---------- */
  async function history(host) {
    const r = await api('p2p/list'); host.replaceChildren();
    if (!r.ok || !r.rows || !r.rows.length) return;
    const rb = h('div', { id: 'p2p-reports', style: 'margin-bottom:18px' }); host.append(rb); reports(rb);
    host.append(h('h3', { style: 'margin:0 0 10px' }, 'Your transfers'));
    const t = h('table', { class: 'tbl' }, h('tr', {}, ['Date', 'Details', 'Amount', ''].map(x => h('th', {}, x))));
    r.rows.forEach(x => {
      const b = h('button', { class: 'btn out sm', type: 'button', 'aria-label': 'Open receipt' }, ic('receipt', 14), 'Receipt'); b.onclick = () => receiptModal(x);
      t.append(h('tr', {}, h('td', { class: 'mut' }, fmt(x.at)), h('td', {}, h('div', { style: 'font-weight:600' }, (x.dir === 'in' ? 'Received from ' : 'Sent to ') + x.party, x.reversed ? h('span', { class: 'badge', style: 'margin-left:8px' }, 'Reversed') : null), x.note ? h('div', { class: 'mut', style: 'font-size:12px' }, '“' + x.note + '”') : null),
        h('td', { style: 'font-weight:700;color:var(--' + (x.dir === 'in' ? 'ok' : 'er') + ')' }, (x.dir === 'in' ? '+' : '-') + N(x.amount)), h('td', {}, b)));
    });
    host.append(t); labelTables(host);
  }

  /* ---------- the send screen ---------- */
  async function page(m) {
    m.append(crumb(['Dashboard'], ['Wallet', '#/wallet'], ['Send Money']), titleRow('send', 'Send Money', 'Instant · Free'));
    const info = await api('p2p/info');
    if (!info.ok) return m.append(h('div', { class: 'cd pad' }, info.msg || 'Could not load this page. Please try again.'));
    if (!info.ready) return m.append(h('div', { class: 'cd pad' }, emptyBox('send', 'Send Money is being set up', ME.admin ? 'Admin: open Supabase, run the file supabase/5-wallet-transfers.sql once, then reload this page.' : 'Please check back soon. Your wallet is safe.')));
    if (info.on && info.blockedMsg) return m.append(h('div', { class: 'cd pad' }, emptyBox('lock', 'Sending is not available', info.blockedMsg)));
    if (!info.on) return m.append(h('div', { class: 'cd pad' }, emptyBox('lock', 'Transfers are switched off', 'Sending money to other users is switched off right now. Your wallet is safe.')));

    const left = h('div', { class: 'cd pad' }), histBox = h('div', { class: 'cd pad ov', style: 'margin-top:22px' });
    let leftDone = info.left;
    const side = h('div', {},
      h('div', { class: 'cd pad' }, h('div', { class: 'hl2' }, 'AVAILABLE BALANCE'), h('div', { class: 'bigb' }, h('span', { class: 'balv' }, balTxt())),
        [['Minimum', N(info.min)], ['Most per transfer', N(info.max)], ['Daily limit' + (info.newAccount ? ' (new account)' : ''), N(info.daily)], ['Left to send today', h('span', { class: 'leftv' }, N(leftDone))], ['Fee', 'None']].map(([a, b]) => h('div', { class: 'rowk' }, h('span', { class: 'mut' }, a), h('b', {}, b)))),
      h('div', { class: 'cd pad', style: 'margin-top:16px' }, h('h3', { style: 'margin-bottom:8px' }, 'How it works'), h('ol', { class: 'how' }, ['Type the email address (Gmail or any other) or the phone number of the person.', 'Check the name we show you.', 'Enter the amount and confirm with your transfer PIN (or your password).', 'The money arrives in their wallet at once. You both get a receipt.'].map(t => h('li', {}, t)))));
    m.append(h('div', { class: 'g21' }, left, side), histBox);

    /* step 1: who */
    const stepWho = (prefill, msgText) => {
      const to = h('input', { type: 'text', placeholder: 'Email address or phone number', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', maxlength: 120, value: prefill || '', 'aria-label': 'Recipient email or phone number' }), msg = h('div', { class: 'msg', role: 'alert' }, msgText || ''),
        go = h('button', { class: 'btn w' }, ic('arrow', 16), 'Continue');
      const next = async (val) => { const v = String(val == null ? to.value : val).trim(); if (!v) { msg.textContent = 'Enter the recipient’s email address or phone number.'; return; } go.disabled = true; msg.textContent = ''; const x = await api('p2p/lookup', { to: v }); go.disabled = false; if (!x.ok) { msg.textContent = x.msg || 'Could not find that person.'; return; } stepAmount(v, x.recipient); };
      go.onclick = () => next(); to.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); next(); } });
      left.replaceChildren(h('h3', { style: 'margin:0 0 4px' }, 'Who are you sending to?'), h('p', { class: 'mut', style: 'margin:0 0 6px' }, 'Use the email address or phone number they registered with.'),
        h('label', { class: 'lbl' }, 'Recipient'), h('div', { class: 'ig' }, ic('user', 17), to), msg, go,
        ...(info.recent.length ? [h('label', { class: 'lbl' }, 'Recent'), h('div', { class: 'rchips' }, info.recent.map(r => { const b = h('button', { class: 'rchip', type: 'button' }, h('i', {}, initial(r.name)), h('span', {}, r.name)); b.onclick = () => next(r.to); return b; }))] : []));
      setTimeout(() => to.focus(), 30);
    };

    /* step 2: how much */
    const stepAmount = (toVal, rcp) => {
      const amt = h('input', { type: 'number', min: info.min, max: info.max, step: 1, inputmode: 'numeric', placeholder: 'Amount in naira', 'aria-label': 'Amount in naira' }), note = h('input', { type: 'text', maxlength: 60, placeholder: 'What is it for? (optional)', 'aria-label': 'Note' }), msg = h('div', { class: 'msg', role: 'alert' }),
        go = h('button', { class: 'btn w' }, ic('arrow', 16), 'Review transfer');
      const after = h('div', { class: 'mut', style: 'font-size:13px;margin-top:8px' }); const upd = () => { const v = Number(amt.value); after.textContent = v > 0 ? 'Balance after sending: ' + N(Math.max(0, ME.bal - v)) + (v > ME.bal ? ' (not enough balance)' : '') : 'Your balance: ' + N(ME.bal); }; amt.addEventListener('input', upd); upd();
      const maxAmt = Math.max(0, Math.min(info.max, ME.bal, leftDone));
      const quick = h('div', { class: 'rchips' }, [500, 1000, 2000, 5000].filter(v => v <= info.max).map(v => { const b = h('button', { class: 'rchip', type: 'button' }, N(v)); b.onclick = () => { amt.value = v; upd(); amt.focus(); }; return b; }).concat(maxAmt >= info.min ? [(() => { const b = h('button', { class: 'rchip', type: 'button' }, 'Most I can send'); b.onclick = () => { amt.value = maxAmt; upd(); amt.focus(); }; return b; })()] : []));
      const review = () => {
        const v = Number(amt.value);
        if (!Number.isInteger(v) || v < info.min || v > info.max) { msg.textContent = 'Enter a whole amount from ' + N(info.min) + ' to ' + N(info.max) + '.'; return; }
        if (v > ME.bal) { msg.textContent = 'Not enough balance. Your wallet has ' + N(ME.bal) + '.'; return; }
        if (v > leftDone) { msg.textContent = 'This is more than you can still send today (' + N(leftDone) + ').'; return; }
        msg.textContent = ''; confirmDialog(toVal, rcp, v, note.value.trim(), done => { leftDone = Math.max(0, leftDone - done.transfer.amount); const l = document.querySelector('.leftv'); if (l) l.textContent = N(leftDone); stepDone(done, rcp); history(histBox); });
      };
      go.onclick = review; [amt, note].forEach(i => i.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); review(); } }));
      const back = h('button', { class: 'btn out sm', type: 'button' }, 'Change'); back.onclick = () => stepWho(toVal);
      left.replaceChildren(h('h3', { style: 'margin:0 0 10px' }, 'Sending to'), person(rcp.name, rcp.hint, back),
        h('label', { class: 'lbl' }, 'Amount (₦)'), h('div', { class: 'ig' }, ic('wallet', 17), amt), after, quick, h('label', { class: 'lbl' }, 'Note'), h('div', { class: 'ig' }, ic('file', 17), note), msg, go);
      setTimeout(() => amt.focus(), 30);
    };

    /* set or change the 4-digit transfer PIN (needs the password, and the authenticator code when two-step login is on) */
    const pinDialog = (after) => {
      const pin = h('input', { type: 'password', inputmode: 'numeric', maxlength: 4, placeholder: '4 digits', autocomplete: 'off', 'aria-label': 'New 4-digit PIN' }), pin2 = h('input', { type: 'password', inputmode: 'numeric', maxlength: 4, placeholder: 'Type it again', autocomplete: 'off', 'aria-label': 'Repeat the PIN' }),
        pass = h('input', { type: 'password', placeholder: 'Your password', autocomplete: 'current-password', 'aria-label': 'Your password' }),
        code = info.twofa ? h('input', { type: 'text', inputmode: 'numeric', maxlength: 7, placeholder: '6-digit code', autocomplete: 'one-time-code', 'aria-label': 'Authenticator code' }) : null,
        err = h('div', { class: 'msg', role: 'alert' }), go = h('button', { class: 'btn w' }, ic('lock', 17), info.pin ? 'Change PIN' : 'Set PIN'), no = h('button', { class: 'btn out w', type: 'button', style: 'margin-top:10px' }, 'Cancel');
      let md, busy = false;
      const submit = async () => {
        if (busy) return;
        if (!/^\d{4}$/.test(pin.value)) { err.textContent = 'The PIN must be exactly 4 digits.'; return; }
        if (pin.value !== pin2.value) { err.textContent = 'The two PINs are not the same.'; return; }
        if (!pass.value) { err.textContent = 'Enter your password.'; return; }
        busy = true; go.disabled = true; err.textContent = '';
        const x = await api('p2p/pin/set', { pin: pin.value, pass: pass.value, code: code ? code.value : '' }); busy = false; go.disabled = false;
        if (x.ok) { info.pin = true; md.remove(); toast(x.msg); if (after) after(); return; }
        err.textContent = x.msg || 'Could not save the PIN.'; if (x.needCode && code) { code.value = ''; code.focus(); }
      };
      go.onclick = submit; no.onclick = () => md.remove(); [pin, pin2, pass, code].forEach(i => i && i.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); submit(); } }));
      md = h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Transfer PIN', style: 'z-index:1200' },
        h('div', { class: 'cd pad mbox' }, h('h2', { style: 'margin-bottom:4px' }, info.pin ? 'Change transfer PIN' : 'Set a transfer PIN'),
          h('p', { class: 'mut', style: 'margin:0 0 6px' }, 'A 4-digit PIN confirms every transfer, so nobody can send your money from a phone you left unlocked. Do not use your birth year or 1234.'),
          h('label', { class: 'lbl' }, 'New PIN'), h('div', { class: 'ig' }, ic('lock', 17), pin), h('label', { class: 'lbl' }, 'Repeat the PIN'), h('div', { class: 'ig' }, ic('lock', 17), pin2),
          h('label', { class: 'lbl' }, 'Your password'), h('div', { class: 'ig' }, ic('lock', 17), pass),
          code ? [h('label', { class: 'lbl' }, 'Authenticator code'), h('div', { class: 'ig' }, ic('shield', 17), code)] : null, err, go, no));
      document.body.append(md); setTimeout(() => pin.focus(), 30);
    };
    const pinBar = h('div', { style: 'margin-top:16px' });
    const drawPin = () => { const b = h('button', { class: 'btn ' + (info.pin ? 'out' : '') + ' w', type: 'button' }, ic('lock', 16), info.pin ? 'Change transfer PIN' : 'Set a transfer PIN'); b.onclick = () => pinDialog(drawPin);
      pinBar.replaceChildren(info.pin ? b : h('div', { class: 'cd pad', style: 'border-color:var(--wa,#e0a000)' }, h('b', {}, 'Protect your money'), h('p', { class: 'mut', style: 'margin:6px 0 12px' }, 'Set a 4-digit transfer PIN. Until you do, transfers are confirmed with your password.'), b)); };
    drawPin(); side.append(pinBar);

    /* step 3: confirm with the PIN (or the password until a PIN is set), and the authenticator code when two-step login is on */
    const confirmDialog = (toVal, rcp, amount, noteText, onDone) => {
      const op = newOp(), pass = info.pin ? h('input', { type: 'password', inputmode: 'numeric', maxlength: 4, placeholder: '4-digit PIN', autocomplete: 'off', 'aria-label': 'Your 4-digit transfer PIN' }) : h('input', { type: 'password', placeholder: 'Your password', autocomplete: 'current-password', 'aria-label': 'Your password' }),
        code = info.twofa ? h('input', { type: 'text', inputmode: 'numeric', maxlength: 7, placeholder: '6-digit code', autocomplete: 'one-time-code', 'aria-label': 'Authenticator code' }) : null,
        err = h('div', { class: 'msg', role: 'alert' }), go = h('button', { class: 'btn w' }, ic('send', 17), 'Send ' + N(amount)), no = h('button', { class: 'btn out w', type: 'button', style: 'margin-top:10px' }, 'Cancel');
      let busy = false, md;
      const submit = async () => {
        if (busy) return; if (!pass.value) { err.textContent = info.pin ? 'Enter your 4-digit PIN to confirm.' : 'Enter your password to confirm.'; return; }
        busy = true; go.disabled = true; err.textContent = '';
        const x = await api('p2p/send', { to: toVal, amount, note: noteText, [info.pin ? 'pin' : 'pass']: pass.value, code: code ? code.value : '', opId: op });
        busy = false; go.disabled = false;
        if (x.ok) { md.remove(); if (x.bal != null) setBal(x.bal); toast(x.msg); onDone(x); return; }
        if (x.bal != null) setBal(x.bal);
        err.textContent = x.msg || 'The transfer did not go through. You were not charged.';
        if (x.wrongPass || x.wrongPin) { pass.value = ''; pass.focus(); } if (x.needCode && code) { code.value = ''; code.focus(); }
      };
      go.onclick = submit; no.onclick = () => md.remove(); [pass, code].forEach(i => i && i.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); submit(); } }));
      md = h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Confirm transfer', style: 'z-index:1200' },
        h('div', { class: 'cd pad mbox' }, h('h2', { style: 'margin-bottom:4px' }, 'Confirm transfer'), h('div', { class: 'ramt out' }, N(amount)),
          h('div', { class: 'rightp' }, h('span', {}, 'Is this the right person?'), h('b', {}, rcp.name), h('small', {}, rcp.hint)),
          rows([['To', rcp.name + ' (' + rcp.hint + ')'], ['Note', noteText || '—'], ['Fee', 'None'], ['Balance after', N(ME.bal - amount)]]),
          h('label', { class: 'lbl' }, info.pin ? 'Confirm with your transfer PIN' : 'Confirm with your password'), h('div', { class: 'ig' }, ic('lock', 17), pass),
          code ? [h('label', { class: 'lbl' }, 'Authenticator code'), h('div', { class: 'ig' }, ic('shield', 17), code)] : null, err, go, no,
          h('p', { class: 'mut', style: 'font-size:12px;margin-top:12px' }, 'Transfers are final. Only send to people you know and trust.')));
      document.body.append(md); setTimeout(() => pass.focus(), 30);
    };

    /* done */
    const stepDone = (x, rcp) => {
      const t = { dir: 'out', amount: x.transfer.amount, note: x.transfer.note, ref: x.transfer.ref, at: x.transfer.at, party: rcp.name, hint: rcp.hint };
      const again = h('button', { class: 'btn', type: 'button' }, ic('send', 16), 'Send again'), rc = h('button', { class: 'btn out', type: 'button' }, ic('receipt', 16), 'View receipt');
      again.onclick = () => stepWho(''); rc.onclick = () => receiptModal(t);
      left.replaceChildren(h('div', { class: 'okc' }, h('div', { class: 'tick' }, ic('check', 34)), h('h2', {}, x.repeat ? 'Already sent' : 'Transfer successful'), h('div', { class: 'ramt out' }, N(t.amount)), h('p', { class: 'mut' }, 'sent to ' + rcp.name + ' (' + rcp.hint + ')'),
        rows([['Reference', t.ref], ['Date', fmt(t.at)], ['Note', t.note || '—']]), h('div', { style: 'display:flex;gap:10px;flex-wrap:wrap;justify-content:center;margin-top:18px' }, again, rc)));
    };

    stepWho(''); history(histBox);
  }

  /* ---------- admin: every transfer, limits, on/off switch ---------- */
  async function admin(m) {
    m.append(crumb(['Dashboard'], ['Admin'], ['User Transfers']), titleRow('send', 'User Transfers', 'Admin'));
    const r = await api('admin/p2p', { q: '' }); if (!r.ok) return m.append(h('p', {}, r.msg || 'Could not load.'));
    if (!r.ready) return m.append(h('div', { class: 'cd pad' }, emptyBox('send', 'One database update is needed', 'In Supabase open the SQL editor, run the file supabase/5-wallet-transfers.sql once, then reload this page.')));
    let on = !!r.on, staffOk = r.staff !== false;
    const sw2 = h('button', { class: 'sw' + (staffOk ? ' on' : ''), 'aria-label': 'Staff can send money', on: { click: () => { staffOk = !staffOk; sw2.classList.toggle('on', staffOk); } } }),
      newd = h('input', { type: 'number', min: r.min, max: r.dailyCap, step: 1, value: r.newDaily, 'aria-label': 'Daily limit for new accounts' });
    const sw = h('button', { class: 'sw' + (on ? ' on' : ''), 'aria-label': 'Transfers between users on or off', on: { click: () => { on = !on; sw.classList.toggle('on', on); } } }),
      max = h('input', { type: 'number', min: r.min, max: r.maxCap, step: 1, value: r.max, 'aria-label': 'Most one transfer can be' }), daily = h('input', { type: 'number', min: r.min, max: r.dailyCap, step: 1, value: r.daily, 'aria-label': 'Most one person can send in 24 hours' }),
      msg = h('div', { class: 'msg', role: 'alert' }), save = h('button', { class: 'btn' }, 'Save');
    save.onclick = async () => { save.disabled = true; const x = await api('admin/p2p/save', { on, max: max.value, daily: daily.value, staff: staffOk, newDaily: newd.value }); save.disabled = false; msg.className = 'msg' + (x.ok ? ' good' : ''); msg.textContent = x.msg || ''; };
    m.append(h('div', { class: 'cd pad', style: 'margin-bottom:20px' }, h('div', { style: 'display:flex;gap:14px;align-items:center;flex-wrap:wrap' }, h('label', { style: 'display:flex;gap:10px;align-items:center;font-weight:700' }, sw, 'Users can send money to each other'),
        h('span', { class: 'badge' }, r.today.count + ' transfers · ' + N(r.today.sum) + ' in the last 24 hours')),
      h('div', { style: 'display:flex;gap:18px;flex-wrap:wrap;margin-top:14px' }, h('label', { class: 'mut' }, 'Most per transfer (₦) ', max), h('label', { class: 'mut' }, 'Most per person per 24 hours (₦) ', daily), h('label', { class: 'mut' }, 'New accounts (first ' + r.newDays + ' days), per 24 hours (₦) ', newd)),
      h('label', { style: 'display:flex;gap:10px;align-items:center;font-weight:600;margin-top:14px' }, sw2, 'Staff accounts can send money'),
      h('p', { class: 'mut', style: 'font-size:12.5px;margin:10px 0 0' }, 'Transfers are free and instant. Every transfer is recorded below with who sent it and who received it. A wrong transfer can be reversed with the Reverse button (the money must still be in the receiver’s wallet). To stop one person from sending, use Block sending on the Users page.'), msg, save));
    const c = h('div', { class: 'cd pad ov' }), q = h('input', { placeholder: 'Search a reference, email or phone…', 'aria-label': 'Search transfers' }), body = h('div', {});
    const rv = x => { if (x.reversed_at) return h('span', { class: 'badge', title: x.reverse_reason || '' }, 'Reversed'); const b = h('button', { class: 'btn out sm', type: 'button' }, 'Reverse');
      b.onclick = async () => { const why = await askText('Why are you reversing ' + x.ref + ' (' + N(x.amt) + ')? This moves the money back from ' + x.remail + ' to ' + x.femail + '.'); if (why == null) return;
        b.disabled = true; const y = await api('admin/p2p/reverse', { ref: x.ref, reason: why }); toast(y.msg || 'Done'); if (y.ok) { const z = await api('admin/p2p', { q: q.value }); if (z.ok && z.ready) draw(z.rows); } else b.disabled = false; };
      return b; };
    const draw = list => { body.replaceChildren(); if (!list.length) return body.append(h('p', { class: 'mut' }, 'No transfers found.'));
      const t = h('table', { class: 'tbl' }, h('tr', {}, ['Date', 'From', 'To', 'Amount', 'Reference', 'Note', ''].map(x => h('th', {}, x))));
      list.forEach(x => t.append(h('tr', {}, h('td', { class: 'mut' }, fmt(x.at)), h('td', {}, h('div', {}, x.fname || '—'), h('div', { class: 'mut', style: 'font-size:12px' }, x.femail)), h('td', {}, h('div', {}, x.rname || '—'), h('div', { class: 'mut', style: 'font-size:12px' }, x.remail)), h('td', { style: 'font-weight:700' }, N(x.amt)), h('td', { class: 'mono' }, x.ref), h('td', { class: 'mut' }, x.note || '—'), h('td', {}, rv(x)))));
      body.append(t); labelTables(body); };
    let timer = 0; q.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(async () => { const y = await api('admin/p2p', { q: q.value }); if (y.ok && y.ready) draw(y.rows); }, 300); });
    c.append(h('div', { class: 'ig', style: 'max-width:420px;margin-bottom:14px' }, ic('search', 17), q), body); m.append(c); draw(r.rows);
  }
  return { page, admin };
})();
