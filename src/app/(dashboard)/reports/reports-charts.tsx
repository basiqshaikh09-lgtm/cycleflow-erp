"use client";

import {
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

interface Props {
  salesTrend: { date: string; total: number }[];
  topProducts: { name: string; quantity: number }[];
}

export default function ReportsCharts({ salesTrend, topProducts }: Props) {
  return (
    <div className="grid grid-cols-2 gap-6">
      <div className="bg-white rounded-2xl border p-6">
        <h2 className="font-semibold mb-4">Sales Trend (30 days)</h2>
        {salesTrend.length === 0 ? (
          <p className="text-slate-500 text-sm">No sales data yet.</p>
        ) : (
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={salesTrend}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="date" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 12 }} />
              <Tooltip />
              <Line
                type="monotone"
                dataKey="total"
                stroke="#000000"
                strokeWidth={2}
                dot={false}
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>

      <div className="bg-white rounded-2xl border p-6">
        <h2 className="font-semibold mb-4">Top Selling Products</h2>
        {topProducts.length === 0 ? (
          <p className="text-slate-500 text-sm">No sales data yet.</p>
        ) : (
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={topProducts} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis type="number" tick={{ fontSize: 12 }} />
              <YAxis
                dataKey="name"
                type="category"
                width={100}
                tick={{ fontSize: 12 }}
              />
              <Tooltip />
              <Bar dataKey="quantity" fill="#000000" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}