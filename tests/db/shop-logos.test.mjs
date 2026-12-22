import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const SQL = path.join(HERE, "../../sql/");
const db = new PGlite();
let pass = 0, fail = 0; const out = [];
const ok = (c, l, x = "") => { c ? pass++ : fail++; out.push(`  ${c ? "PASS" : "FAIL"} ${l} ${c ? "" : x}`); };
const q = async (s, p) => (await db.query(s, p)).rows;
const asUser = (u) => db.exec(`reset role; select set_config('request.jwt.claim.sub','${u}',false); set role authenticated;`);
const asAdmin = () => db.exec(`reset role; select set_config('request.jwt.claim.sub','',false);`);
async function can(sql, params, label, expect) {
  let okRun = true, msg = "";
  try { const r = await db.query(sql, params); if (/^\s*(update|delete)/i.test(sql) && r.affectedRows === 0) okRun = false; } catch (e) { okRun = false; msg = e.message; }
  ok(okRun === expect, label, `(expected ${expect ? "allowed" : "refused"}; ${msg})`);
}
await db.exec(fs.readFileSync(path.join(HERE, "live-schema-2026-12-21.sql"), "utf8"));
// a small stand-in for Supabase storage: the bucket and object tables with row protection on
await db.exec(`
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean default false, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id), name text, owner uuid default auth.uid());
  alter table storage.objects enable row level security;
  grant usage on schema storage to authenticated, anon;
  grant select, insert, update, delete on storage.objects to authenticated;
  grant select on storage.buckets to authenticated, anon;`);
for (const n of [1, 2]) { try { await db.exec(fs.readFileSync(SQL + "2026-12-23-shop-logos.sql", "utf8")); ok(true, `file run ${n}`); } catch (e) { ok(false, `file run ${n}`, e.message); } }
const b = (await q(`select public, file_size_limit, allowed_mime_types from storage.buckets where id='shop-logos'`))[0];
ok(b && b.public === true && Number(b.file_size_limit) === 2097152 && b.allowed_mime_types.length === 3, "bucket exists, public, images only, 2 MB");
const O = "00000000-0000-0000-0000-0000000000a1", AD = "00000000-0000-0000-0000-0000000000a5", ST = "00000000-0000-0000-0000-0000000000a2", OT = "00000000-0000-0000-0000-0000000000b1";
const ORG = "10000000-0000-0000-0000-000000000001", ORG2 = "10000000-0000-0000-0000-000000000002";
await db.exec(`insert into auth.users(id) values('${O}'),('${AD}'),('${ST}'),('${OT}');
 insert into organizations(id,name,state,owner_id) values('${ORG}','A','Karnataka','${O}'),('${ORG2}','B','Karnataka','${OT}');
 insert into org_members(organization_id,user_id,role) values('${ORG}','${O}','owner'),('${ORG}','${AD}','admin'),('${ORG}','${ST}','staff'),('${ORG2}','${OT}','owner');`);
const ins = (path) => [`insert into storage.objects(bucket_id,name) values('shop-logos',$1)`, [path]];
await asUser(O);  await can(...ins(`${ORG}/logo-1.png`), "owner uploads into own shop folder", true);
await asUser(AD); await can(...ins(`${ORG}/logo-2.png`), "admin uploads into own shop folder", true);
await asUser(ST); await can(...ins(`${ORG}/logo-3.png`), "staff cannot upload a logo", false);
await asUser(OT); await can(...ins(`${ORG}/evil.png`), "another shop's owner cannot upload into our folder", false);
await asUser(O);  await can(...ins(`${ORG2}/logo.png`), "our owner cannot upload into another shop's folder", false);
await asUser(O);  await can(...ins(`logo.png`), "a file outside any shop folder is refused", false);
await asUser(O);  await can(`update storage.objects set name = name where name = $1`, [`${ORG}/logo-1.png`], "owner can replace own logo", true);
await asUser(OT); await can(`delete from storage.objects where name = $1`, [`${ORG}/logo-1.png`], "another shop cannot delete our logo", false);
await asUser(O);  await can(`delete from storage.objects where name = $1`, [`${ORG}/logo-2.png`], "owner can delete own logo", true);
console.log(out.join("\n")); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
