"use client";

import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";

interface Props {
  salesTrend: { date: string; total: number }[];
  topProducts: { name: string; quantity: number }[];
}

export default function ReportsCharts({ salesTrend, topProducts }: Props) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <div className="bg-card border border-border rounded-lg p-4">
        <h2 className="font-semibold mb-3 text-xs text-foreground">Sales Trend (30 days)</h2>
        {salesTrend.length === 0 ? (
          <p className="text-muted-foreground text-xs">No sales data yet.</p>
        ) : (
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={salesTrend}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="date" tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} />
              <YAxis tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} />
              <Tooltip contentStyle={{ backgroundColor: "var(--popover)", borderColor: "var(--border)", fontSize: 12 }} />
              <Line type="monotone" dataKey="total" stroke="var(--brand)" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>

      <div className="bg-card border border-border rounded-lg p-4">
        <h2 className="font-semibold mb-3 text-xs text-foreground">Top Selling Products</h2>
        {topProducts.length === 0 ? (
          <p className="text-muted-foreground text-xs">No sales data yet.</p>
        ) : (
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={topProducts} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis type="number" tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} />
              <YAxis dataKey="name" type="category" width={90} tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} />
              <Tooltip contentStyle={{ backgroundColor: "var(--popover)", borderColor: "var(--border)", fontSize: 12 }} />
              <Bar dataKey="quantity" fill="var(--brand)" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}