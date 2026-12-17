# Launch checklist (things only the owner can do)

The code cannot do these for you. Tick each one before you promote the site.

## Legal and compliance
- [ ] Have a Nigerian lawyer read `public/terms.html` and `public/privacy.html` (also the Terms in the app). They are plain-language drafts, not legal advice.
- [ ] Ask the lawyer whether holding customer money in a wallet and letting users send it to each other needs a licence or a partner (CBN rules). Some businesses keep the money with a licensed partner instead.
- [ ] Ask about registering as a data controller with the Nigeria Data Protection Commission (NDPC) and about the NIN/BVN rules from NIMC and the CBN.
- [ ] Add your real business name, address, phone and support email to the Contact page.

## Secrets and settings (Vercel environment variables)
- [ ] `ADMIN_EMAIL` set, and you registered that account first with a long, unique password. Turn on two-step login and save the recovery codes.
- [ ] `BASE_URL` set to your real domain (reset and verification links use it).
- [ ] `CRON_SECRET` set (protects the scheduled jobs).
- [ ] Mail key set (`BREVO_API_KEY` or `RESEND_API_KEY`) and `MAIL_FROM`; send yourself a test by registering a new account. Without it you get NO approval emails. Optional `ALERT_EMAIL` for a second address. Check Gmail's Spam folder once and mark the alerts "Not spam".
- [ ] Paystack live keys set; webhook URL added in the Paystack dashboard.

## Database
- [ ] Run these in Supabase SQL editor, in order, once: `5-wallet-transfers.sql`, `6-recovery-codes.sql`, `7-order-safety-and-disputes.sql`, `8-last-active.sql`, `10-activity-funnel.sql`, `11-voice-misses.sql`.
- [ ] Turn on daily backups (Supabase paid plan) or schedule an export. Do one test restore into a scratch project.

## Domain and email
- [ ] Custom domain connected to Vercel with HTTPS. A `.vercel.app` address is slow or blocked on some Nigerian networks, so this matters. Then run `node scripts/set-domain.js https://yourdomain.com`, then `npm run stamp`, set `BASE_URL`, redeploy.
- [ ] Before EVERY deploy run `npm run stamp` (it versions the cached script and style files; `npm test` fails if you forget).
- [ ] Email provider domain verified: add the SPF and DKIM records it gives you, plus a DMARC record, so your mails reach inboxes.

## Monitoring
- [ ] Free uptime monitor (UptimeRobot or similar) on `/health`.
- [ ] Error alerts: set the admin alert email in the admin settings.

## Before going wide
- [ ] Test with a small real payment, a real order, a transfer between two of your own accounts and a reversal.
- [ ] Test on a cheap Android phone on mobile data.
- [ ] Keep a staging copy (second Vercel project and Supabase project) for trying changes.
