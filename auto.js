/* Automation: work the system now does by itself, so customers and agents do not wait for the admin.
   1. Agent applications: the uploaded file is checked and approved (or, if too small or unclear, rejected) at once.
      A re-used file, or someone you rejected or removed before, waits for you. The checks do not read what is on the document.
   2. Payments started but not completed: a polite email asks what happened, with one-tap answers that are reported to you.
   3. Support tickets you answered and the customer never replied to are closed after 7 days.
   4. A morning summary of whatever is still waiting for you.
   Office enrolment bookings are confirmed automatically in booking.js. No new SQL is needed: state is kept in the settings table.
   Emails that are not urgent go out only Monday to Saturday, 9am to 6pm Nigeria time (MAIL_HOURS changes this, "any" switches the limit off). */
'use strict';
const crypto = require('crypto');
const Mailer = require('./mailer');

const DEFAULTS = { agent: true, followup: true, booking: true, tickets: true, digest: true };
const REASONS = {
  problem: 'The payment page or my bank/card did not work',
  debited: 'Money left my account but my wallet was not credited',
  confused: 'I was not sure how to complete it',
  cost: 'The charges or prices are more than I expected',
  later: 'I will pay later',
  changed: 'I no longer want to fund',
  other: 'Something else',
};

/* Nigeria is UTC+1 all year. */
function inMailHours(E, now = new Date()) {
  const v = String(E.MAIL_HOURS || (E.MAIL_TRANSPORT === 'test' ? 'any' : '9-18')).trim().toLowerCase();
  if (v === 'any') return true;
  const m = /^(\d{1,2})-(\d{1,2})$/.exec(v), [from, to] = m ? [+m[1], +m[2]] : [9, 18];
  const t = new Date(now.getTime() + 3600e3);
  return t.getUTCDay() !== 0 && t.getUTCHours() >= from && t.getUTCHours() < to;
}
async function automationCfg(getSet) {
  let c = {}; try { c = JSON.parse((await getSet('auto_cfg')) || '{}') || {}; } catch {}
  return Object.fromEntries(Object.entries(DEFAULTS).map(([k, d]) => [k, typeof c[k] === 'boolean' ? c[k] : d]));
}

