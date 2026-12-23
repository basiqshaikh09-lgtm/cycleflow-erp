import { getCurrentOrg } from "@/lib/get-current-org";
import { canAccess } from "@/lib/permissions";

// Guards every Purchases page (list, add, edit, details) in one place.
export default async function PurchasesLayout({ children }: { children: React.ReactNode }) {
  const { role } = await getCurrentOrg();
  if (!canAccess(role, "Purchases")) {
    return (
      <div className="bg-card border border-border rounded-lg p-6">
        <p className="text-muted-foreground text-xs">You don't have access to Purchases. Ask the shop owner if you need it.</p>
      </div>
    );
  }
  return <>{children}</>;
}
