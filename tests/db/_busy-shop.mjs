// Fills a shop with one of everything, using the real functions.
import { TODAY } from "./_helpers.mjs";
export async function busyShop(t, uid, name) {
  const { q, one } = t; await t.asUser(uid);
  const ORG = (await one(`select create_organization_with_owner('${name}','Owner','n@x.in','98','29ABCDE1234F1Z5','Road','Bhatkal','Karnataka','581320','INR','Asia/Kolkata') id`)).id;
  const id = async (s, p) => (await one(s, p)).id;
  const P = await id(`insert into products(organization_id,name,sku,purchase_price,selling_price,gst_rate,barcode) values($1,'=Tyre "24''','007',100,236,18,'8901234567890') returning id`, [ORG]);
  const P2 = await id(`insert into products(organization_id,name,sku,purchase_price,selling_price,gst_rate) values($1,'Bell','B',50,118,18) returning id`, [ORG]);
  const S = await id(`insert into suppliers(organization_id,name,state) values($1,'Hero','Kerala') returning id`, [ORG]);
  const C = await id(`insert into customers(organization_id,name,phone,state) values($1,'Asha','09876543210','Karnataka') returning id`, [ORG]);
  await q(`select save_opening_balances($1,${TODAY}-30,5000,-200.55,1000)`, [ORG]);
  await q(`select add_opening_due($1,'customer',$2,300)`, [ORG, C]); await q(`select add_opening_due($1,'supplier',$2,700)`, [ORG, S]);
  const it = (p, n, k, v) => JSON.stringify([{ product_id: p, quantity: n, [k]: v }]);
  await q(`select complete_purchase($1,$2,$3::jsonb,10,'upi',500)`, [ORG, S, it(P, 20, "unit_cost", 100)]);
  await q(`select complete_purchase($1,$2,$3::jsonb,0,'cash',0)`, [ORG, S, it(P2, 9, "unit_cost", 50)]);
  const PB = await id(`select id from purchase_invoices where not is_opening and amount_paid>0 and organization_id=$1`, [ORG]); await q(`select record_purchase_payment($1,100,'cash')`, [PB]);
  await q(`select create_debit_note($1,$2,$3::jsonb,'bad',null)`, [ORG, PB, JSON.stringify([{ product_id: P, quantity: 1 }])]);
  const inv = await id(`select complete_sale($1,$2,$3::jsonb,6,'cash',100,'key-1') id`, [ORG, C, it(P, 3, "unit_price", 236)]); await q(`select record_sale_payment($1,50,'upi')`, [inv]);
  await q(`select complete_sale($1,null,$2::jsonb,0,'upi',118,null)`, [ORG, it(P2, 1, "unit_price", 118)]);
  await q(`select create_credit_note($1,$2,$3::jsonb,'torn',null)`, [ORG, inv, JSON.stringify([{ product_id: P, quantity: 1 }])]);
  const no = (await one(`select next_document_number($1,'quotation','QT') n`, [ORG])).n;
  const quo = await id(`insert into sales_invoices(organization_id,invoice_number,type,subtotal,total,customer_id) values($1,$2,'quotation',236,236,$3) returning id`, [ORG, no, C]); await q(`insert into sales_invoice_items(invoice_id,product_id,quantity,unit_price,total) values($1,$2,1,236,236)`, [quo, P]);
  await q(`update products set purchase_price=130 where id=$1`, [P]); // the old bill must keep its cost of 100
  const E = await id(`insert into employees(organization_id,name) values($1,'Ravi') returning id`, [ORG]);
  await q(`select set_employee_pay($1,'daily',500)`, [E]); await q(`select mark_attendance($1,${TODAY},$2::jsonb)`, [ORG, JSON.stringify([{ employee_id: E, status: "half_day" }])]);
  await q(`select record_employee_payment($1,$2,'advance',200,${TODAY},'cash',null,null,true,'e1')`, [ORG, E]); await q(`select record_employee_payment($1,$2,'salary',800,${TODAY},'upi',null,null,true,'e2')`, [ORG, E]);
  await q(`select create_expense($1,'Rent',1500,${TODAY},'cash','Shop',null)`, [ORG]);
  const R = await id(`insert into repair_tickets(organization_id,customer_id,mechanic_id,problem,labor_cost) values($1,$2,$3,'brake',118) returning id`, [ORG, C, E]); await q(`select add_repair_part($1,$2,$3,1,236)`, [ORG, R, P]); await q(`select set_repair_discount($1,20)`, [R]); await q(`insert into repair_status_logs(repair_id,status,note) values($1,'received','ok')`, [R]);
  const W = await id(`select id from warehouses where organization_id=$1`, [ORG]); await q(`select adjust_stock($1,$2,$3,-1,'damaged')`, [ORG, P, W]);
  await q(`insert into purchase_orders(organization_id,supplier_id,po_number) values($1,$2,(select next_document_number($1,'purchase_order','PO')))`, [ORG, S]);
  await q(`insert into purchase_order_items(purchase_order_id,product_id,quantity,unit_cost) select id,$2,5,100 from purchase_orders where organization_id=$1`, [ORG, P]);
  await q(`insert into coupons(organization_id,code,discount_value) values($1,'TEN',10)`, [ORG]); await q(`insert into leads(organization_id,name) values($1,'Lead')`, [ORG]);
  await q(`insert into customer_communications(organization_id,customer_id,message) values($1,$2,'called')`, [ORG, C]); await q(`insert into price_change_log(organization_id,product_id,old_price,new_price) values($1,$2,236,240)`, [ORG, P]);
  const ed = await id(`select complete_sale($1,$2,$3::jsonb,0,'cash',236,null) id`, [ORG, C, it(P, 1, "unit_price", 236)]); await q(`select edit_sale($1,$2::jsonb,$3,0,'cash',236,'wrong item',0,'upi')`, [ed, it(P2, 1, "unit_price", 118), C]);
  await q(`update customers set name='Asha Renamed' where id=$1`, [C]); // old bills keep the old name
  await q(`select save_cash_count($1,'{"500":4}',12.5)`, [ORG]); await q(`select record_cash_move($1,'to_bank',400,'SBI',null)`, [ORG]); await q(`select record_cash_move($1,'repair',90,null,null)`, [ORG]);
  const CC = (await one(`select save_cash_count($1,'{"100":3}',0) r`, [ORG])).r; await q(`select save_cash_count($1,'{"200":7}',2.5,$2)`, [ORG, CC.id]); await q(`select set_cash_count_reason(_c.id,'tea') from cash_counts _c where organization_id=$1 and replaced_by is null and expected is not null`, [ORG]);
  await q(`select set_month_lock($1,(date_trunc('month',${TODAY})-interval '1 month 1 day')::date)`, [ORG]);
  return ORG;
}
// Everything that matters about a shop, without ids, to compare before and after.
export async function shopPicture(t, uid, ORG) {
  await t.asUser(uid); const r = async (f) => (await t.one(`select ${f} r`, [ORG])).r;
  const pic = {
    balances: (await r("get_account_balances($1)")).map((a) => [a.code, a.name, Number(a.debit), Number(a.credit)]).sort(),
    pl: await r("get_profit_loss($1)"), gst: await r(`get_gst_report($1,${TODAY}-40,${TODAY})`), cash: await r(`get_cash_book($1,${TODAY},${TODAY})`),
    tally: await r(`get_tally_export($1,${TODAY}-40,${TODAY})`), stats: await r("get_dashboard_stats($1)"),
    stock: await t.q(`select sku,name,barcode,stock,purchase_price::float,selling_price::float from products where organization_id=$1 order by sku`, [ORG]),
    dues: await t.q(`select name,phone,state,pending_amount::float p from customers where organization_id=$1`, [ORG]), owed: await t.q(`select name,outstanding_amount::float p from suppliers where organization_id=$1`, [ORG]),
    bills: await t.q(`select invoice_number,type,total::float,tax::float,amount_due::float,created_at::text from sales_invoices where organization_id=$1 order by 2,1`, [ORG]),
    costs: await t.q(`select i.quantity,i.unit_cost::float from sales_invoice_items i join sales_invoices s on s.id=i.invoice_id where s.organization_id=$1 order by 1,2`, [ORG]),
    repairs: await t.q(`select labor_cost::float,actual_cost::float,discount::float,tax_amount::float,price_mode,e.name from repair_tickets r join employees e on e.id=r.mechanic_id where r.organization_id=$1`, [ORG]),
    pay: await t.q(`select kind,amount::float,(cut_by is not null) cut,(expense_id is not null) ex from employee_payments where organization_id=$1 order by 1`, [ORG]),
    recon: (await r("get_bank_reconciliation($1)")).unreconciled_count,
    names: await t.q(`select s.invoice_number, s.bill_to->>'name' n, s.bill_from->>'name' f, i.product_name p, i.hsn from sales_invoices s left join sales_invoice_items i on i.invoice_id=s.id where s.organization_id=$1`, [ORG]), lock: await t.q(`select locked_through::text from period_locks where organization_id=$1`, [ORG]),
    drawer: await t.q(`select c.counted::float,c.opening::float,c.expected::float,c.difference::float,c.reason,c.notes,(c.replaced_by is not null) again,(c.start_count_id is not null) st,(select count(*)::int from cash_moves m where m.count_id=c.id) moves from cash_counts c where organization_id=$1`, [ORG]),
    versions: await t.q(`select version,reason,money_back::float,saved->>'total' was,s.invoice_number from bill_versions v join sales_invoices s on s.id=v.invoice_id where v.organization_id=$1`, [ORG]),
    links: await t.q(`select count(*)::int n from journal_entries e join sales_invoices s on s.id=e.reference_id and e.dedupe_key='sale:'||s.id where e.organization_id=$1`, [ORG]),
  };
  // ids are new after a restore, and rows with the same date can come in another order: ignore both
  const tidy = (v) => Array.isArray(v) ? v.map(tidy).sort((x, y) => (JSON.stringify(x) < JSON.stringify(y) ? -1 : 1))
    : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).filter(([k]) => !/(^|_)id$/.test(k)).map(([k, x]) => [k, tidy(x)])) : v;
  return JSON.stringify(tidy(pic));
}
