import { getCurrentOrg } from "@/lib/get-current-org";
import DashboardShell from "@/components/layout/dashboard-shell";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { org, role, allOrgs } = await getCurrentOrg();

  return (
    <DashboardShell orgId={org.id} orgName={org.name} role={role} allOrgs={allOrgs}>
      {children}
    </DashboardShell>
  );
}