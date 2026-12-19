/* DEBONE Digital Hub - bulk agent invitations.
   The admin uploads a spreadsheet (.xlsx or .csv) of business names and emails. Every valid, new address gets ITS OWN one-time agent
   link (a normal row in agent_links, tied to that email) and a persuasive invitation email. Needs supabase/9-bulk-agent-invites.sql.

   How sending works on Vercel (a request may run for 60 seconds at most): "start" saves the batch and one link per business, marked
   'queued'. The admin page then calls "send" again and again; each call claims a dozen queued rows, emails them a few at a time and
   reports what is left. Nothing is lost if the tab is closed: reopen the batch and press Continue. Failed emails are retried by hand
   (or automatically up to 3 times for temporary errors).

   Everything here is admin-only except the public unsubscribe call at the bottom (every invitation carries an unsubscribe link). */
'use strict';
const crypto = require('crypto'), zlib = require('zlib');
const Mailer = require('./mailer');
const esc = Mailer.esc;

const MAX_FILE = 1.5 * 1024 * 1024, MAX_ROWS = 500, CLAIM = 12, PARALLEL = 4, TRIES = 3;

/* ---------- reading the spreadsheet (no extra packages: an .xlsx is a zip of XML files) ---------- */
function unzip(buf) { // -> Map(name -> Buffer). Only what we need; refuses anything suspicious or huge.
  let e = -1; for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('zip');
  const n = buf.readUInt16LE(e + 10); let p = buf.readUInt32LE(e + 16); const out = new Map();
  for (let i = 0; i < Math.min(n, 3000); i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('zip');
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), usize = buf.readUInt32LE(p + 24), nl = buf.readUInt16LE(p + 28), el = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nl); p += 46 + nl + el + cl;
    if (!/^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/.test(name)) continue;
    if (usize > 40 * 1024 * 1024) throw new Error('big');
    const ds = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28), raw = buf.subarray(ds, ds + csize);
    out.set(name, method === 0 ? raw : method === 8 ? zlib.inflateRawSync(raw, { maxOutputLength: 40 * 1024 * 1024 }) : (() => { throw new Error('zip'); })());
  }
  return out;
}
const unxml = s => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#x([0-9a-f]+);/gi, (m, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (m, d) => String.fromCodePoint(+d)).replace(/_x([0-9A-F]{4})_/g, (m, h) => String.fromCharCode(parseInt(h, 16))).replace(/&amp;/g, '&');
const attrs = s => { const o = {}; String(s).replace(/([\w:.-]+)\s*=\s*"([^"]*)"/g, (m, k, v) => { o[k] = unxml(v); }); return o; };
const textOf = x => { let t = ''; String(x).replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').replace(/<t\b[^>]*?(?:\/>|>([\s\S]*?)<\/t>)/g, (m, v) => { t += unxml(v || ''); }); return t; };
const colNo = ref => { let n = 0; for (const ch of /^[A-Z]+/i.exec(ref || 'A')[0].toUpperCase()) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
function readXlsx(buf) {
  const z = unzip(buf), wb = z.get('xl/workbook.xml'); if (!wb) throw new Error('zip');
  const shared = []; if (z.get('xl/sharedStrings.xml')) z.get('xl/sharedStrings.xml').toString('utf8').replace(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g, (m, v) => { shared.push(textOf(v || '')); });
  const rels = {}; if (z.get('xl/_rels/workbook.xml.rels')) z.get('xl/_rels/workbook.xml.rels').toString('utf8').replace(/<Relationship\b([^>]*?)\/?>/g, (m, a) => { const o = attrs(a); if (o.Id) rels[o.Id] = o.Target; });
  const sheets = []; wb.toString('utf8').replace(/<sheet\b([^>]*?)\/?>/g, (m, a) => { const o = attrs(a); if (o.state !== 'hidden' && o.state !== 'veryHidden') sheets.push(o); });
  let best = null;
  for (const sh of sheets.length ? sheets : [{}]) { // the first visible sheet that actually has rows
    let t = rels[sh['r:id']] || 'worksheets/sheet1.xml'; t = t.startsWith('/') ? t.slice(1) : 'xl/' + t.replace(/^\.?\//, '');
    const xml = z.get(t); if (!xml) continue;
    const rows = []; xml.toString('utf8').replace(/<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g, (m, body) => {
      const cells = []; (body || '').replace(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g, (mm, a, inner) => {
        const o = attrs(a), v = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(inner || ''); let val = '';
        if (o.t === 's') val = shared[+(v && v[1])] || ''; else if (o.t === 'inlineStr') val = textOf(/<is\b[^>]*>([\s\S]*?)<\/is>/.exec(inner || '')?.[1] || ''); else if (o.t === 'e') val = ''; else val = v ? unxml(v[1]) : '';
        cells[o.r ? colNo(o.r) : cells.length] = String(val).trim();
      });
      rows.push(Array.from(cells, c => c || ''));
    });
    if (rows.some(r => r.some(Boolean))) { best = rows; break; }
  }
  return best || [];
}
function readCsv(text) {
  text = String(text).replace(/^\uFEFF/, ''); const first = text.split(/\r?\n/, 1)[0], d = [',', ';', '\t'].map(c => [c, first.split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = []; let row = [], cur = '', inq = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inq) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else inq = false; } else cur += ch; }
    else if (ch === '"') inq = true; else if (ch === d) { row.push(cur.trim()); cur = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cur.trim()); cur = ''; rows.push(row); row = []; }
    else cur += ch;
  }
  if (cur || row.length) { row.push(cur.trim()); rows.push(row); }
  return rows;
}
function readFile(buf) { // -> array of rows (array of strings)
  if (buf.length >= 4 && buf.readUInt32BE(0) === 0xD0CF11E0) throw Object.assign(new Error('old'), { user: 'That looks like an old .xls file. In Excel choose File -> Save As -> Excel Workbook (.xlsx) or CSV, then upload it again.' });
  if (buf.length >= 4 && buf.readUInt32LE(0) === 0x04034b50) { try { return readXlsx(buf); } catch { throw Object.assign(new Error('x'), { user: 'We could not read that Excel file. Open it in Excel, save it again as .xlsx (or as CSV) and upload it again.' }); } }
  return readCsv(buf.toString('utf8'));
}

