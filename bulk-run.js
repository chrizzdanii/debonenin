/* DEBONE Digital Hub - bulk upload for customers and agents.
   A customer downloads a simple Excel template for a service, fills one row per person, uploads it, sees a check of every row
   (nothing is charged yet) and then submits. Every row goes through the SAME code as the normal form (runService in server.js):
   same price, same safety checks, same locks, same automatic refund if the provider fails. So a bulk row can never behave
   differently from a single request.
   Which services: the ones that give a slip or a request to track (NIN, BVN, IPE, validation, personalisation). */
'use strict';
const docs = require('./docs.js');
const { readFile } = require('./bulk-invites.js').parse;

const crypto = require('crypto');
// One provider call may take 45 s and Vercel stops a request at 60 s, so a new row is only started in the first 10 s.
const MAX_ROWS = 100, MAX_FILE = 1024 * 1024, START_MS = 10000, STUCK_MS = 90000;
const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

module.exports = function mountBulkRun({ app, auth, wrap, limit, S, clean, choicesFor, runService, priceFor, bal, proGate, express, audit, q, all, run, lockKey }) {
  const eligible = sv => sv && (sv.kind === 'async' || sv.kind === 'slip');
  const list = () => Object.values(S).filter(eligible);
  const fieldsOf = sv => Object.entries(sv.fields).map(([key, label]) => {
    const raw = (choicesFor(sv) || {})[key], opts = raw ? raw.map(c => Array.isArray(c) ? { code: String(c[0]), label: String(c[1]) } : { code: String(c), label: String(c) }) : null;
    return { key, label, optional: (sv.optional || []).includes(key), opts };
  });
  const get = k => { const sv = Object.prototype.hasOwnProperty.call(S, String(k)) ? S[k] : null; return eligible(sv) ? sv : null; };
  const fixDob = (s, dmy) => { // Excel turns a typed date into a number like 33014; people also type 1/5/1990
    let y, m, d, x;
    if (/^\d{4,5}(\.\d+)?$/.test(s)) { const t = new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(s)) * 864e5); y = t.getUTCFullYear(); m = t.getUTCMonth() + 1; d = t.getUTCDate(); }
    else if ((x = /^(\d{1,2})[\/.\- ](\d{1,2})[\/.\- ](\d{4})$/.exec(s))) { d = +x[1]; m = +x[2]; y = +x[3]; } // Nigerian order: day, month, year
    else if ((x = /^(\d{4})[\/.\-](\d{1,2})[\/.\-](\d{1,2})$/.exec(s))) { y = +x[1]; m = +x[2]; d = +x[3]; }
    else return s;
    if (m < 1 || m > 12 || d < 1 || d > new Date(Date.UTC(y, m, 0)).getUTCDate() || y < 1900) return s;
    const p = n => String(n).padStart(2, '0'); return dmy ? p(d) + '-' + p(m) + '-' + y : y + '-' + p(m) + '-' + p(d);
  };
  const fix = (key, v, sv) => { // what Excel does to numbers: drops the leading zero, or shows 1.2345E+10
    let s = String(v == null ? '' : v).trim();
    if (key === 'dob') return fixDob(s, !!sv.dobDmy);
    if (/^\d+(\.\d+)?e\+?\d+$/i.test(s)) s = Number(s).toFixed(0);
    if (/^\d+\.0+$/.test(s)) s = s.replace(/\.0+$/, '');
    if ((key === 'nin' || key === 'bvn' || key === 'phone') && /^\d{10}$/.test(s)) s = '0' + s;
    return s;
  };

  app.post('/api/bulk/services', auth, wrap(async (req, res) => {
    const out = [];
    for (const sv of list()) { const p = await priceFor(sv.key, req.user).catch(() => null); out.push({ key: sv.key, group: sv.group, label: sv.label, price: p, fields: fieldsOf(sv).map(f => f.label) }); }
    res.json({ ok: true, max: MAX_ROWS, services: out });
  }));

  /* the Excel (or CSV) template: one sheet to fill, one sheet that explains it in plain words */
  app.get('/api/bulk/template', auth, wrap(async (req, res) => {
    const sv = get(req.query.service); if (!sv) return res.status(404).type('text').send('Unknown service.');
    const fs = fieldsOf(sv), head = fs.map(f => f.label.replace(/\s*\(optional\)/i, '') + (f.optional ? ' (optional)' : ''));
    const fname = 'DEBONE-bulk-' + sv.key.replace(/[^a-z0-9_-]/gi, '') + (req.query.fmt === 'csv' ? '.csv' : '.xlsx');
    res.set('Cache-Control', 'no-store'); res.set('Content-Disposition', 'attachment; filename="' + fname + '"');
    if (req.query.fmt === 'csv') return res.type('text/csv; charset=utf-8').send(docs.csv([head]));
    const ex = fs.map(f => f.opts ? f.opts[0].label : f.key === 'dob' ? '21-05-1990' : f.key === 'nin' ? '12345678901' : /track/i.test(f.key) ? 'ABC123456789' : f.key === 'gender' ? 'MALE' : 'Example');
    const price = await priceFor(sv.key, req.user).catch(() => 0);
    const how = [[{ v: sv.label + ' - bulk upload', s: 'title' }], [''],
      [{ v: 'How to use this file', s: 'bold' }],
      ['1. Go to the sheet called "Upload" and type one person per row, starting on row 2. Do not change the headings in row 1.'],
      ['2. Do not leave empty rows between people, and do not delete or add columns.'],
      ['3. Save the file, then on the website open Bulk Upload, choose ' + sv.label + ' and upload it.'],
      ['4. The website checks every row first and shows you any mistake. Nothing is charged until you press Submit.'],
      ['5. You can send up to ' + MAX_ROWS + ' rows in one file. Each row costs the normal price of this service' + (price ? ' (' + price.toLocaleString('en-NG') + ' naira each for you)' : '') + '.'], [''],
      [{ v: 'What to type in each column', s: 'bold' }],
      ...fs.map((f, i) => [{ v: head[i], s: 'bold' }, { v: (f.opts ? 'Pick from the list. ' : '') + (f.key === 'nin' || f.key === 'bvn' ? 'Exactly 11 digits, no spaces.' : f.key === 'dob' ? 'Day-month-year, like 21-05-1990.' : f.optional ? 'You may leave this empty.' : 'Required.'), s: 'text' }, { v: 'Example: ' + ex[i], s: 'example' }]),
      ...fs.filter(f => f.opts).flatMap(f => [[''], [{ v: 'Choices for "' + f.label + '"', s: 'bold' }], ...f.opts.map(o => [{ v: o.label, s: 'text' }])])];
    const buf = docs.xlsx([
      { name: 'Upload', widths: fs.map(f => f.opts ? 34 : 26), freeze: 1, rows: [{ h: 30, cells: head.map(v => ({ v, s: 'head' })) }, ...Array.from({ length: 3 }, () => fs.map(() => ''))], validations: fs.map((f, i) => f.opts ? { col: i, from: 2, to: MAX_ROWS + 1, list: f.opts.map(o => o.label) } : null).filter(Boolean) },
      { name: 'How to fill', widths: [48, 60, 36], grid: false, merges: ['A4:C4', 'A5:C5', 'A6:C6', 'A7:C7', 'A8:C8'], rows: how.map((r, i) => i >= 3 && i <= 7 ? { h: 32, cells: r } : r) },
    ]);
    res.type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').send(buf);
  }));

  /* A record of every bulk row (kept 2 days in the settings table) so that a retry after a dropped connection can never charge twice. */
  const rowHash = (sv, f) => crypto.createHash('sha256').update(sv.key + '|' + JSON.stringify(Object.keys(sv.fields).map(k => String((f || {})[k] || '')))).digest('hex').slice(0, 32);
  const read = v => { try { return JSON.parse(v); } catch { return {}; } };
  async function sentBefore(uid) { // hashes of rows this person already sent (and was charged for) in the last 24 hours
    const rows = await all('SELECT v FROM settings WHERE k LIKE ?', 'bulk:' + uid + ':%'), out = new Set();
    for (const r of rows) { const e = read(r.v); if (e.at > Date.now() - 864e5 && (!e.res || e.res.ok)) out.add(e.h); }
    return out;
  }

  /* read the uploaded file and check every row. Nothing is charged here. */
  app.post('/api/bulk/preview', auth, limit('bulkprev', 30, 10 * 60e3), express.json({ limit: '2mb' }), wrap(async (req, res) => {
    const sv = get(req.body.service); if (!sv) return res.json({ ok: false, msg: 'Choose a service first.' });
    const d = String(req.body.dataUrl || ''), comma = d.indexOf(','); if (!d || comma < 0) return res.json({ ok: false, msg: 'Choose your filled file first.' });
    const buf = Buffer.from(d.slice(comma + 1), 'base64'); if (!buf.length || buf.length > MAX_FILE) return res.json({ ok: false, msg: 'That file is empty or larger than 1 MB.' });
    let rows; try { rows = readFile(buf); } catch (e) { return res.json({ ok: false, msg: e.user || 'We could not read that file. Please use the template you downloaded.' }); }
    const fs = fieldsOf(sv); if (!rows.length) return res.json({ ok: false, msg: 'The file has no rows.' });
    // header row: the row (in the first 5) that mentions at least one of our column names; otherwise assume there is no heading
    const names = fs.map(f => norm(f.label.replace(/\s*\(.*?\)/g, ''))); let head = -1, map = fs.map((f, i) => i);
    for (let r = 0; r < Math.min(rows.length, 5) && head < 0; r++) { const cells = rows[r].map(norm); if (names.some(n => n && cells.some(c => c && (c.startsWith(n) || n.startsWith(c))))) { head = r; map = names.map((n, i) => { const k = cells.findIndex(c => c && (c.startsWith(n) || n.startsWith(c))); return k >= 0 ? k : i; }); } }
    const out = [], items = [], seen = new Set(), prior = await sentBefore(req.user.id), again = !!req.body.again; let blank = 0;
    for (let i = head + 1; i < rows.length; i++) {
      const r = rows[i]; if (!r.some(c => String(c || '').trim())) { blank++; continue; }
      if (out.length >= MAX_ROWS) { return res.json({ ok: false, msg: 'This file has more than ' + MAX_ROWS + ' rows. Please split it into smaller files.' }); }
      const f = {}; fs.forEach((fd, k) => { let v = fix(fd.key, r[map[k]], sv); if (fd.opts && v) { const hit = fd.opts.find(o => norm(o.label) === norm(v) || norm(o.code) === norm(v)); if (hit) v = hit.code; } f[fd.key] = v; });
      const c = clean(sv, f), shown = fs.map(fd => { const v = f[fd.key]; const o = fd.opts && fd.opts.find(x => x.code === v); return o ? o.label : v; });
      if (c.err) { out.push({ n: i + 1, vals: shown, status: 'bad', why: c.err }); continue; }
      const key = JSON.stringify(c.out); if (seen.has(key)) { out.push({ n: i + 1, vals: shown, status: 'dup', why: 'Repeated in this file' }); continue; } seen.add(key);
      const waiting = sv.kind === 'async' && await q("SELECT 1 x FROM reqs WHERE uid=? AND svc=? AND input=? AND status IN ('pending','review') LIMIT 1", req.user.id, sv.key, String(Object.values(c.out)[0] || ''));
      if (waiting) { out.push({ n: i + 1, vals: shown, status: 'sent', why: 'Already sent and still processing (see My Requests)' }); continue; }
      if (!again && prior.has(rowHash(sv, c.out))) { out.push({ n: i + 1, vals: shown, status: 'sent', why: 'Already sent in the last 24 hours' }); continue; }
      out.push({ n: i + 1, vals: shown, status: 'ok', why: '' }); items.push({ n: i + 1, f: c.out });
    }
    if (!out.length) return res.json({ ok: false, msg: 'We found no rows to read. Type one person per row under the headings, then upload again.' });
    const price = await priceFor(sv.key, req.user), balance = await bal(req.user.id);
    res.json({ ok: true, service: { key: sv.key, label: sv.label }, head: fs.map(f => f.label), rows: out, items, batch: crypto.randomBytes(12).toString('hex'), counts: { sent: out.filter(x => x.status === 'sent').length, ok: items.length, bad: out.filter(x => x.status === 'bad').length, dup: out.filter(x => x.status === 'dup').length }, price, total: price * items.length, bal: balance });
  }));

  /* submit a few rows at a time; the page keeps calling until none are left (a request may run for 60 seconds at most).
     Safe to repeat: a row that was already started is never run or charged a second time. */
  app.post('/api/bulk/run', auth, proGate, limit('bulkrun', 120, 60e3), wrap(async (req, res) => {
    const sv = get(req.body.service); if (!sv) return res.json({ ok: false, msg: 'Unknown service.' });
    const batch = String(req.body.batch || ''); if (!/^[a-f0-9]{24}$/.test(batch)) return res.json({ ok: false, msg: 'Please press Check my file again.' });
    const items = Array.isArray(req.body.items) ? req.body.items.slice(0, 5) : []; if (!items.length) return res.json({ ok: true, done: [], left: [] });
    const done = [], left = [], t0 = Date.now(), shownPrice = Number(req.body.price); let stop = '', wait = false;
    for (const it of items) {
      const n = Math.floor(Number(it && it.n)) || 0, f = (it && it.f) || {};
      if (stop || wait || Date.now() - t0 > START_MS) { left.push(n); continue; }
      const k = 'bulk:' + req.user.id + ':' + batch + ':' + n, h = rowHash(sv, f);
      const old = await q('SELECT v FROM settings WHERE k=?', k);
      if (!old && Number.isFinite(shownPrice) && (await priceFor(sv.key, req.user)) > shownPrice) { stop = 'price'; left.push(n); continue; } // never charge more than the person agreed to
      const claimed = !old && (await run('INSERT INTO settings(k,v) VALUES(?,?) ON CONFLICT(k) DO NOTHING', k, JSON.stringify({ at: Date.now(), h }))).changes === 1;
      if (!claimed) {
        const e = read((old || (await q('SELECT v FROM settings WHERE k=?', k)) || {}).v);
        if (e.res) done.push({ n, ...e.res });
        else if (Date.now() - e.at > STUCK_MS) done.push({ n, ok: false, unsure: true, msg: 'We could not confirm this row. Check My Requests, My Results and Transactions before sending it again.' });
        else { wait = true; left.push(n); } // still running from the earlier try
        continue;
      }
      let out = null; const fake = { json: o => { out = o; return fake; }, status: () => fake };
      try { await runService({ user: req.user, body: { service: sv.key, f }, ip: req.ip, get: x => req.get(x), session: req.session }, fake); }
      catch (e) { console.error('bulk row', sv.key, e.message); out = { ok: false, unsure: true, msg: 'Something went wrong with this row. Check My Requests and Transactions before sending it again.' }; }
      out = out || { ok: false, unsure: true, msg: 'No answer. Check My Requests before trying again.' };
      if (!out.ok && /Not enough balance/i.test(out.msg || '')) { await run('DELETE FROM settings WHERE k=?', k); stop = 'low'; left.push(n); continue; }
      const result = { ok: !!out.ok, msg: out.ok ? (out.submitted ? out.msg || 'Submitted. We will tell you when it is ready.' : out.notice || 'Done. Your slip is saved in My Results.') : String(out.msg || 'Failed.').replace(/\s*\[Admin only:[^\]]*\]/, ''), submitted: !!out.submitted, unsure: !!out.unsure };
      await run('UPDATE settings SET v=? WHERE k=?', JSON.stringify({ at: Date.now(), h, res: result }), k);
      done.push({ n, ...result });
    }
    res.json({ ok: true, done, left, stop, wait, bal: await bal(req.user.id) });
  }));
};
module.exports.MAX_ROWS = MAX_ROWS;
