# CycleFlow ERP — Go-Live Checklist

Current state (19 Dec 2026): the app is already deployed on **Vercel** (Mumbai region, `bom1`) at
https://cycleflow-erp.vercel.app, with the database, logins and file storage on **Supabase**.
Every push to `main` on GitHub deploys to production automatically.

Work through the sections in order. Tick each box when done.

---

## 1. Fix the bugs that affect money or access (before real use)

- [ ] **Role checks on every page.** Staff and mechanics can open Balance Sheet, Trial Balance,
      Cash Book, Bank Reconciliation, Health Score, Activity Log, Coupons, Employee edit and others by
      typing the URL; the sidebar only hides the links. Add a role check to each page (see the bug list).
- [ ] **Reports that stop counting after 1,000 rows.** Balance Sheet, Trial Balance, Cash Book,
      Bank Reconciliation, Outstanding Dues and Loyalty load rows in a single request, and Supabase
      returns at most 1,000. Once the shop has a few hundred sales these totals become silently wrong.
      Use the existing `fetchAll` helper, or move the totals into a database function as P&L and GST already do.
- [ ] **Sales trend counts quotations as sales** on the Reports page.
- [ ] **Stock transfer is two separate steps.** If the second step fails, stock leaves one warehouse
      and never arrives at the other. Make it one database function.
- [ ] **Check that payments reach the books.** Confirm in Supabase that `record_sale_payment` and
      `record_purchase_payment` post a journal entry (Cash ↔ Receivable/Payable). If they don't,
      Cash Book and Balance Sheet will show dues as unpaid forever.
- [ ] Sentry error reports from logged-out pages are redirected to `/login` (add `/monitoring` to the
      middleware's always-accessible list).

## 2. Database (Supabase)

- [ ] **Put the database in version control.** Your tables, RLS policies and functions
      (`complete_sale`, `create_credit_note`, etc.) exist only inside Supabase. If the project is lost or
      broken, the app cannot be rebuilt. Run `supabase db dump --schema public > supabase/schema.sql`
      (Supabase CLI) and commit it; repeat after every database change.
- [ ] **Row Level Security is ON for every table** (Supabase → Table Editor: no table should show
      "RLS disabled"). Check every policy limits rows to the user's own `organization_id` via `org_members`.
- [ ] Run Supabase **Security Advisor** and **Performance Advisor** (Database → Advisors) and fix all
      errors.
- [ ] Supabase **plan**: the free plan pauses after a week without activity and has **no automatic
      database backups**. For a real business, upgrade to **Pro** (daily backups, no pausing). Then the
      `/api/keepalive` cron is optional.
- [ ] Storage buckets (`backups`, logos, purchase attachments) are **private**, except whatever must be
      public for logos on receipts.
- [ ] Make sure the Supabase project region is **Mumbai (ap-south-1)** to match Vercel `bom1`
      (otherwise every page is slower).
- [ ] Delete test shops, test invoices and test users created during development, or start a clean
      production project.

## 3. Logins and security

- [ ] Supabase → Authentication → **Attack Protection → enable CAPTCHA (Turnstile)** and paste the
      Turnstile **secret key**. The app sends the token, but Supabase only checks it if this is on.
- [ ] Authentication → **Email confirmation ON** ("Confirm email"). Otherwise anyone can sign up with
      someone else's email.
- [ ] Authentication → **URL Configuration**: set Site URL and add your final domain to Redirect URLs
      (password-reset emails use them).
- [ ] Set up a **custom SMTP** (e.g. Resend, Brevo, Amazon SES). Supabase's built-in email sends only a
      few emails per hour and often lands in spam, so password resets will fail.
- [ ] Minimum password length 8+ and leaked-password protection on (Authentication → Policies).
- [ ] Make sure only **you** are in the `platform_admins` table.
- [ ] **Rotate keys** if `.env.local` was ever shared, pasted or committed anywhere: Supabase service
      role key, Upstash token, `CRON_SECRET`.
- [ ] Turn on **2-factor login** for your GitHub, Vercel, Supabase, Upstash and Sentry accounts. Anyone
      who gets into one of those gets all your shop data.

## 4. Hosting (Vercel)

- [ ] **Plan:** Vercel's free *Hobby* plan is for non-commercial use only. A shop using it for its
      business needs **Pro** ($20/month).
- [ ] **Custom domain:** buy one (e.g. `cycleflow.in` or `yourshop.in`), then Vercel → Project →
      Settings → Domains → Add. Update the Supabase Site URL/Redirect URLs (section 3) to match.
- [ ] Environment variables in Vercel → Settings → Environment Variables (all present today):
      `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`,
      `NEXT_PUBLIC_SENTRY_DSN`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `UPSTASH_REDIS_REST_URL`,
      `UPSTASH_REDIS_REST_TOKEN`, `CRON_SECRET`. (`DATABASE_URL` is not used by the app; you can remove it.)
- [ ] Add `SENTRY_AUTH_TOKEN` so error reports show your real code instead of minified code.
- [ ] Check **Cron Jobs** (Vercel → Project → Settings → Cron Jobs) ran successfully: daily keepalive
      (09:00 IST) and daily auto-backup (02:30 IST).
- [ ] Turn on **Deployment Protection** for Preview deployments so preview links aren't public.

## 5. Monitoring

- [ ] In Sentry, set an alert to email you on new errors.
- [ ] Lower `tracesSampleRate` from `1` to about `0.1` in `src/instrumentation-client.ts` and the
      Sentry server/edge configs to stay inside Sentry's free quota.
- [ ] Set up a free uptime monitor (e.g. UptimeRobot, Better Stack) on your domain's `/login` page.

## 6. Data safety

- [ ] Turn on **Automatic backups** in Settings → Backup inside the app, and the next morning check a
      backup file appears.
- [ ] **Do a restore test once:** download a backup and open it in Excel; confirm products, customers,
      invoices are all there.
- [ ] Also download a weekly backup to your own computer or Google Drive.

## 7. Legal and tax (India)

- [ ] Shop GSTIN, address and state are filled in Settings; print a test **tax invoice** and check it
      against GST invoice rules (GSTIN, HSN codes, invoice number series, CGST/SGST split, place of supply).
- [ ] Check with your CA: invoice numbering should restart or be prefixed per financial year (April–March).
- [ ] Your Privacy Policy and Terms pages mention you store customer names and phone numbers (DPDP Act 2023).
- [ ] Ask your CA to review one month's GST report and the Tally export before you rely on them.

## 8. Final run-through (on the live site, with real-looking data)

- [ ] Sign up a new shop, finish onboarding, log out and log in again.
- [ ] Reset a password via email.
- [ ] Add products, scan a barcode, sell at POS (cash, UPI, split payment, part-paid), print A4 and
      thermal receipts, share on WhatsApp.
- [ ] Record a due payment; write off a balance; do a return/credit note.
- [ ] Create a PO, add the supplier bill, pay the supplier.
- [ ] Add a repair job with parts and print the repair invoice.
- [ ] Log in as a **staff** user and a **mechanic** user and confirm they can't see money reports,
      settings or employees.
- [ ] Check P&L, GST report, Balance Sheet and Cash Book totals match what you entered.
- [ ] Try it on the phone/tablet you'll actually use at the counter, and with your thermal printer.

## 9. Launch day

- [ ] Enter opening stock and customer opening dues.
- [ ] Keep paper bills ready for the first few days in case of internet problems.
- [ ] Watch Sentry and the in-app Feedback page daily for the first two weeks.