/* ---------- finding the two columns and cleaning each row ---------- */
const EMAIL_RE = /[A-Z0-9._%+'-]+@[A-Z0-9-]+(?:\.[A-Z0-9-]+)+/i;
const TYPOS = { 'gmial.com': 'gmail.com', 'gmai.com': 'gmail.com', 'gamil.com': 'gmail.com', 'gmail.con': 'gmail.com', 'gmail.cm': 'gmail.com', 'gmail.co': 'gmail.com', 'gmaill.com': 'gmail.com', 'yahooo.com': 'yahoo.com', 'yaho.com': 'yahoo.com', 'yahoo.con': 'yahoo.com', 'hotmial.com': 'hotmail.com', 'hotmail.con': 'hotmail.com', 'outlok.com': 'outlook.com', 'outlook.con': 'outlook.com' };
function findColumns(rows) {
  for (let r = 0; r < Math.min(rows.length, 15); r++) {
    const c = rows[r].map(x => String(x || '').trim()), ei = c.findIndex(x => x && !x.includes('@') && /e[\s._-]?mail/i.test(x));
    if (ei < 0) continue;
    let ni = c.findIndex((x, i) => i !== ei && /(business|company|organi[sz]ation|shop|caf[eé]|cent(re|er)|name)/i.test(x));
    if (ni < 0) ni = c.findIndex((x, i) => i !== ei && x);
    return { head: r, email: ei, name: ni };
  }
  const sample = rows.slice(0, 60), width = Math.max(0, ...sample.map(r => r.length)); let ei = -1, best = 0;
  for (let i = 0; i < width; i++) { const n = sample.filter(r => EMAIL_RE.test(r[i] || '')).length; if (n > best) { best = n; ei = i; } }
  if (ei < 0) return null;
  let ni = -1, nb = 0; for (let i = 0; i < width; i++) { if (i === ei) continue; const n = sample.filter(r => (r[i] || '').trim() && !EMAIL_RE.test(r[i])).length; if (n > nb) { nb = n; ni = i; } }
  return { head: -1, email: ei, name: ni };
}
const cleanName = s => String(s || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
function cleanEmail(raw) { // -> { email } or { bad: reason }
  const s = String(raw || '').trim(); if (!s) return { bad: 'No email address' };
  const m = EMAIL_RE.exec(s.replace(/^mailto:/i, '')); if (!m) return { bad: 'Not an email address' };
  const e = m[0].toLowerCase().replace(/^[.'-]+/, ''), [local, dom] = e.split('@');
  if (e.length > 120 || local.length > 64 || /\.\./.test(e) || /^\./.test(local) || /\.$/.test(local) || !/\.[a-z]{2,}$/.test(dom)) return { bad: 'Not a valid email address' };
  if (TYPOS[dom]) return { bad: 'Looks like a typo (did you mean ' + local + '@' + TYPOS[dom] + '?)' };
  return { email: e };
}
function extract(rows) { // -> { contacts: [{ n, business, email, bad }] } or { error }
  const cols = findColumns(rows); if (!cols) return { error: 'We could not find a column of email addresses. Use two columns with the headings "Business Name" and "Email Address".' };
  const contacts = [];
  rows.forEach((r, i) => {
    if (i <= cols.head) return; const rawE = String(r[cols.email] || '').trim(), name = cleanName(cols.name >= 0 ? r[cols.name] : ''); if (!rawE && !name) return; // blank line
    const c = cleanEmail(rawE); contacts.push({ n: i + 1, business: name, email: c.email || rawE.slice(0, 120), bad: c.bad || '' });
  });
  return { contacts };
}

/* ---------- the invitation email ---------- */
const longDate = d => new Date(d).toLocaleDateString('en-NG', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Lagos' });
function buildEmail(mail, { business, email, url, optoutUrl, expires, domain }) {
  const biz = business ? esc(business) : '', short = (business || '').slice(0, 60);
  const m = mail.layout({
    title: 'You are invited to become a verified DEBONE agent',
    intro: 'Hello' + (biz ? ' <b>' + biz + '</b>' : '') + ',',
    lines: [
      'We are <b>DEBONE Digital Hub</b>, a Nigerian platform where businesses run NIN, BVN, CAC/TIN and other verification services, offer NIN modification and attestation, and sell data, TV, electricity and exam pins, from one wallet. We would like ' + (biz ? '<b>' + biz + '</b>' : 'your business') + ' to join us as a <b>verified agent</b>, and this invitation was made for you alone.',
      '<b>Why agents choose DEBONE</b>',
      '&bull; <b>Lower agent prices on every service.</b> Verified agents pay the agent price. Walk-in customers pay the higher individual price, so the difference stays with your business.',
      '&bull; <b>One wallet for everything:</b> NIN and BVN slips and lookups, NIN modification (name, phone, address, date of birth, gender), NIN attestation, CAC/TIN checks, IPE clearance, NIN validation, data, TV, electricity and exam pins.',
      '&bull; <b>Fast results.</b> Most slips and lookups come back instantly. NIN modification and attestation requests are handled by our team and you are notified by email when each one is completed. Your orders and receipts are always in your dashboard.',
      '&bull; <b>Simple funding.</b> Top up by bank transfer or card, and only pay for what you use. There is no sign-up fee.',
      '<b>Skip the waiting.</b> Normally every agent application is reviewed by hand. Because this is a personal invitation, creating your account with the button below makes you a verified agent <b>immediately</b>, with no ID review queue.',
    ],
    button: { label: 'Claim my agent account', url },
    note: 'This link was created for <b>' + esc(email) + '</b> and works <b>once</b>. Please do not forward it. It stays open until <b>' + esc(longDate(expires)) + '</b>. Questions? Just reply to this email and a real person will answer.',
    footer: 'You are receiving this one-time invitation because we believe ' + (biz ? biz : 'your business') + ' could earn more as a DEBONE agent. We will not send you more emails unless you ask. <a href="' + esc(optoutUrl) + '" style="color:#5b21b6">Unsubscribe</a> if you do not want invitations like this.' + (domain ? ' Sent by DEBONE Digital Hub (' + esc(domain) + ').' : '') + ' We never ask for your password, wallet PIN or authenticator code by email.',
  });
  return { subject: (short ? short + ': ' : '') + 'your personal invitation to become a verified DEBONE agent', html: m.html, text: m.text };
}

/* ---------- the module ---------- */
module.exports = function mountBulk(ctx) {
  const { app, E, q, all, run, tx, adm, wrap, limit, audit, express } = ctx;
  const mail = Mailer.create(E, (to, subject, status, err) => run('INSERT INTO mail_log(to_email,subject,status,err) VALUES(?,?,?,?)', to, String(subject).slice(0, 200), status, String(err || '').slice(0, 300)));
  const ADMIN = (E.ADMIN_EMAIL || '').trim().toLowerCase();
  const site = req => /^https:\/\/(?!yourdomain\.com)/i.test(E.BASE_URL || '') ? E.BASE_URL.replace(/\/$/, '') : req ? req.protocol + '://' + req.get('host') : (E.BASE_URL || '').replace(/\/$/, '');
  const mask = e => { const [l, d] = String(e).split('@'); return (l || '').slice(0, 2) + '***@' + (d || ''); };
  const days = v => Math.min(Math.max(Math.floor(Number(v)) || 14, 1), 90);

  let OK = false, checkedAt = 0;
  async function check() { try { await q('SELECT email,business,batch_id,send_status,send_attempts,send_error,last_try,sent_at FROM agent_links LIMIT 1'); await q('SELECT 1 x FROM agent_invite_batches LIMIT 1'); await q('SELECT 1 x FROM agent_invite_optouts LIMIT 1'); OK = true; } catch { OK = false; } checkedAt = Date.now(); return OK; }
  const ready = async () => OK || (Date.now() - checkedAt > 30000 && (await check()));
  const need = wrap(async (req, res, next) => (await ready()) ? next() : res.json({ ok: false, off: true, msg: 'Bulk invitations need one small database update. In Supabase open the SQL editor, run the file supabase/9-bulk-agent-invites.sql once, then reload this page.' }));
  const big = express.json({ limit: '2mb' });

  /* sort every contact into: ok, or the reason it is skipped. X = database (or transaction). */
  async function classify(X, contacts) {
    const emails = [...new Set(contacts.filter(c => !c.bad).map(c => c.email))];
    const has = new Map((emails.length ? await X.all('SELECT lower(email) e, agent_status s FROM users WHERE lower(email)=ANY(?::text[])', emails) : []).map(r => [r.e, r.s]));
    const out = new Set((emails.length ? await X.all('SELECT email FROM agent_invite_optouts WHERE email=ANY(?::text[])', emails) : []).map(r => r.email));
    const live = new Set((emails.length ? await X.all('SELECT lower(email) e FROM agent_links WHERE lower(email)=ANY(?::text[]) AND used_at IS NULL AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at>now())', emails) : []).map(r => r.e));
    const seen = new Set();
    return contacts.map(c => {
      let st = 'ok', label = 'Ready to invite';
      if (c.bad) { st = 'bad_email'; label = c.bad; }
      else if (seen.has(c.email)) { st = 'dup_in_file'; label = 'Repeated in this file'; }
      else if (has.has(c.email)) { st = 'has_account'; label = has.get(c.email) === 'approved' || has.get(c.email) === 'staff' ? 'Already an agent on DEBONE' : 'Already has a DEBONE account'; }
      else if (out.has(c.email)) { st = 'opted_out'; label = 'Asked us to stop emailing them'; }
      else if (live.has(c.email)) { st = 'already_invited'; label = 'Already has an open invitation'; }
      if (!c.bad) seen.add(c.email);
      return { n: c.n, business: c.business, email: c.email, status: st, label };
    });
  }
  const tally = rows => rows.reduce((o, r) => { o[r.status] = (o[r.status] || 0) + 1; return o; }, { ok: 0 });

  app.post('/api/admin/bulkinvite/preview', adm, need, limit('bulkprev', 40, 60 * 60e3), big, wrap(async (req, res) => {
    const d = String(req.body.dataUrl || ''), comma = d.indexOf(','); if (!d || comma < 0) return res.json({ ok: false, msg: 'Choose a spreadsheet file first.' });
    const buf = Buffer.from(d.slice(comma + 1), 'base64'); if (!buf.length) return res.json({ ok: false, msg: 'That file looks empty.' }); if (buf.length > MAX_FILE) return res.json({ ok: false, msg: 'That file is larger than 1.5 MB. Please upload a smaller list.' });
    let rows; try { rows = readFile(buf); } catch (e) { return res.json({ ok: false, msg: e.user || 'We could not read that file. Please upload an .xlsx or .csv file.' }); }
    const ex = extract(rows); if (ex.error) return res.json({ ok: false, msg: ex.error });
    if (!ex.contacts.length) return res.json({ ok: false, msg: 'We found the columns but no rows with data under them.' });
    if (ex.contacts.length > MAX_ROWS) return res.json({ ok: false, msg: 'That list has ' + ex.contacts.length + ' rows. Please send at most ' + MAX_ROWS + ' businesses at a time.' });
    const items = await classify({ all }, ex.contacts);
    res.json({ ok: true, mailReady: mail.ready(), name: String(req.body.name || '').slice(0, 120), counts: tally(items), rows: items });
  }));

  /* a sample of the real email, sent to the admin only, with a link that does nothing */
  app.post('/api/admin/bulkinvite/test', adm, need, limit('bulktest', 12, 60 * 60e3), wrap(async (req, res) => {
    if (!mail.ready()) return res.json({ ok: false, msg: 'No email service is set up yet. Add BREVO_API_KEY (or RESEND_API_KEY) and MAIL_FROM in Vercel, then redeploy.' });
    const base = site(req), n = days(req.body.days), biz = cleanName(req.body.business) || 'Sample Business Centre';
    const e = buildEmail(mail, { business: biz, email: req.user.email, url: base + '/app.html?agent=SAMPLE-LINK-NOT-REAL', optoutUrl: base + '/unsubscribe.html?t=SAMPLE', expires: Date.now() + n * 864e5, domain: base.replace(/^https?:\/\//, '') });
    const r = await mail.send({ to: req.user.email, subject: '[TEST] ' + e.subject, html: e.html, text: e.text, replyTo: ADMIN || undefined });
    res.json(r.ok ? { ok: true, msg: 'A sample invitation was sent to ' + req.user.email + '. Check your inbox and spam folder. Its link is a dummy one.' } : { ok: false, msg: 'The email service refused it: ' + (r.err || 'unknown reason') });
  }));

  /* save the batch and one link per business (nothing is emailed yet; the admin page now drives "send") */
  app.post('/api/admin/bulkinvite/start', adm, need, limit('bulkstart', 12, 60 * 60e3), big, wrap(async (req, res) => {
    if (!mail.ready()) return res.json({ ok: false, msg: 'No email service is set up yet. Add BREVO_API_KEY (or RESEND_API_KEY) and MAIL_FROM in Vercel, then redeploy.' });
    const list = Array.isArray(req.body.rows) ? req.body.rows.slice(0, MAX_ROWS + 1) : []; if (!list.length) return res.json({ ok: false, msg: 'There is nothing to send.' }); if (list.length > MAX_ROWS) return res.json({ ok: false, msg: 'Please send at most ' + MAX_ROWS + ' businesses at a time.' });
    const contacts = list.map((r, i) => { const c = cleanEmail(r && r.email); return { n: i + 1, business: cleanName(r && r.business), email: c.email || '', bad: c.bad || '' }; });
    const dd = days(req.body.days), filename = String(req.body.filename || 'upload').replace(/[^\w .()-]/g, '').slice(0, 120);
    const result = await tx(async X => {
      await X.run("SELECT pg_advisory_xact_lock(hashtext('bulk_agent_invites'))"); // two clicks at once can never create two invitations for one address
      const items = await classify(X, contacts), good = items.filter(i => i.status === 'ok'); if (!good.length) return { items, batch: 0 };
      const b = (await X.run('INSERT INTO agent_invite_batches(created_by,filename,total,days) VALUES(?,?,?,?) RETURNING id', req.user.email, filename, good.length, dd)).rows[0].id;
      const toks = good.map(() => crypto.randomBytes(24).toString('base64url')); // 192 bits each: cannot be guessed
      await X.run("INSERT INTO agent_links(token,note,created_by,expires_at,email,business,batch_id,send_status) SELECT t,n,?,now() + (?::int * interval '1 day'),e,bz,?,'queued' FROM unnest(?::text[],?::text[],?::text[],?::text[]) AS u(t,n,e,bz)", req.user.email, dd, b, toks, good.map(g => (g.business || g.email).slice(0, 80)), good.map(g => g.email), good.map(g => g.business));
      return { items, batch: b, created: good.length };
    });
    if (!result.batch) return res.json({ ok: false, msg: 'Nobody on that list can be invited (they are all invalid, repeated, already registered or already invited).', counts: tally(result.items) });
    await audit(req.user.email, 'bulk_agent_invites', result.created + ' invitations queued from ' + filename + ' (batch ' + result.batch + ')');
    res.json({ ok: true, batch: result.batch, created: result.created, counts: tally(result.items) });
  }));

  const countsOf = async batch => (await q(`SELECT COUNT(*) total,
    COUNT(*) FILTER (WHERE send_status='sent') sent,
    COUNT(*) FILTER (WHERE send_status='failed' AND used_at IS NULL AND revoked_at IS NULL) failed,
    COUNT(*) FILTER (WHERE send_status IN ('queued','sending') AND used_at IS NULL AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at>now())) pending,
    COUNT(*) FILTER (WHERE used_at IS NOT NULL) registered,
    COUNT(*) FILTER (WHERE used_at IS NULL AND revoked_at IS NOT NULL) cancelled,
    COUNT(*) FILTER (WHERE used_at IS NULL AND revoked_at IS NULL AND expires_at IS NOT NULL AND expires_at<=now()) expired
    FROM agent_links WHERE batch_id=?`, batch));

  /* claim a few queued emails and send them. The page calls this until nothing is pending. */
  app.post('/api/admin/bulkinvite/send', adm, need, limit('bulksend', 600, 60 * 60e3), wrap(async (req, res) => {
    const batch = Math.floor(Number(req.body.batch)) || 0; if (!batch) return res.json({ ok: false, msg: 'Missing batch.' });
    if (!mail.ready()) return res.json({ ok: false, msg: 'No email service is set up yet.' });
    const rows = await all(`UPDATE agent_links SET send_status='sending', last_try=now(), send_attempts=send_attempts+1
      WHERE token IN (SELECT token FROM agent_links WHERE batch_id=? AND used_at IS NULL AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at>now())
        AND ((send_status='queued' AND (last_try IS NULL OR last_try < now() - interval '20 seconds')) OR (send_status='sending' AND last_try < now() - interval '3 minutes'))
        ORDER BY created, token LIMIT ? FOR UPDATE SKIP LOCKED)
      RETURNING token,email,business,expires_at,send_attempts`, batch, CLAIM);
    const base = site(req), domain = base.replace(/^https?:\/\//, ''); let sent = 0, failed = 0, retry = 0, i = 0;
    const worker = async () => {
      while (i < rows.length) {
        const r = rows[i++], e = buildEmail(mail, { business: r.business, email: r.email, url: base + '/app.html?agent=' + r.token, optoutUrl: base + '/unsubscribe.html?t=' + r.token, expires: r.expires_at, domain });
        const out = await mail.send({ to: r.email, subject: e.subject, html: e.html, text: e.text, replyTo: ADMIN || undefined, headers: { 'List-Unsubscribe': '<' + base + '/unsubscribe.html?t=' + r.token + '>' } }).catch(x => ({ ok: false, err: String(x.message || x) }));
        if (out.ok) { sent++; await run("UPDATE agent_links SET send_status='sent', sent_at=now(), send_error=NULL WHERE token=?", r.token); continue; }
        const why = out.skipped ? 'The address was refused as invalid' : String(out.err || 'unknown error').slice(0, 200), permanent = out.skipped || /HTTP 4(?!29)\d\d/.test(why) || r.send_attempts >= TRIES;
        if (permanent) failed++; else retry++;
        await run('UPDATE agent_links SET send_status=?, send_error=? WHERE token=?', permanent ? 'failed' : 'queued', why, r.token);
      }
    };
    await Promise.all(Array.from({ length: Math.min(PARALLEL, rows.length) }, worker));
    const c = await countsOf(batch);
    res.json({ ok: true, claimed: rows.length, sent, failed, retry, counts: c, remaining: c.pending, waiting: c.pending > 0 && !rows.length });
  }));

  app.post('/api/admin/bulkinvite/batches', adm, need, wrap(async (req, res) => {
    const rows = await all(`SELECT b.id,b.created,b.created_by,b.filename,b.total,b.days,
      COUNT(l.token) made, COUNT(*) FILTER (WHERE l.send_status='sent') sent,
      COUNT(*) FILTER (WHERE l.send_status='failed' AND l.used_at IS NULL AND l.revoked_at IS NULL) failed,
      COUNT(*) FILTER (WHERE l.send_status IN ('queued','sending') AND l.used_at IS NULL AND l.revoked_at IS NULL AND (l.expires_at IS NULL OR l.expires_at>now())) pending,
      COUNT(*) FILTER (WHERE l.used_at IS NOT NULL) registered
      FROM agent_invite_batches b LEFT JOIN agent_links l ON l.batch_id=b.id GROUP BY b.id ORDER BY b.id DESC LIMIT 30`);
    res.json({ ok: true, mailReady: mail.ready(), rows });
  }));

  const STATE = "CASE WHEN l.used_at IS NOT NULL THEN 'registered' WHEN l.revoked_at IS NOT NULL THEN 'cancelled' WHEN l.expires_at IS NOT NULL AND l.expires_at<=now() THEN 'expired' ELSE l.send_status END";
  const listBatch = batch => all(`SELECT l.token,l.business,l.email,${STATE} AS state,l.sent_at,l.send_error,l.send_attempts,l.used_at,l.expires_at,u.name AS used_name FROM agent_links l LEFT JOIN users u ON u.id=l.used_by WHERE l.batch_id=? ORDER BY l.business, l.email`, batch);
  app.post('/api/admin/bulkinvite/list', adm, need, wrap(async (req, res) => {
    const batch = Math.floor(Number(req.body.batch)) || 0, b = await q('SELECT id,created,filename,total,days FROM agent_invite_batches WHERE id=?', batch); if (!b) return res.json({ ok: false, msg: 'Batch not found.' });
    res.json({ ok: true, batch: b, counts: await countsOf(batch), rows: await listBatch(batch) });
  }));

  /* put emails back in the queue: one invitation, all failed ones, or a reminder to everyone who has not registered. The expiry is renewed. */
  app.post('/api/admin/bulkinvite/resend', adm, need, limit('bulkresend', 60, 60 * 60e3), wrap(async (req, res) => {
    if (!mail.ready()) return res.json({ ok: false, msg: 'No email service is set up yet.' });
    const dd = days(req.body.days || 7), scope = ['one', 'failed', 'waiting'].includes(req.body.scope) ? req.body.scope : 'one';
    const live = 'used_at IS NULL AND revoked_at IS NULL AND email IS NOT NULL AND batch_id IS NOT NULL';
    let where = 'token=?', arg = String(req.body.token || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64), batch = 0;
    if (scope === 'one') { const l = await q('SELECT batch_id FROM agent_links WHERE token=?', arg); if (!l || !l.batch_id) return res.json({ ok: false, msg: 'Invitation not found.' }); batch = l.batch_id; }
    else { batch = Math.floor(Number(req.body.batch)) || 0; if (!batch) return res.json({ ok: false, msg: 'Missing batch.' }); where = scope === 'failed' ? "batch_id=? AND send_status='failed'" : "batch_id=? AND send_status='sent'"; arg = batch; }
    const r = await run(`UPDATE agent_links SET send_status='queued', send_attempts=0, send_error=NULL, last_try=NULL, expires_at=now() + (?::int * interval '1 day') WHERE ${where} AND ${live}`, dd, arg);
    if (!r.changes) return res.json({ ok: false, msg: scope === 'one' ? 'That invitation was already used or cancelled, so it cannot be sent again.' : 'Nothing to send again.' });
    await audit(req.user.email, 'bulk_invite_resend', scope + ': ' + r.changes + ' (batch ' + batch + ')');
    res.json({ ok: true, batch, queued: r.changes });
  }));

  /* a CSV report for the accountant / the admin's records */
  const cell = v => { let s = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  app.post('/api/admin/bulkinvite/report', adm, need, limit('bulkreport', 30, 60 * 60e3), wrap(async (req, res) => {
    const batch = Math.floor(Number(req.body.batch)) || 0, b = await q('SELECT id FROM agent_invite_batches WHERE id=?', batch); if (!b) return res.json({ ok: false, msg: 'Batch not found.' });
    const rows = await listBatch(batch), lines = [['Business', 'Email', 'Status', 'Email sent at', 'Registered at', 'Registered as', 'Link expires', 'Note'].join(',')];
    for (const r of rows) lines.push([r.business, r.email, r.state, r.sent_at || '', r.used_at || '', r.used_name || '', r.expires_at || '', r.send_error || ''].map(cell).join(','));
    res.json({ ok: true, name: 'agent-invitations-batch-' + batch + '.csv', rows: rows.length, csv: '\uFEFF' + lines.join('\r\n') });
  }));

  /* PUBLIC: the unsubscribe page (public/unsubscribe.html) calls this. Stops the invitation and remembers the address for future uploads. */
  app.post('/api/agentinvite/optout', limit('optout', 20, 10 * 60e3), wrap(async (req, res) => {
    if (!(await ready())) return res.json({ ok: false, msg: 'Please try again later.' });
    const tok = String(req.body.token || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64), l = tok.length >= 20 ? await q('SELECT email FROM agent_links WHERE token=? AND email IS NOT NULL', tok) : null;
    if (!l) return res.json({ ok: false, msg: 'This unsubscribe link is not valid. If you copied it, check that you copied all of it.' });
    const e = String(l.email).toLowerCase();
    await run('INSERT INTO agent_invite_optouts(email) VALUES(?) ON CONFLICT (email) DO NOTHING', e);
    await run("UPDATE agent_links SET revoked_at=now() WHERE lower(email)=? AND used_at IS NULL AND revoked_at IS NULL", e);
    await audit('system', 'bulk_invite_optout', mask(e));
    res.json({ ok: true, email: mask(e) });
  }));

  return { ready, check, mail };
};
module.exports.parse = { readFile, readXlsx, readCsv, extract, cleanEmail, buildEmail, findColumns };
