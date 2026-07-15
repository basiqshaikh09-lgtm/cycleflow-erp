import StatCard from "./stat-card";
import {
  IndianRupee,
  Package,
  AlertTriangle,
  Wrench,
} from "lucide-react";

export default function DashboardCards() {
  return (
    <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-4">

      <StatCard
        title="Today's Sales"
        value="₹0"
        icon={<IndianRupee className="h-8 w-8 text-green-600" />}
      />

      <StatCard
        title="Total Products"
        value="0"
        icon={<Package className="h-8 w-8 text-blue-600" />}
      />

      <StatCard
        title="Low Stock"
        value="0"
        icon={<AlertTriangle className="h-8 w-8 text-orange-500" />}
      />

      <StatCard
        title="Pending Repairs"
        value="0"
        icon={<Wrench className="h-8 w-8 text-purple-600" />}
      />

    </div>
  );
}