/* ---------- the document review: checks on the uploaded file itself, no outside service and no cost ---------- */
function imageSize(b, mime) { // [width, height], or null when it cannot be read
  try {
    if (mime === 'image/png') return [b.readUInt32BE(16), b.readUInt32BE(20)];
    if (mime === 'image/jpeg') {
      for (let i = 2; i + 9 < b.length;) {
        if (b[i] !== 0xff) { i++; continue; }
        const m = b[i + 1];
        if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
        i += m === 0xff ? 1 : m === 0x01 || (m >= 0xd0 && m <= 0xd9) ? 2 : 2 + b.readUInt16BE(i + 2);
      }
    }
    if (mime === 'image/webp') {
      const k = b.toString('ascii', 12, 16);
      if (k === 'VP8X') return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
      if (k === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
      if (k === 'VP8L') { const v = b.readUInt32LE(21); return [(v & 0x3fff) + 1, ((v >>> 14) & 0x3fff) + 1]; }
    }
  } catch {}
  return null;
}
/* returns { verdict: 'approve' | 'reject' | 'manual', reason } */
function checkFile(buf, mime) {
  const reject = { verdict: 'reject', reason: 'The upload is too small or unclear to be an ID. Please upload a clear photo or PDF showing the whole document.' };
  if (buf.length < 10 * 1024) return reject;
  if (mime !== 'application/pdf') {
    const d = imageSize(buf, mime);
    if (!d) return { verdict: 'manual', reason: 'The picture could not be opened.' };
    if (Math.min(...d) < 300 || Math.max(...d) < 450) return reject;
  }
  return { verdict: 'approve', reason: 'Passed the automatic document checks.' };
}

function mountAuto(ctx) {
  const { app, E, q, all, run, tx, adm, wrap, limit, audit, getSet, setSet, getPRO, settle, secret, getLock, freeLock, N0 } = ctx;
  const esc = Mailer.esc, ADMIN = (E.ADMIN_EMAIL || '').trim().toLowerCase();
  const site = () => (E.BASE_URL || 'https://debonedigital.com').replace(/\/$/, '');
  const alert = (kind, subject, o) => { const P = getPRO(); return P ? P.alertAdmin(kind, subject, o) : null; };
  const cfg = () => automationCfg(getSet);
  const json = async k => { try { return JSON.parse((await getSet(k)) || 'null'); } catch { return null; } };
  const reviewOn = async () => (await cfg()).agent;

  /* ---------- 1. agent applications ---------- */
  async function reviewAgent(id) {
    if (!(await reviewOn())) return { status: 'manual' };
    const lock = 'airev:' + id; if (!(await getLock(lock))) return { status: 'manual' };
    try {
      const a = await q('SELECT a.id,a.uid,a.business,a.doc,a.doc_mime,a.doc_hash,a.status,u.name,u.email FROM agent_apps a JOIN users u ON u.id=a.uid WHERE a.id=?', id);
      if (!a || a.status !== 'pending' || !a.doc) return { status: 'manual' };
      const note = (await json('airev:' + id)) || {};
      if (note.final) return { status: 'manual', reason: note.reason };
      // someone you rejected or removed before is never let back in automatically
      const removed = await q("SELECT 1 x FROM agent_apps WHERE uid=? AND id<>? AND (status='approved' OR (status='rejected' AND decided_by<>'auto-review')) UNION ALL SELECT 1 FROM admin_log WHERE action='revoke_agent' AND detail=? LIMIT 1", a.uid, id, a.email);
      let out;
      if (removed) out = { verdict: 'manual', reason: 'You rejected or removed this person before.' };
      else if (await q('SELECT 1 x FROM agent_apps WHERE doc_hash=? AND uid<>? LIMIT 1', a.doc_hash, a.uid)) out = { verdict: 'manual', reason: 'The same document file was used on another account.' };
      else if ((await q('SELECT COUNT(*) n FROM agent_apps WHERE uid=?', a.uid)).n > 4) out = { verdict: 'manual', reason: 'Several applications from this account already.' };
      else out = checkFile(a.doc, a.doc_mime);
      if (out.verdict === 'manual') { await setSet('airev:' + id, JSON.stringify({ ...note, final: true, reason: out.reason })); return { status: 'manual', reason: out.reason }; }
      const ok = out.verdict === 'approve', status = ok ? 'approved' : 'rejected';
      const done = await tx(async X => {
        if (!(await X.run("UPDATE agent_apps SET status=?,reason=?,decided_by='auto-review',upd=now() WHERE id=? AND status='pending'", status, ok ? '' : out.reason, id)).changes) return false;
        await X.run("UPDATE users SET agent_status=? WHERE id=? AND agent_status='pending'", status, a.uid); return true;
      });
      if (!done) return { status: 'manual' };
      await audit('system', ok ? 'auto_approve_agent' : 'auto_reject_agent', '#' + id + ' ' + a.email + ': ' + out.reason);
      const P = getPRO(); if (P) await P.onAgentDecision(a.uid, ok, out.reason);
      await alert('agent', (ok ? 'Agent approved automatically: ' : 'Agent application rejected automatically: ') + a.business, { title: ok ? 'Agent approved automatically' : 'Agent application rejected automatically', intro: (a.name || a.email) + (ok ? ' was approved by the automatic document check.' : ' was asked to upload a better document.'), lines: ['Business: ' + a.business, 'Email: ' + a.email, 'Result: ' + out.reason, ok ? 'Please open the ID under Agents & Invites. If it is wrong, remove agent access under Admin, Users.' : 'They can apply again straight away.'], hash: '/a/agents' });
      return { status, reason: out.reason };
    } finally { await freeLock(lock); }
  }
  async function sweepAgents(budgetMs = 25000) { // anything still waiting: a failed attempt, or applications sent before this was switched on
    let n = 0; if (!(await reviewOn())) return n;
    const t0 = Date.now();
    for (const a of await all("SELECT a.id,a.business FROM agent_apps a WHERE a.status='pending' AND a.doc IS NOT NULL AND a.at < now() - interval '2 minute' AND NOT EXISTS (SELECT 1 FROM settings s WHERE s.k='airev:'||a.id AND s.v LIKE '%\"final\":true%') ORDER BY a.id LIMIT 5")) {
      if (Date.now() - t0 > budgetMs) break;
      const r = await reviewAgent(a.id); if (r.status !== 'manual') n++;
    }
    return n;
  }

  /* ---------- 2. payments started but never completed ---------- */
  const sign = (uid, stamp) => crypto.createHmac('sha256', String(secret())).update('payf:' + uid + ':' + stamp).digest('hex').slice(0, 32);
  const fundedSince = async (uid, at) => !!(await q("SELECT 1 x FROM tx WHERE uid=? AND amt>0 AND status='credited' AND svc LIKE 'Wallet funding%' AND at >= ? LIMIT 1", uid, at));
  const waitingOnUs = async uid => !!(await q("SELECT 1 x FROM transfers WHERE uid=? AND status IN ('proof_uploaded','whatsapp_sent') UNION ALL SELECT 1 FROM pay WHERE uid=? AND status='review' LIMIT 1", uid, uid));
  async function followUps() {
    const out = { sent: 0 }, P = getPRO();
    if (!P || !P.mail.ready() || !(await cfg()).followup || !inMailHours(E)) return out;
    if (!(await getLock('payf-run'))) return out;
    const t0 = Date.now();
    try {
      // the newest unfinished attempt of each person, at least 2 hours and at most 30 days old
      const rows = await all(`SELECT * FROM (SELECT DISTINCT ON (x.uid) x.uid,x.ref,x.amt,x.at,x.kind,u.name,u.email FROM (
            SELECT uid,ref,amt,at,'card' AS kind FROM pay WHERE status='pending'
            UNION ALL SELECT uid,ref,amt,at,'bank' AS kind FROM transfers WHERE status IN ('awaiting_transfer','awaiting_proof','rejected','cancelled')) x
          JOIN users u ON u.id=x.uid
          WHERE u.active=1 AND COALESCE(u.agent_status,'')<>'staff' AND lower(u.email)<>? AND u.email NOT LIKE '%@deleted.invalid'
            AND x.at > now() - interval '30 day' AND x.at < now() - interval '2 hour'
            AND NOT EXISTS (SELECT 1 FROM settings s WHERE s.k='nomail:'||x.uid)
            AND NOT EXISTS (SELECT 1 FROM settings s WHERE s.k='payf:'||x.uid AND (s.v::jsonb->>'at')::bigint > ?)
          ORDER BY x.uid, x.at DESC) y
        WHERE NOT EXISTS (SELECT 1 FROM tx t WHERE t.uid=y.uid AND t.amt>0 AND t.status='credited' AND t.svc LIKE 'Wallet funding%' AND t.at >= y.at)
        ORDER BY y.at DESC LIMIT 60`, ADMIN || '-', Date.now() - 14 * 864e5);
      for (const r of rows) {
        if (out.sent >= 25 || Date.now() - t0 > 20000) break;
        try {
          if (r.kind === 'card' && E.PAYSTACK_SECRET && (await settle(r.ref)) === 'paid') continue; // they did pay: credit it, do not ask
          if ((await fundedSince(r.uid, r.at)) || (await waitingOnUs(r.uid))) continue;
          const stamp = Date.now(), link = site() + '/why?u=' + r.uid + '&s=' + stamp + '&t=' + sign(r.uid, stamp);
          const fund = site() + '/app#/deposit', un = site() + '/api/unsub?u=' + r.uid + '&t=' + P.unsubTok(r.uid);
          const first = esc(String(r.name || '').split(' ')[0] || 'there'), how = r.kind === 'card' ? 'online payment' : 'bank transfer';
          const m = P.mail.layout({ title: 'Did something stop your payment?', intro: 'Hello ' + first + ', you started a ' + how + ' of <b>' + esc(N0(r.amt)) + '</b> to your DEBONE wallet, but we have not received it.',
            lines: ['Could you tell us why? It takes one tap and helps us fix anything that went wrong.', 'Ready to finish? Open Fund Wallet: ' + esc(fund), 'If money has already left your account, tap the button below and choose that option. Please do not pay twice.'],
            button: { label: 'Tell us what happened', url: link }, note: 'You can also just reply to this email. <a href="' + esc(un) + '">Stop these reminders</a> (' + esc(un) + ').' });
          await setSet('payf:' + r.uid, JSON.stringify({ at: stamp, ref: r.ref, kind: r.kind, amt: r.amt }));
          const sent = await P.mail.send({ to: r.email, subject: 'Your ' + N0(r.amt) + ' wallet funding was not completed', html: m.html, text: m.text, ...(ADMIN ? { replyTo: ADMIN } : {}) });
          if (!sent.ok) { await run('DELETE FROM settings WHERE k=?', 'payf:' + r.uid); continue; }
          await P.notify(r.uid, 'nudge_payfollow', 'Your payment was not completed', 'Your ' + N0(r.amt) + ' ' + how + ' did not finish. Open Fund Wallet to try again.', '#/deposit');
          out.sent++;
        } catch (e) { console.error('payment follow-up', r.uid, e.message); }
      }
    } finally { await freeLock('payf-run'); }
    return out;
  }
  app.post('/api/payfollow/reason', limit('payreason', 20, 15 * 60e3), wrap(async (req, res) => {
    const uid = Number(req.body.u) || 0, stamp = Number(req.body.s) || 0, t = String(req.body.t || ''), good = sign(uid, stamp);
    const bad = () => res.json({ ok: false, msg: 'This link is not valid or has expired. Please contact support.' });
    if (!uid || t.length !== good.length || !crypto.timingSafeEqual(Buffer.from(t), Buffer.from(good)) || Date.now() - stamp > 30 * 864e5) return bad();
    const reason = String(req.body.reason || ''); if (!Object.prototype.hasOwnProperty.call(REASONS, reason)) return res.json({ ok: false, msg: 'Please choose one of the answers.' });
    const note = String(req.body.note || '').replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, 300);
    const u = await q('SELECT id,name,email,phone FROM users WHERE id=? AND active=1', uid); if (!u) return bad();
    const rec = (await json('payf:' + uid)) || { at: stamp };
    const changed = rec.reason !== reason || (rec.note || '') !== note;
    await setSet('payf:' + uid, JSON.stringify({ ...rec, reason, note, answered: Date.now() }));
    let msg = 'Thank you. Your answer has been sent to our team.';
    if (reason === 'debited') { // check with Paystack straight away
      let paid = false;
      if (E.PAYSTACK_SECRET) for (const p of await all("SELECT ref FROM pay WHERE uid=? AND status='pending' AND at > now() - interval '30 day' ORDER BY at DESC LIMIT 5", uid)) if ((await settle(p.ref)) === 'paid') paid = true;
      msg = paid ? 'Good news: we found your payment and your wallet has been credited.' : 'Thank you. We will check your payment. If you paid by bank transfer, open Fund Wallet and upload your receipt.';
    } else if (reason === 'later' || reason === 'changed') msg = 'Thank you for letting us know. Your account is ready whenever you need it.';
    if (changed && ['debited', 'problem', 'confused', 'other', 'cost'].includes(reason)) await alert('pay', 'Unfinished payment: ' + REASONS[reason], { title: 'A customer told you why they did not fund', intro: (u.name || u.email) + ': ' + REASONS[reason] + '.', lines: ['Email: ' + u.email + (u.phone ? ' · Phone: ' + u.phone : ''), rec.amt ? 'Amount: ' + N0(rec.amt) + (rec.ref ? ' · Reference: ' + rec.ref : '') : '', note ? 'Their note: ' + note : ''], hash: '/a/payments' });
    res.json({ ok: true, msg });
  }));

  /* ---------- 3. old answered tickets ---------- */
  async function closeTickets() {
    const P = getPRO(); if (!P || !(await cfg()).tickets || !inMailHours(E) || !(await P.ready())) return 0;
    const rows = (await run("UPDATE tickets SET status='closed', upd=now() WHERE id IN (SELECT id FROM tickets WHERE status='answered' AND upd < now() - interval '7 day' ORDER BY id LIMIT 20) RETURNING id,uid,subject")).rows;
    for (const t of rows) {
      await P.notify(t.uid, 'ticket', 'Ticket closed', t.subject, '#/support/' + t.id);
      await P.emailUser(t.uid, 'Your support ticket was closed', { title: 'We closed your ticket', intro: 'We have not heard from you for 7 days, so we closed the ticket "' + esc(t.subject) + '".', lines: ['If you still need help, reply to the ticket and it opens again.'], button: { label: 'Open the ticket', url: site() + '/app#/support/' + t.id } }).catch(() => {});
    }
    return rows.length;
  }

  /* ---------- 4. one summary a day of what still needs a person ---------- */
  async function digest() {
    const P = getPRO(); if (!P || !(await cfg()).digest || !inMailHours(E)) return false;
    const today = new Date(Date.now() + 3600e3).toISOString().slice(0, 10);
    if ((await getSet('digest_day')) === today) return false;
    const count = async s => { try { return Number((await q(s)).n) || 0; } catch { return 0; } };
    const items = [
      ['Bank transfers to approve', await count("SELECT COUNT(*) n FROM transfers WHERE status IN ('proof_uploaded','whatsapp_sent') AND upd < now() - interval '2 hour'")],
      ['Agent applications to review', await count("SELECT COUNT(*) n FROM agent_apps WHERE status='pending' AND at < now() - interval '2 hour'")],
      ['Orders held for review', await count("SELECT COUNT(*) n FROM reqs WHERE status='review'")],
      ['Card payments that did not match', await count("SELECT COUNT(*) n FROM pay WHERE status='review'")],
      ['Modification jobs open', await count("SELECT COUNT(*) n FROM manual_jobs WHERE status IN ('new','working')")],
      ['Accounts still suspended (check this is on purpose)', await count("SELECT COUNT(*) n FROM users WHERE active=0 AND email NOT LIKE 'deleted%'")],
      ['Support tickets waiting for a reply', await count("SELECT COUNT(*) n FROM tickets WHERE status='open'")],
    ].filter(x => x[1] > 0);
    if (!items.length) return false;
    await setSet('digest_day', today);
    await alert('digest', 'Waiting for you today: ' + items.reduce((n, x) => n + x[1], 0) + ' item(s)', { title: 'Your morning summary', intro: 'These are still waiting for you.', lines: items.map(x => x[0] + ': ' + x[1]) });
    return true;
  }

  async function runAll() {
    const out = {};
    for (const [k, f] of [['agentsReviewed', sweepAgents], ['followUps', async () => (await followUps()).sent], ['ticketsClosed', closeTickets], ['digest', digest]])
      try { out[k] = await f(); } catch (e) { console.error('auto', k, e.message); }
    return out;
  }

  /* ---------- admin: switches and the answers received ---------- */
  app.post('/api/admin/automation', adm, wrap(async (req, res) => {
    const b = req.body || {};
    if (b.save) {
      const next = await cfg(); for (const k of Object.keys(DEFAULTS)) if (typeof b.save[k] === 'boolean') next[k] = b.save[k];
      await setSet('auto_cfg', JSON.stringify(next)); await audit(req.user.email, 'automation', Object.entries(next).map(([k, v]) => k + ':' + (v ? 'on' : 'off')).join(' '));
    }
    const rows = await all("SELECT u.email,u.name,s.v FROM settings s JOIN users u ON s.k='payf:'||u.id ORDER BY (s.v::jsonb->>'at')::bigint DESC LIMIT 100");
    const followups = rows.map(r => { let v = {}; try { v = JSON.parse(r.v); } catch {} return { email: r.email, name: r.name, amt: v.amt, at: v.at, answer: v.reason ? REASONS[v.reason] : '', note: v.note || '' }; });
    res.json({ ok: true, cfg: await cfg(), mailOn: !!(getPRO() && getPRO().mail.ready()), followups });
  }));
  const reviewNotes = async () => Object.fromEntries((await all("SELECT k,v FROM settings WHERE k LIKE 'airev:%'")).map(r => { let v = {}; try { v = JSON.parse(r.v); } catch {} return [r.k.slice(6), v.final ? v.reason : '']; }));

  return { reviewAgent, reviewOn, reviewNotes, sweepAgents, followUps, run: runAll };
}
module.exports = mountAuto;
Object.assign(module.exports, { checkFile, inMailHours, automationCfg, REASONS });
