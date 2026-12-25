import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import SignOutButton from "./sign-out-button";

export default async function AdminPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return <div className="p-8 text-sm text-foreground">Please log in.</div>;
  }

  const { data: isAdmin } = await supabase
    .from("platform_admins")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!isAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-muted dark:bg-background">
        <div className="text-center space-y-2">
          <p className="text-foreground font-semibold">Not authorized</p>
          <p className="text-muted-foreground text-sm">This page is restricted to platform administrators.</p>
        </div>
      </div>
    );
  }

  const admin = createAdminClient();

  const { data: orgs } = await admin
    .from("organizations")
    .select("id, name, owner_name, email, phone, city, state, created_at")
    .order("created_at", { ascending: false });

  const { data: members } = await admin.from("org_members").select("organization_id");

  const memberCounts: Record<string, number> = {};
  for (const m of members ?? []) {
    memberCounts[m.organization_id] = (memberCounts[m.organization_id] ?? 0) + 1;
  }

  const { data: feedback } = await admin
    .from("feedback")
    .select("id, type, message, page_url, created_at, organization_id, organizations(name)")
    .order("created_at", { ascending: false })
    .limit(200);

  const typeColors: Record<string, string> = {
    bug: "bg-red-100 text-red-700",
    confusing: "bg-yellow-100 text-yellow-700",
    idea: "bg-blue-100 text-blue-700",
    other: "bg-muted text-foreground",
  };

  return (
    <div className="min-h-screen bg-muted dark:bg-background">
      <header className="bg-slate-900 text-white px-6 py-3 flex items-center justify-between">
        <h1 className="font-bold text-sm">CycleFlow — Platform Admin</h1>
        <SignOutButton />
      </header>

      <div className="max-w-5xl mx-auto p-6 space-y-6">
        <div className="grid grid-cols-3 gap-3">
          <div className="bg-card border rounded-lg p-4">
            <p className="text-xs text-muted-foreground">Total Shops</p>
            <p className="text-2xl font-bold text-foreground">{orgs?.length ?? 0}</p>
          </div>
          <div className="bg-card border rounded-lg p-4">
            <p className="text-xs text-muted-foreground">Total Feedback</p>
            <p className="text-2xl font-bold text-foreground">{feedback?.length ?? 0}</p>
          </div>
          <div className="bg-card border rounded-lg p-4">
            <p className="text-xs text-muted-foreground">Bugs Reported</p>
            <p className="text-2xl font-bold text-foreground">{(feedback ?? []).filter((f) => f.type === "bug").length}</p>
          </div>
        </div>

        <div>
          <h2 className="text-sm font-semibold text-foreground mb-2">Registered Shops</h2>
          <div className="bg-card border rounded-lg overflow-hidden">
            {!orgs || orgs.length === 0 ? (
              <p className="p-6 text-xs text-muted-foreground">No shops registered yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-muted text-left">
                    <tr>
                      <th className="p-3">Shop Name</th>
                      <th className="p-3">Owner</th>
                      <th className="p-3">Email</th>
                      <th className="p-3">Location</th>
                      <th className="p-3">Members</th>
                      <th className="p-3">Joined</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orgs.map((o) => (
                      <tr key={o.id} className="border-t">
                        <td className="p-3 font-medium">{o.name}</td>
                        <td className="p-3">{o.owner_name ?? "—"}</td>
                        <td className="p-3">{o.email ?? "—"}</td>
                        <td className="p-3">{[o.city, o.state].filter(Boolean).join(", ") || "—"}</td>
                        <td className="p-3">{memberCounts[o.id] ?? 0}</td>
                        <td className="p-3">{new Date(o.created_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        <div>
          <h2 className="text-sm font-semibold text-foreground mb-2">Feedback From All Shops</h2>
          <div className="bg-card border rounded-lg overflow-hidden">
            {!feedback || feedback.length === 0 ? (
              <p className="p-6 text-xs text-muted-foreground">No feedback submitted yet.</p>
            ) : (
              <div className="divide-y max-h-[600px] overflow-y-auto">
                {feedback.map((f: any) => (
                  <div key={f.id} className="p-3">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <div className="flex items-center gap-2">
                        <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-medium capitalize ${typeColors[f.type] ?? typeColors.other}`}>
                          {f.type}
                        </span>
                        <span className="text-xs font-medium text-foreground">{f.organizations?.name ?? "Unknown shop"}</span>
                      </div>
                      <span className="text-[10px] text-muted-foreground">{new Date(f.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</span>
                    </div>
                    <p className="text-xs text-foreground">{f.message}</p>
                    <p className="text-[10px] text-muted-foreground mt-0.5">{f.page_url}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}