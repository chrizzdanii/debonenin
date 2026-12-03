/* Email sending for DEBONE Digital Hub.
   Works with Brevo (free plan, only needs a verified sender address) or Resend (needs your own domain).
   If neither key is set, nothing is sent and the site keeps working: every caller treats email as a bonus, never as a requirement.
   Set in Vercel:  BREVO_API_KEY  or  RESEND_API_KEY,  plus  MAIL_FROM  like   DEBONE Digital Hub <hello@yourdomain.com>
   For automated tests set MAIL_TRANSPORT=test: mails are kept in memory (mailer.outbox) instead of being sent. */
const outbox = [];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* values pasted into Vercel sometimes carry quotes or spaces */
const clean = v => String(v || '').trim().replace(/^(["'])([\s\S]*)\1$/, '$2').trim();

/* a plain-language next step for the most common refusals (shown to the admin only) */
function hint(err) {
  if (/unrecogni[sz]ed IP|authori[sz]ed[_ ]ip/i.test(err)) return 'Brevo is blocking the server address. In Brevo open Security, Authorised IPs, and switch off blocking for API keys.';
  if (/HTTP 401/.test(err)) return 'The key was rejected. Use an API key (starts with xkeysib-), not an SMTP key, then redeploy.';
  if (/sender/i.test(err)) return 'The address in MAIL_FROM must be exactly a sender you verified.';
  if (/not (yet )?activated|permission_denied|HTTP 403/i.test(err)) return 'Your email account is not allowed to send yet. Ask the provider support to activate transactional email.';
  return '';
}

function create(E, record) {
  const provider = () => E.MAIL_TRANSPORT === 'test' ? 'test' : clean(E.BREVO_API_KEY) ? 'brevo' : clean(E.RESEND_API_KEY) ? 'resend' : '';
  const from = () => {
    const raw = clean(E.MAIL_FROM), m = /^(.*)<([^>]+)>$/.exec(raw);
    return m ? { name: m[1].trim().replace(/^"|"$/g, '') || 'DEBONE Digital Hub', email: m[2].trim() } : { name: 'DEBONE Digital Hub', email: raw };
  };
  const ready = () => !!provider() && (provider() === 'test' || /^\S+@\S+\.\S+$/.test(from().email));

  async function send({ to, subject, html, text }) {
    to = String(to || '').trim().toLowerCase(); subject = String(subject || '').slice(0, 200);
    if (!/^\S+@\S+\.\S+$/.test(to) || /@deleted\.invalid$/.test(to)) return { ok: false, skipped: true };
    if (!ready()) return { ok: false, skipped: true };
    const p = provider(), f = from(); let err = '';
    try {
      if (p === 'test') { outbox.push({ to, subject, html, text, at: Date.now() }); }
      else if (p === 'brevo') {
        const r = await fetch((E.MAIL_API_BASE || 'https://api.brevo.com') + '/v3/smtp/email', { method: 'POST', headers: { 'api-key': clean(E.BREVO_API_KEY), 'Content-Type': 'application/json', accept: 'application/json' },
          body: JSON.stringify({ sender: { name: f.name, email: f.email }, to: [{ email: to }], subject, htmlContent: html, textContent: text }), signal: AbortSignal.timeout(12000) });
        if (!r.ok) err = 'Brevo HTTP ' + r.status + ' ' + (await r.text().catch(() => '')).slice(0, 160);
      } else {
        const r = await fetch((E.MAIL_API_BASE || 'https://api.resend.com') + '/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + clean(E.RESEND_API_KEY), 'Content-Type': 'application/json' },
          body: JSON.stringify({ from: f.name + ' <' + f.email + '>', to: [to], subject, html, text }), signal: AbortSignal.timeout(12000) });
        if (!r.ok) err = 'Resend HTTP ' + r.status + ' ' + (await r.text().catch(() => '')).slice(0, 160);
      }
    } catch (e) { err = String(e.message || e).slice(0, 200); }
    if (err) console.error('email failed:', err, hint(err)); // visible in Vercel Logs
    if (record) await record(to, subject, err ? 'failed' : 'sent', err).catch(() => {});
    return err ? { ok: false, err } : { ok: true };
  }

  /* one branded layout for every email */
  function layout({ title, intro, lines = [], button, note }) {
    const base = (E.BASE_URL || '').replace(/\/$/, '');
    const body = [intro ? `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#2a2840">${intro}</p>` : '', ...lines.map(l => `<p style="margin:0 0 12px;font-size:15px;line-height:1.6;color:#2a2840">${l}</p>`)].join('');
    const btn = button ? `<p style="margin:22px 0"><a href="${esc(button.url)}" style="display:inline-block;background:#5b21b6;color:#fff;text-decoration:none;font-weight:700;padding:13px 26px;border-radius:12px;font-size:15px">${esc(button.label)}</a></p><p style="margin:0 0 12px;font-size:12.5px;color:#6b6885;word-break:break-all">If the button does not work, copy this link into your browser:<br>${esc(button.url)}</p>` : '';
    const html = `<!doctype html><html><body style="margin:0;background:#f4f2fb;padding:24px 12px;font-family:Arial,Helvetica,sans-serif"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center"><table role="presentation" width="100%" style="max-width:560px;background:#fff;border-radius:16px;overflow:hidden"><tr><td style="background:#5b21b6;padding:20px 28px;color:#fff;font-size:18px;font-weight:800">DEBONE <span style="font-weight:400;opacity:.85">Digital Hub</span></td></tr><tr><td style="padding:28px"><h1 style="margin:0 0 16px;font-size:21px;color:#16142a">${esc(title)}</h1>${body}${btn}${note ? `<p style="margin:16px 0 0;font-size:12.5px;color:#6b6885;line-height:1.5">${note}</p>` : ''}</td></tr><tr><td style="padding:16px 28px;background:#faf9fe;font-size:12px;color:#8b88a3;line-height:1.5">You received this because of activity on your DEBONE Digital Hub account${base ? ' (' + esc(base.replace(/^https?:\/\//, '')) + ')' : ''}. We never ask for your password, wallet PIN or authenticator code by email.</td></tr></table></td></tr></table></body></html>`;
    const textBody = [intro, ...lines].filter(Boolean).map(x => String(x).replace(/<[^>]+>/g, '')).join('\n\n') + (button ? '\n\n' + button.label + ': ' + button.url : '') + (note ? '\n\n' + String(note).replace(/<[^>]+>/g, '') : '');
    return { html, text: title + '\n\n' + textBody };
  }
  return { send, layout, ready, provider, esc };
}
module.exports = { create, outbox, esc, hint };
