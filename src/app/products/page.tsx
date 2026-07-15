import AppLayout from "@/components/layout/app-layout";

export default function ProductsPage() {
  return (
    <AppLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold">
            Products
          </h1>

          <p className="text-slate-500">
            Manage all products in your organization.
          </p>
        </div>

        <div className="rounded-2xl border bg-white p-8">
          <p className="text-slate-600">
            Product table coming in the next sprint...
          </p>
        </div>
      </div>
    </AppLayout>
  );
}