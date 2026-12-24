// Two busy shops. The owner of one tries to read, change, delete and add rows in EVERY table of the other.
import { setup } from "./_helpers.mjs";
import { busyShop } from "./_busy-shop.mjs";
const t = await setup(); const { q, one, ok, asUser, asAdmin } = t; const A = "00000000-0000-0000-0000-0000000000a1", B = "00000000-0000-0000-0000-0000000000b1", ST = "00000000-0000-0000-0000-0000000000a5";
await t.db.exec(`insert into auth.users(id) values('${A}'),('${B}'),('${ST}')`); const SA = await busyShop(t, A, "A"); await busyShop(t, B, "B"); await asAdmin();
const off = await q(`select relname from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and not relrowsecurity`); ok(off.length === 0, "row-level security is on for every table", off.map((x) => x.relname).join());
const tabs = (await q(`select c.relname t from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' order by 1`)).map((x) => x.t); const cols = async (x) => (await q(`select column_name c from information_schema.columns where table_schema='public' and table_name=$1`, [x])).map((r) => r.c);
const PAR = { repair_parts: ["repair_id", "repair_tickets"], repair_status_logs: ["repair_id", "repair_tickets"], sales_invoice_items: ["invoice_id", "sales_invoices"], credit_note_items: ["credit_note_id", "credit_notes"], purchase_order_items: ["purchase_order_id", "purchase_orders"], purchase_invoice_items: ["purchase_invoice_id", "purchase_invoices"], debit_note_items: ["debit_note_id", "debit_notes"], journal_entry_lines: ["journal_entry_id", "journal_entries"] };
let tested = 0; const bad = [];
for (const x of tabs) {
  await asAdmin(); const cs = await cols(x); const own = x === "organizations" ? `id='${SA}'` : PAR[x] ? `${PAR[x][0]} in (select id from ${PAR[x][1]} where organization_id='${SA}')` : cs.includes("organization_id") ? `organization_id='${SA}'` : null; if (!own) continue;
  const rows = await q(`select ctid::text c, to_jsonb(y) d from ${x} y where ${own} limit 1`); if (!rows.length) continue; tested++;
  const count = async () => { await asAdmin(); return (await one(`select md5(coalesce(string_agg(y::text,'|' order by y::text),'')) h from ${x} y where ${own}`)).h; }; const h = await count(); await asUser(B);
  const run = async (s, what) => { try { const r = await q(s); if (r.length) bad.push(`${what} ${x}`); } catch { /* refused */ } };
  await run(`select 1 from ${x} where ${cs.includes("organization_id") ? `organization_id='${SA}'` : x === "organizations" ? `id='${SA}'` : `id='${rows[0].d.id}'`}`, "read"); const col = cs.find((c) => !["id", "organization_id"].includes(c));
  await run(`update ${x} set ${col}=${col} returning 1`.replace("returning", `where ${cs.includes("id") ? `id='${rows[0].d.id}'` : `organization_id='${SA}'`} returning`), "update"); await run(`delete from ${x} where ${cs.includes("id") ? `id='${rows[0].d.id}'` : `organization_id='${SA}'`} returning 1`, "delete");
  const d = { ...rows[0].d }; delete d.id; const ks = Object.keys(d).filter((k) => d[k] !== null); try { await q(`insert into ${x} (${ks.join()}) select ${ks.join()} from jsonb_populate_record(null::${x}, $1::jsonb)`, [JSON.stringify(d)]); } catch { /* refused */ }
  if (await count() !== h) bad.push(`changed ${x}`);
}
ok(tested >= 35 && bad.length === 0, `another shop's owner cannot read, change, delete or add anything (${tested} tables tried)`, bad.join("; ") + " tested " + tested);
// removing a team member cuts access at once, even with a login that is still valid
await q(`insert into org_members(organization_id,user_id,role) values($1,$2,'staff')`, [SA, ST]); await asUser(ST); const n1 = (await q(`select 1 from products`)).length; await asAdmin(); await q(`delete from org_members where user_id=$1`, [ST]); await asUser(ST); ok(n1 > 0 && (await q(`select 1 from products`)).length === 0, "a removed team member sees nothing from that moment");
// finished bills
await asUser(A); const inv = (await one(`select id from sales_invoices where type='invoice' limit 1`)).id;
for (const [s, l] of [[`update sales_invoices set total=1 where id='${inv}' returning 1`, "change a finished bill"], [`delete from sales_invoices where id='${inv}' returning 1`, "delete a finished bill"], [`update sales_invoice_items set quantity=99 where invoice_id='${inv}' returning 1`, "change its items"], [`delete from sales_invoice_items where invoice_id='${inv}' returning 1`, "delete its items"], [`update purchase_invoices set total=1 returning 1`, "change a purchase bill"], [`update journal_entry_lines set debit=1 returning 1`, "change the books"]]) { let n = 0; try { n = (await q(s)).length; } catch { n = 0; } ok(n === 0, `even the owner cannot ${l}`); }
// the last piece
const P = (await one(`select id, stock from products where sku='B'`)); let m = ""; try { await q(`select complete_sale($1,null,$2::jsonb,0,'cash',0,null)`, [SA, JSON.stringify([{ product_id: P.id, quantity: P.stock + 1, unit_price: 118 }])]); } catch (e) { m = e.message; } ok(m.includes("insufficient_stock"), "POS cannot sell more than is in stock", m);
await asAdmin(); const defs = await q(`select p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prosecdef and not exists (select 1 from unnest(coalesce(p.proconfig,'{}')) c where c like 'search_path=%')`); ok(defs.length === 0, "every function with extra rights has a fixed search path", defs.map((x) => x.proname).join());
const anon = await q(`select p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prosecdef and has_function_privilege('anon', p.oid, 'execute')`); console.log("   note, callable without login:", anon.map((x) => x.proname).join(", ") || "none");
t.done();
