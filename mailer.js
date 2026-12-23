/* Email sending for DEBONE Digital Hub.
   Works with Brevo (free plan, only needs a verified sender address) or Resend (needs your own domain).
   If neither key is set, nothing is sent and the site keeps working: every caller treats email as a bonus, never as a requirement.
   Set in Vercel:  BREVO_API_KEY  or  RESEND_API_KEY,  plus  MAIL_FROM  like   DEBONE Digital Hub <hello@yourdomain.com>
   For automated tests set MAIL_TRANSPORT=test: mails are kept in memory (mailer.outbox) instead of being sent. */
const outbox = [];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function create(E, record) {
  const provider = () => E.MAIL_TRANSPORT === 'test' ? 'test' : E.BREVO_API_KEY ? 'brevo' : E.RESEND_API_KEY ? 'resend' : '';
  const from = () => {
    const raw = String(E.MAIL_FROM || '').trim(), m = /^(.*)<([^>]+)>$/.exec(raw);
    return m ? { name: m[1].trim().replace(/^"|"$/g, '') || 'DEBONE Digital Hub', email: m[2].trim() } : { name: 'DEBONE Digital Hub', email: raw };
  };
  const ready = () => !!provider() && (provider() === 'test' || /^\S+@\S+\.\S+$/.test(from().email));

  async function send({ to, subject, html, text, replyTo, headers }) { // replyTo and headers are optional (used by the bulk invitations: reply address and unsubscribe header)
    to = String(to || '').trim().toLowerCase(); subject = String(subject || '').slice(0, 200);
    if (!/^\S+@\S+\.\S+$/.test(to) || /@deleted\.invalid$/.test(to)) return { ok: false, skipped: true };
    if (!ready()) return { ok: false, skipped: true };
    const p = provider(), f = from(); let err = '';
    try {
      if (p === 'test') { outbox.push({ to, subject, html, text, at: Date.now() }); }
      else if (p === 'brevo') {
        const r = await fetch((E.MAIL_API_BASE || 'https://api.brevo.com') + '/v3/smtp/email', { method: 'POST', headers: { 'api-key': E.BREVO_API_KEY.trim(), 'Content-Type': 'application/json', accept: 'application/json' },
          body: JSON.stringify({ sender: { name: f.name, email: f.email }, to: [{ email: to }], subject, htmlContent: html, textContent: text, ...(replyTo ? { replyTo: { email: replyTo } } : {}), ...(headers ? { headers } : {}) }), signal: AbortSignal.timeout(12000) });
        if (!r.ok) err = 'Brevo HTTP ' + r.status + ' ' + (await r.text().catch(() => '')).slice(0, 160);
      } else {
        const r = await fetch((E.MAIL_API_BASE || 'https://api.resend.com') + '/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + E.RESEND_API_KEY.trim(), 'Content-Type': 'application/json' },
          body: JSON.stringify({ from: f.name + ' <' + f.email + '>', to: [to], subject, html, text, ...(replyTo ? { reply_to: replyTo } : {}), ...(headers ? { headers } : {}) }), signal: AbortSignal.timeout(12000) });
        if (!r.ok) err = 'Resend HTTP ' + r.status + ' ' + (await r.text().catch(() => '')).slice(0, 160);
      }
    } catch (e) { err = String(e.message || e).slice(0, 200); }
    if (record) await record(to, subject, err ? 'failed' : 'sent', err).catch(() => {});
    return err ? { ok: false, err } : { ok: true };
  }

  /* one branded layout for every email */
  function layout({ title, intro, lines = [], button, note, footer }) { // footer (optional, plain text) replaces the default 'you have an account' footer, e.g. for first-contact invitations
    const base = (E.BASE_URL || '').replace(/\/$/, '');
    const body = [intro ? `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#2a2840">${intro}</p>` : '', ...lines.map(l => `<p style="margin:0 0 12px;font-size:15px;line-height:1.6;color:#2a2840">${l}</p>`)].join('');
    const btn = button ? `<p style="margin:22px 0"><a href="${esc(button.url)}" style="display:inline-block;background:#5b21b6;color:#fff;text-decoration:none;font-weight:700;padding:13px 26px;border-radius:12px;font-size:15px">${esc(button.label)}</a></p><p style="margin:0 0 12px;font-size:12.5px;color:#6b6885;word-break:break-all">If the button does not work, copy this link into your browser:<br>${esc(button.url)}</p>` : '';
    const html = `<!doctype html><html><body style="margin:0;background:#f4f2fb;padding:24px 12px;font-family:Arial,Helvetica,sans-serif"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center"><table role="presentation" width="100%" style="max-width:560px;background:#fff;border-radius:16px;overflow:hidden"><tr><td align="center" style="background:#fff;padding:18px 28px;border-bottom:4px solid #ffae00">${base ? `<img src="${esc(base)}/logo-email.png" width="180" alt="DEBONE Digital Hub" style="display:block;border:0">` : '<b style="color:#32006e;font-size:18px">DEBONE Digital Hub</b>'}</td></tr><tr><td style="padding:28px"><h1 style="margin:0 0 16px;font-size:21px;color:#16142a">${esc(title)}</h1>${body}${btn}${note ? `<p style="margin:16px 0 0;font-size:12.5px;color:#6b6885;line-height:1.5">${note}</p>` : ''}</td></tr><tr><td style="padding:16px 28px;background:#faf9fe;font-size:12px;color:#8b88a3;line-height:1.5">${footer ? footer : `You received this because of activity on your DEBONE Digital Hub account${base ? ' (' + esc(base.replace(/^https?:\/\//, '')) + ')' : ''}. We never ask for your password, wallet PIN or authenticator code by email.`}</td></tr></table></td></tr></table></body></html>`;
    const textBody = [intro, ...lines].filter(Boolean).map(x => String(x).replace(/<[^>]+>/g, '')).join('\n\n') + (button ? '\n\n' + button.label + ': ' + button.url : '') + (note ? '\n\n' + String(note).replace(/<[^>]+>/g, '') : '') + (footer ? '\n\n--\n' + String(footer).replace(/<[^>]+>/g, '') : '');
    return { html, text: title + '\n\n' + textBody };
  }
  return { send, layout, ready, provider, esc };
}
module.exports = { create, outbox, esc };
