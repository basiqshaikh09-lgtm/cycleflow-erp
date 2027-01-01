// Revenue with GST by day, week (from Monday), month and financial year.
import { setup } from "./_helpers.mjs";
const t = await setup(); const { q, one, ok, asUser, asAdmin, refused } = t; const J = JSON.stringify, N = Number;
const u = (n) => `00000000-0000-0000-0000-0000000000${n}`, O = u("a1"), SF = u("a3"), ME = u("a4"), AC = u("a5"), MG = u("a6"), OT = u("b1");
await t.db.exec(`insert into auth.users(id) values('${O}'),('${SF}'),('${ME}'),('${AC}'),('${MG}'),('${OT}')`);
const mk = async (n) => (await one(`select create_organization_with_owner('${n}','O','n','9','29ABCDE1234F1Z5','R','Bhatkal','Karnataka','5','INR','Asia/Kolkata') id`)).id;
await asUser(O); const A = await mk("Godwin"); await asUser(OT); await mk("Other"); await asAdmin(); await q(`insert into org_members(organization_id,user_id,role,full_name) values($1,$2,'staff','S'),($1,$3,'mechanic','M'),($1,$4,'accountant','A'),($1,$5,'manager','G')`, [A, SF, ME, AC, MG]);
const last = (await t.run("2027-01-01-revenue.sql")).at(-1).rows[0]; ok(N(last.function_ready) === 1, "file runs twice; last row 1");
await asUser(O); const rev = async (by, a = null, b = null) => (await one(`select get_revenue($1,$2,$3,$4) r`, [A, by, a, b])).r;
ok(J(await rev("week")) === "[]", "no bills yet: empty");
const P = (await one(`insert into products(organization_id,name,sku,purchase_price,selling_price,gst_rate) values($1,'Tyre','T',100,118,18) returning id`, [A])).id; await q(`select adjust_stock($1,$2,1000,'restock',null)`, [A, P]).catch(async () => { const S = (await one(`insert into suppliers(organization_id,name,state) values($1,'H','Karnataka') returning id`, [A])).id; await q(`select complete_purchase($1,$2,$3::jsonb,0,'cash',0)`, [A, S, J([{ product_id: P, quantity: 1000, unit_cost: 100 }])]); });
const sale = async (n, at) => { const r = (await one(`select complete_sale($1,null,$2::jsonb,0,'cash',0,null) id`, [A, J([{ product_id: P, quantity: n, unit_price: 118 }])])).id; await asAdmin(); await q(`update sales_invoices set created_at=$2 where id=$1`, [r, at]); await asUser(O); return r; };
const back = async (id, n, at) => { const c = (await one(`select create_credit_note($1,$2,$3::jsonb,'x',null) id`, [A, id, J([{ product_id: P, quantity: n }])])).id; await asAdmin(); await q(`update credit_notes set created_at=$2 where id=$1`, [c, at]); await asUser(O); };
await sale(1, "2026-03-31T23:59:00+05:30"); await sale(2, "2026-04-01T00:01:00+05:30"); // either side of the financial year
const s = await sale(3, "2026-12-27T23:30:00+05:30"); await sale(4, "2026-12-28T00:10:00+05:30"); await sale(5, "2027-01-01T10:00:00+05:30"); await back(s, 1, "2026-12-29T12:00:00+05:30");
let r = await rev("week"); ok(J(r.slice(0, 2)) === J([{ bills: 2, sales: 1062, start: "2026-12-28", returns: 118, revenue: 944 }, { bills: 1, sales: 354, start: "2026-12-21", returns: 0, revenue: 354 }]), "week starts on Monday 00:00 India time; with GST; a return counts on its own day", J(r));
r = await rev("month"); ok(J(r.map((x) => [x.start, x.revenue])) === J([["2027-01-01", 590], ["2026-12-01", 708], ["2026-04-01", 236], ["2026-03-01", 118]]), "months, newest first", J(r));
r = await rev("year"); ok(J(r.map((x) => [x.start, x.revenue])) === J([["2026-04-01", 1534], ["2025-04-01", 118]]), "years run from April to March", J(r));
r = await rev("day", "2026-12-28", "2026-12-29"); ok(J(r.map((x) => [x.start, x.bills, x.sales, x.returns, x.revenue])) === J([["2026-12-29", 0, 0, 118, -118], ["2026-12-28", 1, 472, 0, 472]]), "days between two dates, both included", J(r));
const all = N((await one(`select (select sum(total) from sales_invoices where type='invoice')-(select sum(total) from credit_notes) x`)).x); for (const b of ["day", "week", "month", "year"]) ok((await rev(b)).reduce((x, y) => x + y.revenue, 0) === all, `all ${b}s together = bills less returns`);
const C = (await one(`insert into customers(organization_id,name,phone,state) values($1,'A','9','Karnataka') returning id`, [A])).id; await q(`insert into sales_invoices(organization_id,invoice_number,type,subtotal,total,amount_paid,amount_due) values($1,'QT-1','quotation',999,999,0,0)`, [A]); await q(`select add_opening_due($1,'customer',$2,500,'2026-12-01',null)`, [A, C]).catch(() => {}); ok((await rev("year")).reduce((x, y) => x + y.revenue, 0) === all, "quotations and old dues are not revenue");
await refused(`select get_revenue($1,'hour')`, [A], "only day, week, month, year", "invalid_request");
for (const [w, who, can] of [["manager", MG, 1], ["accountant", AC, 1], ["staff", SF, 0], ["mechanic", ME, 0], ["another shop", OT, 0]]) { await asUser(who); can ? await t.allowed(`select get_revenue($1)`, [A], `${w} can see it`) : await refused(`select get_revenue($1)`, [A], `${w} cannot`, "not_authorized"); }
await t.db.exec(`reset role; select set_config('request.jwt.claim.sub','',false); set role anon;`); await refused(`select get_revenue($1)`, [A], "without login: refused", "permission denied");
t.done();
