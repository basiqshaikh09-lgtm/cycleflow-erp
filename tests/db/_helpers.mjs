// Shared helpers: a practice database with the live schema and every SQL file, in order.
import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url));
export const SQL = path.join(HERE, "../../sql/");
export const FILES = ["2026-12-17-cost-of-goods.sql", "2026-12-17-state-names.sql", "2026-12-17-purchase-returns.sql", "2026-12-21-report-totals.sql", "2026-12-22-close-direct-writes.sql", "2026-12-22-tally-old-bills.sql", "2026-12-22-expenses-one-step.sql", "2026-12-23-cash-and-bank.sql", "2026-12-24-salaries-attendance.sql", "2026-12-24-expenses-private.sql", "2026-12-24-employee-limits.sql", "2026-12-24-cancel-employee-payment.sql", "2026-12-24-repair-discount.sql", "2026-12-24-opening-balances.sql", "2026-12-24-safety-and-stock-loss.sql", "2026-12-24-restore-backup.sql", "2026-12-25-history-and-month-lock.sql", "2026-12-26-upi-qr.sql", "2026-12-27-counter-screen.sql", "2026-12-28-cash-count.sql", "2026-12-29-speed.sql", "2026-12-30-offline-bills.sql", "2026-12-31-edit-bill.sql", "2027-01-01-revenue.sql", "2027-01-02-stock-transfer.sql"];
export async function setup(files = FILES) {
  const db = new PGlite();
  let pass = 0, fail = 0;
  const t = { db };
  t.run = (f) => db.exec(fs.readFileSync(SQL + f, "utf8"));
  t.q = async (s, p) => (await db.query(s, p)).rows;
  t.one = async (s, p) => (await t.q(s, p))[0];
  t.ok = (c, l, x = "") => { c ? pass++ : fail++; console.log(`  ${c ? "PASS" : "FAIL"} ${l} ${c ? "" : x}`); };
  t.asUser = (u) => db.exec(`reset role; select set_config('request.jwt.claim.sub','${u}',false); set role authenticated;`);
  t.asAdmin = () => db.exec(`reset role; select set_config('request.jwt.claim.sub','',false);`);
  t.allowed = async (s, p, l) => { try { const r = await t.q(s, p); t.ok(true, l); return r; } catch (e) { t.ok(false, l, e.message); return []; } };
  t.refused = async (s, p, l, needle) => { try { await t.q(s, p); t.ok(false, l, "(allowed)"); } catch (e) { t.ok(!needle || e.message.includes(needle), l, e.message); } };
  t.bal = async (org, code) => Number((await t.one(`select coalesce(sum(l.debit-l.credit),0) b from journal_entry_lines l join chart_of_accounts a on a.id=l.account_id where a.organization_id=$1 and a.code=$2`, [org, code])).b);
  t.done = () => { console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); };
  await db.exec(fs.readFileSync(path.join(HERE, "live-schema-2026-12-21.sql"), "utf8"));
  for (const f of files) await t.run(f);
  return t;
}
export const TODAY = `(now() at time zone 'Asia/Kolkata')::date`;
