import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";
import { fetchAll } from "@/lib/fetch-all";
import { todayIST } from "@/lib/dates";
import BalancesForm from "./balances-form";
import DuesSection, { type Due, type Party } from "./dues-section";

export default async function OpeningBalancesPage() {
  const { supabase, org, role } = await getCurrentOrg();
  if (role !== "owner" && role !== "admin") {
    return <div className="bg-card border border-border rounded-lg p-6"><p className="text-muted-foreground text-xs">Only the owner or an admin can set opening balances.</p></div>;
  }

  const [{ data, error }, customers, suppliers] = await Promise.all([
    supabase.rpc("get_opening_balances", { p_organization_id: org.id }),
    fetchAll<Party>((from, to) => supabase.from("customers").select("id, name, phone").eq("organization_id", org.id).order("name").order("id").range(from, to)),
    fetchAll<Party>((from, to) => supabase.from("suppliers").select("id, name, phone").eq("organization_id", org.id).order("name").order("id").range(from, to)),
  ]);
  const b = data as {
    saved: boolean; as_on: string; cash: number; bank: number; stock_value: number; suggested_stock: number;
    products_without_cost: number; customers: Due[]; suppliers: Due[];
  } | null;

  return (
    <div className="max-w-2xl space-y-4">
      <div>
        <Link prefetch={false} href="/settings" className="text-xs text-brand">← Back to Settings</Link>
        <h1 className="text-xl font-bold text-foreground mt-1">Opening Balances</h1>
        <p className="text-muted-foreground text-xs">
          For a shop that was already running before CycleFlow. Enter what you had, and who owed whom, on the day you started. Do this once.
        </p>
      </div>

      {error || !b ? (
        <div className="bg-card border border-border rounded-lg p-6"><p className="text-red-600 text-xs">Could not load opening balances. Please try again.</p></div>
      ) : (
        <>
          <BalancesForm
            key={`${b.as_on}-${b.cash}-${b.bank}-${b.stock_value}`}
            orgId={org.id}
            today={todayIST()}
            saved={b.saved}
            asOn={b.as_on}
            cash={Number(b.cash)}
            bank={Number(b.bank)}
            stock={Number(b.stock_value)}
            suggestedStock={Number(b.suggested_stock)}
            productsWithoutCost={Number(b.products_without_cost)}
          />
          <DuesSection orgId={org.id} kind="customer" title="Customers who already owe you" hint="Old udhaar from before CycleFlow. Collect it later from Sales → Dues." parties={customers} dues={b.customers} />
          <DuesSection orgId={org.id} kind="supplier" title="Suppliers you already owe" hint="Old supplier bills not yet paid. Pay them later from Purchases." parties={suppliers} dues={b.suppliers} />
          <p className="text-[11px] text-muted-foreground">
            These are not counted as sales or purchases, so GST and Profit &amp; Loss don&apos;t change. The other side goes to Owner&apos;s Equity. Loans, shop furniture and unused GST credit are not covered here: ask your accountant.
          </p>
        </>
      )}
    </div>
  );
}
