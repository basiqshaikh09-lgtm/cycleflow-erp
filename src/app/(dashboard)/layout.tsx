import { getCurrentOrg } from "@/lib/get-current-org";
import DashboardShell from "@/components/layout/dashboard-shell";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { org, role, userName, allOrgs } = await getCurrentOrg();

  return (
    <DashboardShell orgId={org.id} orgName={org.name} role={role} userName={userName} allOrgs={allOrgs}>
      {children}
    </DashboardShell>
  );
}