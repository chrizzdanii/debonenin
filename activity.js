/* "Recent activity" popup. It shows ONLY things that really happened on this site, and never who did them:
   no name, email, phone, ID number or location leaves the server. If nothing has happened, nothing is shown. */
const KINDS = [ // the stored service name can contain private details, so only these fixed phrases are ever sent
  [/\bipe\b/i, 'got an IPE clearance'], [/modification|attestation|date of birth|delink/i, 'had a NIN request completed'], [/\bslip\b/i, 'got a NIN slip'], [/validation/i, 'completed a NIN validation'], [/personali[sz]ation/i, 'completed a NIN personalisation'],
  [/\bnin\b/i, 'completed a NIN verification'], [/\bbvn\b/i, 'completed a BVN verification'], [/\bcac\b/i, 'completed a CAC verification'],
  [/\btin\b/i, 'completed a TIN verification'], [/\b(data|airtime)\b/i, 'bought data or airtime'], [/electric|\btv\b|dstv|gotv|startimes/i, 'paid a bill']];
/* Office records: things that really happened at the office, typed in by the admin. Each needs its real date and receipt number,
   only these fixed wordings are shown, and it drops off by itself after DAYS days. */
const DAYS = 14, OFFICE = { 'nin enrolment': 'completed a NIN enrolment', 'nin verification': 'completed a NIN verification', 'nin modification': 'submitted a NIN modification', 'bvn': 'completed a BVN check', 'cac': 'completed a CAC service', 'photo': 'paid for a photo service', 'video': 'paid for a video editing service', 'training': 'paid for training', 'payment': 'made a payment' };
const day = s => { if (/^\d{5}(\.\d+)?$/.test(s)) s = new Date(Math.floor(s - 25569) * 864e5).toISOString().slice(0, 10); // Excel stores a date as a day number
  let m = /^(\d{4})-(\d\d?)-(\d\d?)$/.exec(s), y, mo, d; if (m) [, y, mo, d] = m.map(Number); else if ((m = /^(\d\d?)\/(\d\d?)\/(\d{4})$/.exec(s))) [, d, mo, y] = m.map(Number); else return null; const t = new Date(Date.UTC(y, mo - 1, d)); return t.getUTCDate() === d && t.getUTCMonth() === mo - 1 ? t.toISOString().slice(0, 10) : null; };
