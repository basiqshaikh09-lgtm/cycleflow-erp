import { beforeEach, describe, expect, it, vi } from "vitest";

// A small stand-in for Supabase: logins, and who belongs to which shop.
const A = "11111111-1111-4111-8111-111111111111", B = "22222222-2222-4222-8222-222222222222", OWNER = "owner";
interface Login { id: string; email: string; password: string; app_metadata: Record<string, unknown> }
interface Member { id: string; organization_id: string; user_id: string; role: string; full_name: string; email: string }
let logins: Login[] = [], members: Member[] = [], refuseInsert = false, n = 0;

function table(name: string) {
  const where: [string, unknown][] = [];
  let action = "select", head = false, row: any = null;
  const hit = () => (name === "org_members" ? members : []).filter((m: any) => where.every(([k, v]) => m[k] === v));
  const run = () => {
    if (action === "insert") {
      if (name !== "org_members") return { error: null };
      if (refuseInsert) return { error: { message: "no" } };
      members.push({ id: `33333333-3333-4333-8333-${String(++n).padStart(12, "0")}`, ...row });
      return { error: null };
    }
    if (action === "delete") { const gone = hit(); members = members.filter((m) => !gone.includes(m)); return { error: null }; }
    return head ? { count: hit().length, error: null } : { data: hit(), error: null };
  };
  const q: any = {
    select: (_: string, o?: { head?: boolean }) => { head = !!o?.head; return q; },
    insert: (r: any) => { action = "insert"; row = r; return q; },
    delete: () => { action = "delete"; return q; },
    eq: (k: string, v: unknown) => { where.push([k, v]); return q; },
    maybeSingle: async () => ({ data: hit()[0] ?? null, error: null }),
    single: async () => ({ data: hit()[0] ?? null, error: hit()[0] ? null : { message: "none" } }),
    then: (ok: any) => Promise.resolve(run()).then(ok),
  };
  return q;
}

vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: OWNER, email: "o@x.in" } } }) }, from: table }) }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: table,
    auth: { admin: {
      createUser: async ({ email, password }: any) => {
        if (logins.some((l) => l.email === email)) return { data: { user: null }, error: { message: "A user with this email address has already been registered" } };
        const user = { id: `u${++n}`, email, password, app_metadata: {} }; logins.push(user); return { data: { user }, error: null };
      },
      deleteUser: async (id: string) => { logins = logins.filter((l) => l.id !== id); return { error: null }; },
      updateUserById: async (id: string, c: any) => { const l = logins.find((x) => x.id === id)!; if (c.password) l.password = c.password; Object.assign(l.app_metadata, c.app_metadata); return { error: null }; },
      listUsers: async () => ({ data: { users: logins }, error: null }),
    } },
  }),
}));
vi.mock("@/lib/rate-limit", () => ({ teamCreateLimiter: { limit: async () => ({ success: true }) }, teamRemoveLimiter: { limit: async () => ({ success: true }) } }));

import { POST as create } from "./create/route";
import { POST as remove } from "./remove/route";

const call = async (f: (r: Request) => Promise<Response>, body: object) => (await f(new Request("http://x", { method: "POST", body: JSON.stringify(body) }))).status;
const add = (organizationId: string, password = "first-pass") => call(create, { organizationId, email: "ravi@x.in", password, fullName: "Ravi", role: "staff" });
const ravi = () => members.find((m) => m.email === "ravi@x.in");

describe("team members", () => {
  beforeEach(() => {
    logins = []; refuseInsert = false;
    members = [A, B].map((o, i) => ({ id: `44444444-4444-4444-8444-44444444444${i}`, organization_id: o, user_id: OWNER, role: "owner", full_name: "O", email: "o@x.in" }));
  });

  it("a removed person can come back to the same shop with the same email and a new password", async () => {
    expect(await add(A)).toBe(200);
    expect(await call(remove, { organizationId: A, memberId: ravi()!.id })).toBe(200);
    expect(ravi()).toBeUndefined();
    expect(await add(A, "second-pass")).toBe(200);
    expect(ravi()!.organization_id).toBe(A);
    expect(logins).toHaveLength(1);
    expect(logins[0].password).toBe("second-pass");
    expect(logins[0].app_metadata.removed_from).toBeNull();
  });

  it("another shop can never take over the login", async () => {
    await add(A); await call(remove, { organizationId: A, memberId: ravi()!.id });
    expect(await add(B, "stolen-pass")).toBe(409);
    expect(logins[0].password).toBe("first-pass");
  });

  it("nor can the same shop, once the person belongs to another shop", async () => {
    await add(A); const id = ravi()!.user_id; await call(remove, { organizationId: A, memberId: ravi()!.id });
    members.push({ id: "x", organization_id: B, user_id: id, role: "owner", full_name: "Ravi", email: "ravi@x.in" });
    expect(await add(A, "stolen-pass")).toBe(409);
    expect(logins[0].password).toBe("first-pass");
  });

  it("nor an account nobody removed", async () => {
    logins.push({ id: "own", email: "ravi@x.in", password: "mine-only", app_metadata: {} });
    expect(await add(A, "stolen-pass")).toBe(409);
    expect(logins[0].password).toBe("mine-only");
  });

  it("when saving fails, a new login is removed and an old one is kept", async () => {
    refuseInsert = true; expect(await add(A)).toBe(400); expect(logins).toHaveLength(0);
    refuseInsert = false; await add(A); await call(remove, { organizationId: A, memberId: ravi()!.id });
    refuseInsert = true; expect(await add(A, "second-pass")).toBe(400); expect(logins).toHaveLength(1);
    refuseInsert = false; expect(await add(A, "third-pass")).toBe(200);
  });
});
