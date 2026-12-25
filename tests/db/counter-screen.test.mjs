// The customer-facing screen: no login, reads only its own QR, never decides who is paid.
import { setup, FILES } from "./_helpers.mjs";
const F = "2026-12-27-counter-screen.sql"; const t = await setup(FILES.filter((f) => f !== F)); const { q, one, ok, asUser, asAdmin, refused } = t;
const u = (n) => `00000000-0000-0000-0000-0000000000${n}`, O = u("a1"), SF = u("a3"), ME = u("a4"), AC = u("a5"), OT = u("b1"), J = JSON.stringify;
await t.db.exec(`insert into auth.users(id) values('${O}'),('${SF}'),('${ME}'),('${AC}'),('${OT}')`);
const mk = async (n) => (await one(`select create_organization_with_owner('${n}','O','n','9','29ABCDE1234F1Z5','R','Bhatkal','Karnataka','5','INR','Asia/Kolkata') id`)).id;
await asUser(O); const A = await mk("Godwin"); await asUser(OT); const B = await mk("Other"); await asAdmin();
await q(`insert into org_members(organization_id,user_id,role) values($1,$2,'staff'),($1,$3,'mechanic'),($1,$4,'accountant')`, [A, SF, ME, AC]);
let last; for (const n of [1, 2]) last = (await t.run(F)).at(-1).rows[0]; ok(Number(last.screens_ready) === 1 && Number(last.functions_ready) === 4, "file runs twice; final check", J(last));
const asPhone = () => t.db.exec(`reset role; select set_config('request.jwt.claim.sub','',false); set role anon;`);
const read = async (tok) => { await asPhone(); return (await one(`select read_counter_screen($1) r`, [tok])).r; }; const set = async (id, s, a = null) => (await one(`select set_counter_screen($1,$2,$3) r`, [id, s, a])).r;
const connect = async (org) => (await one(`select connect_counter_screen($1) r`, [org])).r;
await asUser(O); await q(`update organizations set upi_id='godwin@okaxis' where id=$1`, [A]);
await asUser(SF); const S = await connect(A); ok(S.name === "Screen 1" && /^[0-9a-f]{64}$/.test(S.token), "staff can connect a screen; long secret code");
let r = await read(S.token); ok(r.state === "idle" && r.shop === "Godwin" && !("upi_id" in r) && !("amount" in r) && Object.keys(r).length === 3, "idle: only the shop name", J(r));
await asUser(SF); r = await set(S.id, "pay", 236); ok(r.connected && r.seen, "billing computer sees that the phone is alive", J(r)); r = await read(S.token); ok(r.state === "pay" && Number(r.amount) === 236 && r.upi_id === "godwin@okaxis", "phone gets the exact amount and the saved UPI ID", J(r));
await asUser(SF); await set(S.id, "pay", 1180.5); r = await read(S.token); ok(Number(r.amount) === 1180.5, "a changed amount is followed");
await asUser(O); await q(`update organizations set upi_id='new@ybl' where id=$1`, [A]); r = await read(S.token); ok(r.upi_id === "new@ybl", "UPI ID always comes from the settings");
await asUser(O); await q(`update organizations set upi_id=null where id=$1`, [A]); r = await read(S.token); ok(r.state === "idle", "no UPI ID, no QR"); await asUser(O); await q(`update organizations set upi_id='godwin@okaxis' where id=$1`, [A]);
await asAdmin(); await q(`update counter_screens set changed_at=now()-interval '4 minutes' where id=$1`, [S.id]); r = await read(S.token); ok(r.state === "idle", "an old QR disappears when the billing computer goes silent");
await asUser(SF); await set(S.id, "thanks", 99); r = await read(S.token); ok(r.state === "thanks" && !("amount" in r), "thank you, without an amount"); await asAdmin(); await q(`update counter_screens set changed_at=now()-interval '16 seconds' where id=$1`, [S.id]); ok((await read(S.token)).state === "idle", "thank you goes away");
await asUser(SF); for (const [s, a] of [["pay", 0], ["pay", -5], ["pay", null], ["pay", 1e9], ["x", 1], [null, 1]]) await refused(`select set_counter_screen($1,$2,$3)`, [S.id, s, a], `refused: ${s} ${a}`, "invalid_request");
// what a stolen phone or a stranger can do
await asPhone(); await refused(`select * from counter_screens`, [], "phone cannot read the table"); await refused(`select set_counter_screen($1,'pay',1)`, [S.id], "phone cannot change what is shown"); await refused(`select connect_counter_screen($1)`, [A], "phone cannot connect others"); await refused(`select disconnect_counter_screen($1)`, [S.id], "phone cannot disconnect");
for (const x of ["products", "customers", "sales_invoices", "organizations"]) { await asPhone(); let n = 0; try { n = (await q(`select 1 from ${x}`)).length; } catch { /* refused */ } ok(n === 0, `phone cannot read ${x}`); }
for (const bad of ["", null, "abc", S.id, "0".repeat(64), S.token.toUpperCase(), S.token + "0"]) ok((await read(bad)) === null, `wrong code gets nothing: ${String(bad).slice(0, 8)}`);
// other people
await asUser(OT); ok((await set(S.id, "pay", 1)).connected === false, "another shop cannot use the screen"); ok((await q(`select id from counter_screens`)).length === 0, "another shop cannot see it"); await q(`select disconnect_counter_screen($1)`, [S.id]); ok((await read(S.token)) !== null, "another shop cannot disconnect it"); await asUser(OT); await refused(`select connect_counter_screen($1)`, [A], "another shop cannot connect a screen here", "not_authorized");
for (const [w, x] of [["mechanic", ME], ["accountant", AC]]) { await asUser(x); await refused(`select connect_counter_screen($1)`, [A], `${w} cannot connect`, "not_authorized"); ok((await set(S.id, "pay", 1)).connected === false, `${w} cannot change it`); }
await asUser(SF); await refused(`select token_hash from counter_screens`, [], "the code's fingerprint is hidden"); ok((await q(`select id,name,last_seen_at from counter_screens`)).length === 1, "staff can list screens"); await refused(`update counter_screens set state='pay'`, [], "no direct change"); await refused(`insert into counter_screens(organization_id,name,token_hash) values($1,'x','y')`, [A], "no direct insert"); await refused(`select _can_sell($1)`, [A], "helper is internal");
await asAdmin(); ok(!J(await q(`select * from counter_screens`)).includes(S.token), "the secret code itself is not saved");
// two counters, limit, disconnect
await asUser(O); const S2 = await connect(A); ok(S2.name === "Screen 2", "second counter"); await set(S2.id, "pay", 50); await set(S.id, "pay", 70); ok(Number((await read(S2.token)).amount) === 50 && Number((await read(S.token)).amount) === 70, "two counters do not mix");
await asUser(SF); await q(`select disconnect_counter_screen($1)`, [S.id]); ok((await read(S.token)) === null, "disconnected phone stops at once"); await asUser(SF); ok((await set(S.id, "pay", 5)).connected === false, "billing computer is told"); ok((await connect(A)).name === "Screen 1", "the name is free again");
await asUser(O); for (let i = 0; i < 8; i++) await connect(A); await refused(`select connect_counter_screen($1)`, [A], "at most 10 screens", "too_many_screens"); await asAdmin(); await q(`update counter_screens set created_at=now()-interval '2 hours' where last_seen_at is null`); await asUser(O); ok(!!(await connect(A)).id, "codes nobody scanned are cleaned up"); ok((await read(S2.token)) !== null, "a used screen is kept");
await asAdmin(); await q(`delete from org_members where user_id=$1 and organization_id=$2`, [SF, A]); await asUser(SF); ok((await set(S2.id, "pay", 5)).connected === false, "a removed team member cannot use it");
t.done();
