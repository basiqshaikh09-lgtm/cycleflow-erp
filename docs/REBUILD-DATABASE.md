# Rebuild CycleFlow if Supabase is lost (or make a test copy)

You need: this project folder, and the backup files saved on your computer.
Never do this on the live project.

1. Supabase: create a new project. Region: Mumbai (ap-south-1).
2. SQL Editor: run these files from the `sql` folder, one at a time, in this order.
   1. `00-rebuild-base.sql`
   2. `2026-12-17-cost-of-goods.sql`
   3. `2026-12-17-state-names.sql`
   4. `2026-12-17-purchase-returns.sql`
   5. `2026-12-21-report-totals.sql`
   6. `2026-12-22-close-direct-writes.sql`
   7. `2026-12-22-tally-old-bills.sql`
   8. `2026-12-22-expenses-one-step.sql`
   9. `2026-12-23-shop-logos.sql`
   10. `2026-12-23-cash-and-bank.sql`
   11. `2026-12-24-salaries-attendance.sql`
   12. `2026-12-24-expenses-private.sql`
   13. `2026-12-24-employee-limits.sql`
   14. `2026-12-24-cancel-employee-payment.sql`
   15. `2026-12-24-repair-discount.sql`
   16. `2026-12-24-opening-balances.sql`
   17. `2026-12-24-safety-and-stock-loss.sql`
   18. `2026-12-24-restore-backup.sql`
   19. `2026-12-24-bill-photos.sql`
   20. `2026-12-25-history-and-month-lock.sql`
   21. `2026-12-26-upi-qr.sql`
   22. `2026-12-27-counter-screen.sql`
   23. `2026-12-28-cash-count.sql`
   24. `2026-12-29-speed.sql`
   25. `2026-12-30-offline-bills.sql`
   26. `2026-12-31-edit-bill.sql`
   27. `2027-01-01-revenue.sql`
   28. `2027-01-02-stock-transfer.sql`

   Do not run `2026-12-09-*`, `2026-12-14-barcodes`, `2026-12-21-fix-old-entries` or
   `2026-12-23-move-old-bank-payments`: they are already part of file 1, or only for old data.
3. Storage: nothing to do. The files above create the three file buckets and their rules.
4. SQL Editor: run `sql/check-security.sql`. Every line should say OK.
5. Authentication: set the site address, minimum password length 8, and Turnstile (secret key).
6. Vercel: put the new project's address, publishable key and secret key in the
   environment variables, then redeploy. Do the same in `.env.local`.
7. Sign up again, create a shop, then Settings -> Backup -> Restore from a backup file.
   Each shop owner does this with their own file.

Tested on 24 Dec 2026 in a practice database (steps 2, 4 and 7). Not yet tried on a real new Supabase project.
