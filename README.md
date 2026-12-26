# DEBONE Digital Hub (Vercel + Supabase edition)

NIN, BVN, CAC, TIN, ID, vehicle and bank verifications, IPE clearance, NIN validation and personalisation.
Wallet funding by Paystack and by bank transfer with receipt approval. Admin tools, two-step login with recovery codes, Send Money between users (transfer PIN, limits, block, reverse).

**To put it live, follow `DEPLOY-GUIDE.md` step by step.**

## What is in this folder
| Path | Purpose |
|---|---|
| `server.js` | The whole backend (Express). Runs on Vercel as a serverless function, or on your computer with `npm start`. |
| `api/index.js` | Vercel entry point (just loads `server.js`). |
| `public/` | The website pages (served by Vercel's network). |
| `supabase/1-schema.sql` | Creates the tables and turns on Row Level Security. |
| `supabase/2-app-user.sql` | Creates the restricted `dv_app` database user the site uses. |
| `scripts/migrate.js` | Runs the SQL files from your computer (optional). |
| `scripts/import-sqlite.js` | One-time copy of an old `data.db` into Supabase. |
| `vercel.json` | Vercel settings: routing, security headers, region, daily job. |
| `tests/` | 91 automated tests (need a Postgres, see below). |

## Run on your own computer
1. Node 22, then `npm install`.
2. Copy `.env.example` to `.env`; set at least `DATABASE_URL` (a Supabase project, or a local Postgres where you ran the two SQL files), `ADMIN_EMAIL`, `VP_API_KEY`, `BASE_URL=http://localhost:3000`.
3. `npm start`, open http://localhost:3000.

## Run the tests
The tests create throw-away databases, so they need a Postgres account that may create databases (a local Postgres, not your live Supabase):
```
set TEST_DATABASE_URL=postgres://postgres:yourpassword@localhost:5432/postgres
npm test
```
Without `TEST_DATABASE_URL` the database tests are skipped. The tests run the website as the restricted `dv_app` user, exactly as in production, and cover: money safety and refunds, Paystack crediting, provider reply formats, bank-transfer approval, cross-site blocking, two-step login (including reused codes), signing out other devices, shared rate limits across servers, protected cron endpoint, receipt limits, and the database's own Row Level Security.

## Agent and individual pricing, registration controls (version 5)
- Registration needs a mobile number (unique). Modes: open / invite only / closed, set by the admin. A hidden field traps simple bots.
- Every service is open to everyone. Verified agents pay the **agent price**; unverified individuals pay a higher **individual price**. Both are set per service in Admin -> Set Prices (individual price 0 = automatic and tiered: agent price up to N300 -> x1.8, N301-N1,500 -> x1.5, above N1,500 -> x1.4; rounded up to the next N50). Charging is decided in `server.js`, never in the browser.
- An optional "Agents only" switch per service can still lock a single service completely.
- Users apply under *Agent Verification* (business details + ID document, stored in the database, visible only to the admin). The admin approves or rejects under *Agents & Invites*.

## Key differences from the old SQLite version
- Database is Supabase Postgres (the old file `data.db` cannot work on Vercel). Use `npm run import` once to copy old data.
- Rate limits, request locks and sessions live in the database, because Vercel runs many copies of the server.
- Background jobs are triggered from outside (Supabase pg_cron, cron-job.org or Vercel Cron) via `/api/cron/jobs`, protected by `CRON_SECRET`.
- Receipt photos limited to 2.5 MB (Vercel's request limit is 4.5 MB).
- New: admin two-step login, per-account login limits, same-origin check, sessions revoked on password change/suspension.

## Guide Centre, Take a Tour and My Results (version 6)
- `public/guide-content.js` holds the guide text for everyone (start, why DEBONE, customers, agents). Edit it to change the guide; the web page, the read-aloud voice and the PDF all come from it, and the price tables inside are built live from the site's real prices.
- `guide-admin.js` holds the admin chapters. It sits OUTSIDE `public/` on purpose and is sent only to the signed-in admin (`POST /api/guide/admin`).
- `public/guide.js` is the Guide page, search, read-aloud (browser speech, no outside service), the built-in PDF writer and the My Results page. `public/tour.js` is the guided tour (customer and admin versions).
- My Results: `POST /api/results/list|get|delete`. A customer sees only their own results with outcome `success` or `completed`, from the last 30 days. Opening or downloading never calls the provider and never touches the wallet. Results marked `needs review` stay admin-only.
- No database change is needed for version 6.



## v7: assistant (chatbot), smarter guide search, market-checked prices
- **Assistant:** a chat window on every page (even before sign-in). Files: `public/chat-engine.js` (search brain), `public/chat.js` (window + live prices/balance/status), `public/guide-qa.js` (ready answers; admin answers live in `guide-admin.js`). It reads the whole guide too, so anything written in the guide is answerable. Nothing is sent to a server; no AI service or API key is needed. To teach it something new: add a line to `GUIDE_QA`, or add text to the guide.
- **Guide search:** ranked, forgives spelling mistakes, highlights matches, and has an "Ask the assistant" button.
- **Prices:** automatic individual tiers are now x1.8 (agent price up to N300), x1.5 (N301 to N1,500), x1.4 (above). Migration `ind_price_v3` moves only untouched automatic prices; prices an admin typed are never changed.
- Tests: `tests/chat.test.js` checks 97 real questions, every ready answer, every chapter title and every quick-fix row.


## Data, TV, electricity and exam pins (EasyAccess)

Customers buy data, cable TV, electricity tokens and exam pins from their wallet. The code is in `easyaccess.js` (server) and `public/vtu.js` (pages).

| Variable | Needed | What it does |
|---|---|---|
| `EA_API_KEY` | yes | Your EasyAccess token. Without it the pages open but every order says "temporarily unavailable" and the admin overview shows a warning. |
| `EA_WEBHOOK_KEY` | recommended | Secret added to the webhook URL as `?key=`. |
| `EA_EXTRA_DISCOS` | for more electricity companies | The documentation lists only EKEDC=1, IKEDC=2, PHEDC=3 and KEDCO=4 (then "etc."). Add the others from EasyAccess's Plan IDs page, e.g. `5:BEDC - Benin,6:AEDC - Abuja`. |
| `EA_MODE` | optional | `test` uses EasyAccess's test endpoints (no real orders). Default is live. |
| `EA_PRICE_GUARD` | optional | `0` stops sending `max_amount_payable`. Leave it on unless EasyAccess rejects normal orders for that reason. |

**Prices:** open **Admin → Data & Bills Pricing**. Provider cost comes from EasyAccess; you set your profit (percent + fixed naira) for agents and for customers. The defaults are only a starting point, so review them before going live.

**Safety rules built in:** the card or meter is verified before any money is taken; a clear failure refunds at once; a timeout or server error is *not* treated as failure (the order is held under Agency Requests so nobody gets free data); the webhook is never trusted without asking EasyAccess what really happened.

Tests: `tests/vtu.test.js` (needs `TEST_DATABASE_URL`, like the others).

## Bulk agent invitations (upload a list, every business gets its own link by email)
- Admin -> Agents & Invites -> *Bulk agent invitations*. Upload an `.xlsx` or `.csv` with the headings **Business Name** and **Email Address** (other headings and column orders are understood too, up to 500 rows per upload).
- **Check list** shows every row and the reason any row will be skipped (invalid or mistyped email such as `gmial.com`, repeated in the file, already has a DEBONE account, already has an open invitation, or unsubscribed). **Nothing is sent at this step.** **Send me a test email** sends you the real invitation with a dummy link.
- **Send** creates one link per business (192-bit random, tied to that email, one use, expires after the days you choose) and emails it straight away, a dozen at a time, with a progress bar. If you close the page, the batch shows under *Earlier batches* with a **Continue** button.
- The link only works for the email it was sent to: registering with another address is refused ("this invitation was made for ab***@gmail.com") and does not use the link up. The registration page shows the email already filled in and locked.
- Per business you can see: email sent / failed (with the provider's reason) / registered / expired / cancelled. Buttons: **Resend** (renews the expiry), **Cancel**, **Retry the ones that failed**, **Remind those who have not registered**, **Download report** (CSV).
- Temporary email errors are retried automatically (up to 3 tries); a refused address fails at once and is shown in red.
- Every invitation carries an **Unsubscribe** link (and a `List-Unsubscribe` header). Pressing it cancels that invitation and remembers the address so a later upload skips it. Replies to an invitation go to `ADMIN_EMAIL`.
- Needs **`supabase/9-bulk-agent-invites.sql`** run once in the Supabase SQL editor (safe to run twice). Until then the site works normally and this card tells you what to run. Needs an email service (`BREVO_API_KEY` or `RESEND_API_KEY` plus `MAIL_FROM`, see below). Brevo's free plan allows about 300 emails a day.
- Every batch is written to the audit log. Tests: `tests/bulk-parse.test.js`, `tests/bulk-invites.test.js`, `tests/bulk-off.test.js`.

## Agent registration links (one person, one use)
- Admin -> Agents & Invites -> *Agent registration links*: type the agent's name, press Generate link, then copy it or send it on WhatsApp.
- Whoever registers with the link becomes a verified agent at once. The link is used up in the same step that creates the account, so it can never work twice, even if two people open it at the same moment. Links can be cancelled before use and expire after the number of days you choose (default 7).
- A valid link also works when registration is set to "Invite only" or "Closed". A link that is used, expired or cancelled registers nobody (not even as a normal customer).
- **Existing database?** Run `supabase/3-agent-links.sql` once in the Supabase SQL editor, then restart. A new database gets the table from `1-schema.sql`. Until then the site runs normally and the admin page tells you what to run.

## Bank transfer receipts and admin wallet funding
- Customers can upload the receipt or send it on WhatsApp (needs your WhatsApp number in Admin -> Support Settings). Admin -> Bank Transfers shows both kinds; approving credits the wallet once.
- Admin -> Fund Wallet: search an agent or customer by name, email or phone, enter an amount and a note, confirm. It cannot credit twice and cannot fund your own wallet.

## Super admin and staff (workers)
- **Super admin** = the one account whose email is `ADMIN_EMAIL`. It is the only account that can open any admin page, set prices, fund wallets, approve transfers or make links. Nobody else can ever become super admin from inside the site. **Do not give this login to anyone.** Turn on two-step login for it under Profile Settings.
- **Staff** = your workers. Give each worker their own account, then in Admin -> Users press **Make staff**. A staff account pays the **staff price**: the exact provider price unless you set one in Admin -> Set Prices (Staff price column) or Data & Bills Pricing (Staff profit boxes; empty = same as agents). It sees no admin page and cannot change prices, wallets, transfers, users or settings. Fund their wallet from Admin -> Fund Wallet. Press **Remove staff** to turn the account back into a normal customer, or **Suspend** to lock it.

## v8: Send Money, transfer PIN, recovery codes, admin controls
- **Send Money** (`wallet-transfer.js`, `public/send.js`): user-to-user wallet transfers by email or phone. Free, instant, idempotent, rate limited, ledger-safe (both wallets move in one database transaction, rows locked in id order). Settings (Admin -> User Transfers): on/off, most per transfer, daily limit, lower daily limit for accounts younger than 7 days, whether staff may send.
- **Transfer PIN:** `user_pin` (bcrypt hash). When a PIN is set it replaces the password to confirm a send; the authenticator code is still needed when two-step login is on. 5 wrong tries lock sending for 15 minutes.
- **Admin controls:** Reverse a transfer (once, only while the receiver still holds the money, written to the audit log), Block sending per user (`p2p_blocked`), Reset 2-step for a user who lost their phone.
- **Recovery codes** (`supabase/6-recovery-codes.sql`): 8 one-time codes at two-step setup, stored hashed, accepted at sign-in and when turning two-step off, regenerated from Security & Account.
- **SQL to run once in Supabase:** `supabase/5-wallet-transfers.sql`, `supabase/6-recovery-codes.sql`, `supabase/7-order-safety-and-disputes.sql` `supabase/8-last-active.sql` and `supabase/10-activity-funnel.sql` and `supabase/11-voice-misses.sql`. All are safe to run again. Until they are run, the site works and these features show a friendly "being set up" message.
- **Help content updated:** user guide chapters (Send Money, Security & Account, Data & Bills), admin chapters (Users, User Transfers), assistant answers, tour steps, landing page, FAQ and Terms & Privacy. `tests/chat.test.js` checks the new questions.

## Anti-abuse notes
- Referral bonus is paid only when the invited person's first completed order is at least the minimum (default 300, setting `referral_min`), and one inviter can earn at most 20 bonuses in 30 days.
- Password-reset emails are limited per address and IP, plus a higher cap per address.

## Public pages
`/terms`, `/privacy`, `/contact`, `/about` are standalone, searchable pages (also in the sitemap and every footer). See `LAUNCH-CHECKLIST.md` for what you must do yourself.

## Email alerts
The site emails the admin straight away when something waits for approval: new agent application, bank-transfer receipt uploaded, Paystack payment that did not match, order held for manual review, new support ticket, and site errors. Customers are emailed when their application or payment proof is received, when a proof is rejected, after a transfer is sent or received, and when two-step login, recovery codes or the transfer PIN change.
Set `ADMIN_EMAIL` to your Gmail (the admin account) and a mail key (`BREVO_API_KEY` or `RESEND_API_KEY` plus `MAIL_FROM`). Optional: `ALERT_EMAIL` adds more alert addresses, separated by commas. Without a mail key the alerts still appear inside the admin bell.

### Reminder emails for accounts that are not being used
Sent by the scheduled job (`/api/cron/jobs`, so keep your cron running), checked at most every 6 hours, at most 40 emails per run, one reminder per person at a time and at least 7 days apart:
- email not confirmed after 2 days: "Please confirm your email"
- never funded: after 3 days (wallet is ready), 14 days (need help?) and 45 days (account is waiting)
- funded but no activity: after 30 days and 90 days ("we miss you", mentions the balance)
Every reminder has a "Stop these reminders" link (works without signing in). Important emails about payments and security are always sent. The admin and staff accounts never get reminders.
Also emailed now: suspended / reactivated account, two-step login turned off, recovery code used at sign-in, transfer reversed (both people), low wallet balance, and "your result is ready" when a slow order finishes.

## Admin operations (new)
- **Stuck Orders** (`supabase/7-...`): every paid order records a hold that closes when the order gets a final answer. Holds still open after 3 minutes appear for Refund or Delivered. Safe against double clicks and keeps the wallet ledger balanced.
- **Transfer Reports**: senders report a transfer, receivers answer, admin reverses or keeps (with a reason). Receipts can be printed or saved as PDF.
- **Sales Report**, **Audit Log** and **CSV exports** (transactions, users, user transfers, audit). Exports neutralise spreadsheet formulas and never include password hashes.
- **Sign-up Funnel and last page** (`supabase/10-activity-funnel.sql`, `funnel.js`, `public/funnel.js`): admin page showing how many new customers confirm email, open Fund Wallet, start a payment, fund and order, where non-funders stopped, and a per-customer list of pages opened (kept 60 days, admins not tracked). Customers with no funding see an "Add money to get started" card on the dashboard.
- **Bank transfer switch** (`/api/admin/banktransfer`, Admin > Bank Transfers): when off, Fund Wallet shows amount + "Continue to pay" only and never names Paystack in the app. Both methods cannot be off together. Admin gets an email on every successful Paystack payment (`settle()` in server.js).
- **Assistant (chatbot) voice and spelling help** (`public/chat.js`, `public/chat-engine.js`): a mic button in the chat lets customers ask by voice; the answer is read back in the woman's voice. The engine fixes misspellings (it says "I read walet as wallet"), ignores word order and pidgin filler, and gives a clearly marked best guess when unsure. It answers only from the guide and live data (prices, balance), so for a new topic add a question to `public/guide-qa.js`.
- **Voice and smart finder** (`public/voice.js`, `supabase/11-voice-misses.sql`): mic button in the top bar and a "Struggling to find something?" card on the dashboard. The customer says or types what they want (any word order, spelling slips allowed) and the matching page opens. It only navigates, replies in the best woman's voice the device has, and works typed-only where voice is unsupported. Phrases that matched nothing are listed (no names) on the Sign-up Funnel page. Add everyday words per page in the `WORDS` list at the top of `voice.js`.
- **Last active** (`supabase/8-last-active.sql`): last login and last activity per customer, written at most once every 5 minutes per person.
- **Sign-up email alert** to the admin, switchable under Settings.

## Speed on weak networks
- Scripts and styles carry `?v=<hash>` and are cached for a year, so repeat visits open almost instantly. Run `npm run stamp` before every deploy (`npm test` checks it).
- Web fonts load after the page is shown, so a slow font server cannot blank the page. If the first request is stuck, the app shows a "Slow connection" card with a Try again button.
- `node scripts/set-domain.js https://yourdomain.com` moves every page, the sitemap and robots.txt to your own domain.


## NIN modification services done by hand (manual.js)
Run `supabase/12-manual-jobs.sql` once. Customers request NIN modification, attestation, DOB above 5 years, IPE modification clearance, self-service and delinked modification; the price is taken from the wallet, you get an email and in-app alert, and you finish each job under Admin -> Modification Jobs (Mark completed, or Cannot complete to refund). Prices per role, on/off switches and a waiting-time note are under Modification Jobs -> Prices & settings. NIMC logins and certificate files are deleted when a job is finished.

## Enrolment booking, bulk upload, automatic checking, downloads

- **NIN enrolment booking** (`booking.js`, `public/booking.js`): run `supabase/13-enrol-bookings.sql` once. Customers and agents book an office visit (date and time slot with limited places) or home service (the page opens WhatsApp with the details typed). Admin: **Enrolment Bookings** (confirm, complete, cancel, no-show, settings, CSV download). Set your office address, open days and people per slot there; the WhatsApp number is the one in Settings. The day-before reminder is sent by `/api/cron/jobs`. Public SEO pages: `nin-enrollment-booking`, `home-service-nin-enrollment`, `nin-enrollment-office-appointment`, `nin-enrollment-requirements`, `bulk-nin-validation-excel-upload`.
- **Bulk upload** (`bulk-run.js`, `public/bulkup.js`): customers and agents download a simple Excel template per service, upload it, see every row checked (nothing charged), then submit. Rows run through the same `runService` as the normal form, so price, locks and automatic refunds are identical. Up to 100 rows per file.
- **Automatic checking of requests**: pending requests are re-checked about every 30 minutes (`REQ_AUTO_MINUTES`, 5 to 720) by `/api/cron/jobs` and also whenever someone opens My Requests or the admin requests list, so it works even if your cron only runs once a day. For a steady 30-minute rhythm add a free cron-job.org job calling `/api/cron/jobs` every 30 minutes with `Authorization: Bearer CRON_SECRET`.
- **Admin downloads** (`exports.js`, `docs.js`): Set Prices has the price list for agents or customers as Word, PDF or Excel; Sign-up Funnel has the customer activity report (last page, funding, spending, stage and suggested follow-up) as Excel or CSV. Files are made on request and never stored.
- **Voice assistant**: when several services match, it reads their names aloud, listens again and opens the one the customer names (or "first", "second", "last").

## Bulk upload safety, role guides, customer details
- Every bulk row is recorded for 2 days, so a retry after a dropped connection never charges twice; the same person sent again within 24 hours is skipped unless the box is ticked. No new SQL is needed.
- If the provider does not answer (timeout or broken reply), IPE / validation / personalisation / BVN retrieval money is **held**: see Admin -> Agency Requests (Refund or Mark delivered). Instant slips and look-ups are refunded and written to the Audit Log so you can check your provider dashboard.
- Guides: customers use `public/guide-content.js`; agent and staff chapters are in `guide-roles.js` (server only). Each user has **My Price List** (PDF / Word / Excel) with only their own prices.
- Admin -> Users -> name or **View details** shows one customer's profile, money and orders. Each viewing is written to the Audit Log.

## Automation (auto.js)
Switches and the answers customers send are under **Admin -> Agents & Invites -> Automation**. No new SQL is needed.

| Variable | Needed | What it does |
|---|---|---|
| `MAIL_HOURS` | optional | Hours (Nigeria time, Monday to Saturday) for emails that are not urgent. Default `9-18`; `any` removes the limit. |

- **Agent review:** instant, no key and no cost. It checks the file is a real, large enough picture or PDF, not used by another account, and that you have not rejected or removed the person before. It does not read the document, so open new agents' IDs from the alert email.
- **Unfinished payments:** 2 hours or more after the attempt, at most once every 14 days, Paystack is checked first. Answers appear in the panel.
- **Also automatic:** office bookings are confirmed, answered tickets close after 7 days, and you get one daily summary.
- **Bank transfer receipts are still approved by you**, because a picture of a receipt can be faked.
- `vercel.json` now runs the job twice a day (4am and 10am Nigeria time). For quicker emails use the 5-minute cron in the deploy guide.
