import AppLayout from "@/components/layout/app-layout";
import DashboardCards from "@/components/dashboard/dashboard-cards";

export default function DashboardPage() {
  return (
    <AppLayout>
      <div className="space-y-8">

        <div>
          <h1 className="text-3xl font-bold">
            Dashboard
          </h1>

          <p className="text-slate-500 mt-2">
            Welcome back to CycleFlow ERP
          </p>
        </div>

        <DashboardCards />

      </div>
    </AppLayout>
  );
}