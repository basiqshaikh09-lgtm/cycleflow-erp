import { getCurrentOrg } from "@/lib/get-current-org";
import AddMemberForm from "./add-member-form";
import TeamRowActions from "./team-row-actions";

export default async function TeamPage() {
  const { supabase, org, role } = await getCurrentOrg();

  const isAdmin = role === "owner" || role === "admin";

  const { data: members } = await supabase
    .from("org_members")
    .select("*")
    .eq("organization_id", org.id)
    .order("created_at");

  return (
    <div className="space-y-3">
      <div>
        <h1 className="text-xl font-bold text-foreground">Team</h1>
        <p className="text-muted-foreground text-xs">Manage who has access to {org.name}</p>
      </div>

      {!isAdmin ? (
        <div className="bg-card border border-border rounded-lg p-6">
          <p className="text-muted-foreground text-xs">Only owners and admins can manage team members.</p>
        </div>
      ) : (
        <>
          <AddMemberForm organizationId={org.id} />

          <div className="rounded-lg border border-border bg-card">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-muted text-left">
                  <tr>
                    <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Name</th>
                    <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Email</th>
                    <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Role</th>
                    <th className="px-3 py-2"></th>
                  </tr>
                </thead>
                <tbody>
                  {members?.map((m) => (
                    <tr key={m.id} className="border-t border-border hover:bg-muted/50">
                      <td className="px-3 py-1.5 font-medium whitespace-nowrap text-foreground">{m.full_name ?? "—"}</td>
                      <td className="px-3 py-1.5 whitespace-nowrap text-muted-foreground">{m.email ?? "—"}</td>
                      <td className="px-3 py-1.5 capitalize whitespace-nowrap text-foreground">{m.role}</td>
                      <td className="px-3 py-1.5">
                        {m.role !== "owner" && (
                          <TeamRowActions organizationId={org.id} memberId={m.id} memberName={m.full_name ?? m.email ?? "this member"} />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}