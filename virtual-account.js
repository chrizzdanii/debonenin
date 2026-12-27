// Each customer's own bank account number (Paystack Dedicated Virtual Accounts). A transfer to it credits the wallet by itself.
// Off until the admin switches it on. Money is only credited after Paystack itself confirms the payment, and only once.
module.exports = ({ app, E, q, run, tx, auth, adm, wrap, limit, audit, getSet, setSet, ps, refund, log, alertAdmin, N0 }) => {
  const find = async uid => { try { return (await q('SELECT * FROM virtual_accounts WHERE uid=?', uid)) || null; } catch { return false; } }; // false: table not created yet
  const state = async () => ({ on: (await getSet('dva_on')) === '1' && !!E.PAYSTACK_SECRET, fee: (await getSet('dva_fee')) === 'customer' ? 'customer' : 'business' });
  const view = a => a ? { bank: a.bank, number: a.account_number, name: a.account_name } : null;

  app.post('/api/va/get', auth, wrap(async (req, res) => {
    const s = await state(), a = await find(req.user.id);
    res.json({ ok: true, on: s.on && a !== false, fee: s.fee, account: view(a) });
  }));

  app.post('/api/va/create', auth, limit('va', 5, 60 * 60e3), wrap(async (req, res) => {
    const no = msg => res.json({ ok: false, msg });
    const s = await state(), have = await find(req.user.id);
    if (!s.on || have === false) return no('Personal account numbers are not available yet. Please fund your wallet another way.');
    if (have) return res.json({ ok: true, account: view(have), msg: 'This is your account number.' });
    if (req.body.consent !== true) return no('Please tick the box to agree first.');
    const u = await q('SELECT name,email,phone FROM users WHERE id=?', req.user.id), names = String(u.name || '').trim().split(/\s+/);
    if (names.length < 2) return no('Add your first name and surname under Profile first.');
    if (!u.phone) return no('Add your phone number under Profile first.');
    const person = { first_name: names[0], last_name: names[names.length - 1], phone: u.phone };
    const call = async (path, method, body) => { try { return await ps(path, { method, body: JSON.stringify(body) }); } catch { return { status: false, message: 'no reply' }; } };
    const failed = async r => { await audit('system', 'dva_failed', u.email + ': ' + String(r.message || 'unknown').slice(0, 200)); const why = String(r.message || 'unknown').slice(0, 200); await setSet('dva_error', why);
      return no('We could not create your account number right now. Please try again later or use another way to fund.' + (req.user.admin ? ' Paystack said: ' + why : '')); };
    const c = await call('/customer', 'POST', { email: u.email, ...person });
    if (!c.status || !c.data) return failed(c);
    const code = c.data.customer_code;
    await call('/customer/' + code, 'PUT', person); // an existing Paystack customer may have no name yet
    const test = String(E.PAYSTACK_SECRET).startsWith('sk_test');
    // try the first bank, then the other one Paystack offers
    const banks = test ? [E.PS_DVA_BANK || 'test-bank'] : [...new Set([E.PS_DVA_BANK || 'wema-bank', 'titan-paystack', 'wema-bank'])];
    let d;
    for (const preferred_bank of banks) {
      d = await call('/dedicated_account', 'POST', { customer: code, preferred_bank });
      if (d.status && d.data && d.data.account_number) break;
      if (d.message === 'no reply') break; // it may still have been created, so do not ask a second bank
    }
    if (!d.status || !d.data || !d.data.account_number) return failed(d);
    await setSet('dva_error', '');
    await run('INSERT INTO virtual_accounts(uid,customer_code,bank,account_number,account_name) VALUES(?,?,?,?,?) ON CONFLICT (uid) DO NOTHING RETURNING uid', req.user.id, code, d.data.bank.name, d.data.account_number, d.data.account_name);
    res.json({ ok: true, account: view(await find(req.user.id)), msg: 'Your account number is ready.' });
  }));

  // "I have sent money": asks Paystack to look again. Paystack allows this once in ten minutes.
  app.post('/api/va/check', auth, limit('vacheck', 1, 10 * 60e3), wrap(async (req, res) => {
    const a = await find(req.user.id);
    if (!a) return res.json({ ok: false, msg: 'You do not have an account number yet.' });
    const slug = String(E.PAYSTACK_SECRET).startsWith('sk_test') ? 'test-bank' : /titan/i.test(a.bank) ? 'titan-paystack' : 'wema-bank';
    try { await ps('/dedicated_account/requery?account_number=' + encodeURIComponent(a.account_number) + '&provider_slug=' + slug + '&date=' + new Date().toISOString().slice(0, 10)); } catch {}
    res.json({ ok: true, msg: 'We are checking with the bank. Your wallet updates by itself once the transfer is confirmed.' });
  }));

  app.post('/api/admin/va', adm, wrap(async (req, res) => {
    const b = req.body || {};
    if (b.on !== undefined) await setSet('dva_on', b.on ? '1' : '0');
    if (b.fee !== undefined) await setSet('dva_fee', b.fee === 'customer' ? 'customer' : 'business');
    if (b.on !== undefined || b.fee !== undefined) await audit(req.user.email, 'dva_settings', JSON.stringify({ on: b.on, fee: b.fee }));
    let ready = true; try { await q('SELECT 1 x FROM virtual_accounts LIMIT 1'); } catch { ready = false; }
    res.json({ ok: true, msg: 'Saved.', ready, lastError: (await getSet('dva_error')) || '', key: !!E.PAYSTACK_SECRET, ...(await state()), on: (await getSet('dva_on')) === '1' });
  }));

  // called by the Paystack webhook for a payment that did not start on our site. Throws when Paystack should send it again.
  return async function credit(ref) {
    const v = await ps('/transaction/verify/' + encodeURIComponent(ref));
    if (!v.status || !v.data) throw new Error('could not verify ' + ref);
    const d = v.data;
    if (d.status !== 'success' || d.channel !== 'dedicated_nuban' || d.currency !== 'NGN') return;
    const code = d.customer && d.customer.customer_code;
    const a = await q('SELECT v.uid,u.name,u.email FROM virtual_accounts v JOIN users u ON u.id=v.uid WHERE v.customer_code=?', code); // if the table is missing this throws and Paystack retries
    if (!a) { await audit('system', 'dva_unknown', ref + ': ' + code); return alertAdmin('pay', 'Bank transfer needs checking: ' + ref, { title: 'Transfer with no matching customer', intro: 'Money arrived in a personal account number that is not linked to a customer here. Check it on your Paystack dashboard.', lines: ['Reference: ' + ref] }); }
    const paid = Math.floor(d.amount / 100), fee = (await state()).fee === 'customer' ? Math.ceil((d.fees || 0) / 100) : 0, amt = paid - fee;
    if (amt <= 0) return;
    let fresh = false;
    await tx(async X => {
      if (!(await X.run("INSERT INTO pay(ref,uid,amt,charged,status,at) VALUES(?,?,?,?,'paid',now()) ON CONFLICT (ref) DO NOTHING RETURNING ref", ref, a.uid, amt, paid)).changes) return;
      await refund(a.uid, amt, X); await log(a.uid, 'Wallet funding (account transfer)', amt, 'credited', X); fresh = true;
    });
    if (fresh) await alertAdmin('pay', 'Payment received: ' + N0(amt) + ' from ' + (a.name || a.email), { title: 'Payment received', intro: (a.name || a.email) + ' sent money to their account number. The wallet has been credited.', lines: ['Customer: ' + a.email, 'Wallet credited: ' + N0(amt), 'Paid: ' + N0(paid)] });
  };
};
