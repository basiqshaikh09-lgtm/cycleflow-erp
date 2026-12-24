// The shop's UPI ID: owner only, right format, logged, other shops can't touch it.
import { setup, FILES } from "./_helpers.mjs";
const F = "2026-12-26-upi-qr.sql"; const t = await setup(FILES.filter((f) => f !== F)); const { q, one, ok, asUser, asAdmin, allowed, refused } = t;
const u = (n) => `00000000-0000-0000-0000-0000000000${n}`, O = u("a1"), AD = u("a2"), SF = u("a3"), MG = u("a4"), OT = u("b1");
await t.db.exec(`insert into auth.users(id) values('${O}'),('${AD}'),('${SF}'),('${MG}'),('${OT}')`);
const mk = async (n) => (await one(`select create_organization_with_owner('${n}','O','n','9','29ABCDE1234F1Z5','R','Bhatkal','Karnataka','5','INR','Asia/Kolkata') id`)).id;
await asUser(O); const A = await mk("A"); await asUser(OT); const B = await mk("B"); await asAdmin();
await q(`insert into org_members(organization_id,user_id,role) values($1,$2,'admin'),($1,$3,'staff'),($1,$4,'manager')`, [A, AD, SF, MG]);
let last; for (const n of [1, 2]) last = (await t.run(F)).at(-1).rows[0]; ok(Number(last.upi_ready) === 1 && Number(last.guards) === 2, "file runs twice; final check", JSON.stringify(last));
const now = async () => { await asAdmin(); return (await one(`select upi_id from organizations where id=$1`, [A])).upi_id; };
const set = `update organizations set upi_id=$2 where id=$1`;
await asUser(O); await allowed(set, [A, " Godwin.Cycles-1@OKSBI "], "owner saves the UPI ID"); ok(await now() === "godwin.cycles-1@oksbi", "spaces and capitals are tidied");
for (const bad of ["9876543210", "a@b c", "shop@", "@oksbi", "shop@ok&am=1", "shop@okaxis?pa=x", "shop@gmail.com", "a b@ybl"]) { await asUser(O); await refused(set, [A, bad], `refused: ${bad}`, "organizations_upi_id_check"); }
await asUser(AD); await refused(set, [A, "admin@ybl"], "admin cannot change it", "upi_owner_only"); await refused(set, [A, ""], "admin cannot remove it", "upi_owner_only"); await allowed(`update organizations set phone='98', upi_id=$2 where id=$1`, [A, "godwin.cycles-1@oksbi"], "admin can still save other settings");
for (const [w, x] of [["manager", MG], ["staff", SF], ["another shop's owner", OT]]) { await asUser(x); await q(set, [A, "x1@ybl"]).catch(() => {}); ok(await now() === "godwin.cycles-1@oksbi", `${w} cannot change it`); }
await asUser(SF); ok((await one(`select upi_id from organizations where id=$1`, [A])).upi_id === "godwin.cycles-1@oksbi", "staff can read it for the billing QR"); await asUser(OT); ok((await q(`select upi_id from organizations where id=$1`, [A])).length === 0, "another shop cannot read it");
await asUser(O); await allowed(set, [A, "new@okaxis"], "owner changes it"); await allowed(set, [A, ""], "owner removes it"); ok(await now() === null, "empty means none");
await asUser(O); const h = await q(`select user_id, changes from audit_log where organization_id=$1 and changes::text like '%upi_id%' order by id`, [A]); ok(h.length === 3 && h.every((x) => x.user_id === O && x.changes.length === 1) && h[1].changes[0].from === "godwin.cycles-1@oksbi" && h[1].changes[0].to === "new@okaxis", "every change is in the history with who did it", JSON.stringify(h));
await asUser(O); await refused(`select _upi_guard()`, [], "guard cannot be called from the app");
await asUser(OT); const C = await mk("C"); await asAdmin(); ok((await one(`select upi_id from organizations where id=$1`, [C])).upi_id === null, "a new shop still opens, without a UPI ID");
t.done();