const fresh = d => { const age = (Date.parse(new Date(Date.now() + 36e5).toISOString().slice(0, 10)) - Date.parse(d)) / 864e5; return age >= 0 && age <= DAYS; }; // Nigeria date (UTC+1)
const express = require('express'), { readFile } = require('./bulk-invites.js').parse;
module.exports = (app, { all, wrap, getSet, setSet, adm, audit, ADMIN }) => {
  let cache = null, at = 0;
  const office = async () => { try { return JSON.parse((await getSet('activity_office')) || '[]').filter(r => fresh(r.day)); } catch { return []; } };
  const officeText = r => ({ text: 'Someone ' + OFFICE[r.what] + (r.amt ? ' (\u20a6' + r.amt.toLocaleString('en-NG') + ')' : ''), day: r.day, at: r.day + 'T12:00:00Z', id: r.ref });
  const messages = async () => { try { return JSON.parse((await getSet('activity_msgs')) || '[]'); } catch { return []; } };
  const load = async () => {
    if ((await getSet('activity_off')) === '1') return [];
    const who = "JOIN users u ON u.id=x.uid WHERE lower(u.email)<>? AND COALESCE(u.agent_status,'')<>'staff'"; // the owner's and workers' own tests are not customer activity
    const when = col => ` AND ${col} > now() - interval '3 days' AND ${col} < now() - interval '30 seconds' ORDER BY ${col} DESC LIMIT 40`; // the delay stops anyone matching a popup to a person they just watched
    const jobs = (sql) => all(sql, ADMIN).catch(() => []); // a table that has not been set up yet is simply skipped
    const [paid, bank, used, ready, byHand] = await Promise.all([
      all("SELECT x.amt, x.at FROM pay x " + who + " AND x.status='paid'" + when('x.at'), ADMIN),
      all("SELECT COALESCE(NULLIF(x.credited,0),x.amt) amt, x.upd AS at FROM transfers x " + who + " AND x.status='approved'" + when('x.upd'), ADMIN),
      all("SELECT x.svc, x.at FROM tx x " + who + " AND x.status='success'" + when('x.at'), ADMIN),
      jobs("SELECT x.label AS svc, x.checked AS at FROM reqs x " + who + " AND x.status='completed'" + when('x.checked')), // requests that finished later: slips, validation, IPE
      jobs("SELECT x.label AS svc, x.done_at AS at FROM manual_jobs x " + who + " AND x.status='done'" + when('x.done_at'))]);
    const money = r => ({ text: 'Someone added \u20a6' + Number(r.amt).toLocaleString('en-NG') + ' to their wallet', at: r.at });
    const done = [...used, ...ready, ...byHand].map(r => { const k = KINDS.find(([re]) => re.test(r.svc || '')); return k && { text: 'Someone ' + k[1], at: r.at }; }).filter(Boolean);
    return [...[...paid.map(money), ...bank.map(money), ...done].sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, 40), ...(await office()).map(officeText).map(({ id, ...r }) => r), ...(await messages()).map(text => ({ text, msg: true, at: '' }))];
  };
  app.post('/api/activity', wrap(async (req, res) => {
    if (!cache || Date.now() - at > 15e3) { cache = await load(); at = Date.now(); }
    res.json({ ok: true, rows: cache });
  }));
  app.post('/api/admin/activity/office', adm, express.json({ limit: '4mb' }), wrap(async (req, res) => {
    let sheet = String(req.body.lines || '').split('\n').map(l => l.trim() ? l.split(',') : []);
    if (req.body.file) { // .xlsx or .csv: columns are date, service, amount, receipt number
      try { sheet = readFile(Buffer.from(String(req.body.file).split(',').pop(), 'base64')); } catch (e) { return res.json({ ok: false, msg: e.user || 'We could not read that file. Please upload an .xlsx or .csv file.' }); }
      if (sheet.length > 1001) return res.json({ ok: false, msg: 'Too many rows. Upload at most 1000 at a time.' });
    }
    let rows = await office(); const bad = []; let added = 0;
    if (req.body.remove) rows = rows.filter(r => r.ref !== String(req.body.remove));
    for (const [i, cells] of sheet.entries()) {
      const c = Array.from(cells || [], x => String(x == null ? '' : x).trim());
      if (!c.some(Boolean) || (i === 0 && /^date$/i.test(c[0]))) continue; // empty row, or the heading row
      const [d, w, a, ref] = c, more = c.slice(4).filter(Boolean), date = day(d || ''), what = String(w || '').toLowerCase(), amt = a ? Number(a.replace(/[\u20a6\s,]/g, '')) : 0;
      const why = more.length ? 'too many commas (write 20000, not 20,000)' : !date || !fresh(date) ? 'date must be within the last ' + DAYS + ' days' : !Object.prototype.hasOwnProperty.call(OFFICE, what) ? 'unknown service' : !Number.isInteger(amt) || amt < 0 || amt > 5e6 ? 'bad amount' : !ref || ref.length > 30 ? 'receipt number is missing' : rows.some(r => r.ref.toLowerCase() === ref.toLowerCase()) ? 'receipt number already added' : rows.length >= 500 ? 'list is full' : '';
      if (why) bad.push((req.body.file ? 'Row ' : 'Line ') + (i + 1) + ': ' + why); else { rows.push({ day: date, what, amt, ref }); added++; }
    }
    if (added || req.body.remove) { await setSet('activity_office', JSON.stringify(rows)); cache = null; await audit(req.user.email, 'activity_office', req.body.remove ? 'removed ' + req.body.remove : 'added ' + added); }
    res.json({ ok: true, added, bad: bad.length > 20 ? [...bad.slice(0, 20), 'and ' + (bad.length - 20) + ' more.'] : bad, rows, kinds: Object.keys(OFFICE) });
  }));
  // The owner's own announcements. They show as "From DEBONE", so wording that reads like a customer's activity is refused.
  app.post('/api/admin/activity/messages', adm, wrap(async (req, res) => {
    let list = await messages(); const bad = [];
    if (typeof req.body.lines === 'string') {
      list = [];
      for (const line of req.body.lines.split('\n').map(x => x.trim()).filter(Boolean)) {
        if (/some ?one|some ?body|\bjust (now )?(paid|funded|added|bought|got|received|completed|verified)/i.test(line)) bad.push('Not saved (reads like a customer activity): ' + line);
        else if (line.length > 90) bad.push('Not saved (over 90 letters): ' + line);
        else if (list.length < 40) list.push(line);
      }
      await setSet('activity_msgs', JSON.stringify(list)); cache = null; await audit(req.user.email, 'activity_messages', String(list.length));
    }
    res.json({ ok: true, list, bad });
  }));
  app.post('/api/admin/activity', adm, wrap(async (req, res) => {
    if (typeof req.body.on === 'boolean') { await setSet('activity_off', req.body.on ? '0' : '1'); cache = null; await audit(req.user.email, 'activity_popup', req.body.on ? 'on' : 'off'); }
    res.json({ ok: true, on: (await getSet('activity_off')) !== '1' });
  }));
};
