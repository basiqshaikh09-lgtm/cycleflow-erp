import { getCurrentOrg } from "@/lib/get-current-org";
import { canManageCatalogue } from "@/lib/permissions";

export default async function CouponsLayout({ children }: { children: React.ReactNode }) {
  const { role } = await getCurrentOrg();
  if (!canManageCatalogue(role)) {
    return (
      <div className="bg-card border border-border rounded-lg p-6">
        <p className="text-muted-foreground text-xs">You don't have access to Coupons. Ask the shop owner if you need it.</p>
      </div>
    );
  }
  return <>{children}</>;
}
