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
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl md:text-3xl font-bold">Team</h1>
        <p className="text-slate-500 text-sm md:text-base">
          Manage who has access to {org.name}.
        </p>
      </div>

      {!isAdmin ? (
        <div className="bg-white rounded-2xl border p-8">
          <p className="text-slate-500">
            Only owners and admins can manage team members.
          </p>
        </div>
      ) : (
        <>
          <AddMemberForm />

          <div className="rounded-2xl border bg-white">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-left">
                  <tr>
                    <th className="p-4 whitespace-nowrap">Name</th>
                    <th className="p-4 whitespace-nowrap">Email</th>
                    <th className="p-4 whitespace-nowrap">Role</th>
                    <th className="p-4"></th>
                  </tr>
                </thead>
                <tbody>
                  {members?.map((m) => (
                    <tr key={m.id} className="border-t">
                      <td className="p-4 font-medium whitespace-nowrap">
                        {m.full_name ?? "—"}
                      </td>
                      <td className="p-4 whitespace-nowrap">{m.email ?? "—"}</td>
                      <td className="p-4 capitalize whitespace-nowrap">{m.role}</td>
                      <td className="p-4">
                        {m.role !== "owner" && (
                          <TeamRowActions
                            memberId={m.id}
                            memberName={m.full_name ?? m.email ?? "this member"}
                          />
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