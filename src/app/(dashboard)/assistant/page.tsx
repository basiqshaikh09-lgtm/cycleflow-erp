"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

interface Message {
  role: "user" | "assistant";
  text: string;
}

export default function AssistantPage() {
  const supabase = createClient();
  const [messages, setMessages] = useState<Message[]>([
    { role: "assistant", text: "Ask me things like: \"today's sales\", \"low stock\", \"top customers\", \"pending repairs\", \"revenue this month\", \"dead stock\"." },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);

  async function getOrgId(): Promise<string | null> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return null;
    const { data: org } = await supabase.from("organizations").select("id").eq("owner_id", user.id).maybeSingle();
    return org?.id ?? null;
  }

  async function answer(question: string, orgId: string): Promise<string> {
    const q = question.toLowerCase();

    if (q.includes("today") && q.includes("sale")) {
      const start = new Date();
      start.setHours(0, 0, 0, 0);
      const { data } = await supabase.from("sales_invoices").select("total").eq("organization_id", orgId).eq("type", "invoice").gte("created_at", start.toISOString());
      const total = (data ?? []).reduce((s, i) => s + Number(i.total), 0);
      return `Today's sales: ₹${total.toFixed(2)} across ${data?.length ?? 0} invoice(s).`;
    }

    if (q.includes("low stock") || q.includes("out of stock")) {
      const { data } = await supabase.from("products").select("name, stock, min_stock").eq("organization_id", orgId);
      const low = (data ?? []).filter((p) => p.stock <= p.min_stock);
      if (low.length === 0) return "No products are currently low on stock.";
      return `${low.length} product(s) are low on stock: ${low.slice(0, 8).map((p) => `${p.name} (${p.stock} left)`).join(", ")}${low.length > 8 ? "..." : ""}`;
    }

    if (q.includes("top customer")) {
      const { data } = await supabase.from("sales_invoices").select("customer_id, total, customers(name)").eq("organization_id", orgId).eq("type", "invoice");
      const totals: Record<string, { name: string; total: number }> = {};
      for (const inv of data ?? []) {
        if (!inv.customer_id) continue;
        const name = (inv.customers as any)?.name ?? "Unknown";
        if (!totals[inv.customer_id]) totals[inv.customer_id] = { name, total: 0 };
        totals[inv.customer_id].total += Number(inv.total);
      }
      const top = Object.values(totals).sort((a, b) => b.total - a.total).slice(0, 5);
      if (top.length === 0) return "No customer purchase data yet.";
      return "Top customers by spend: " + top.map((t) => `${t.name} (₹${t.total.toFixed(2)})`).join(", ");
    }

    if (q.includes("pending repair") || q.includes("repair status")) {
      const { data } = await supabase.from("repair_tickets").select("problem, status, customers(name)").eq("organization_id", orgId).not("status", "in", "(delivered,cancelled)");
      if (!data || data.length === 0) return "No pending repairs right now.";
      return `${data.length} pending repair(s): ` + data.slice(0, 6).map((r: any) => `${r.customers?.name} — ${r.problem} (${r.status})`).join("; ");
    }

    if (q.includes("revenue this month") || (q.includes("revenue") && q.includes("month"))) {
      const start = new Date();
      start.setDate(1);
      start.setHours(0, 0, 0, 0);
      const { data } = await supabase.from("sales_invoices").select("total").eq("organization_id", orgId).eq("type", "invoice").gte("created_at", start.toISOString());
      const total = (data ?? []).reduce((s, i) => s + Number(i.total), 0);
      return `Revenue so far this month: ₹${total.toFixed(2)}.`;
    }

    if (q.includes("dead stock") || q.includes("slow moving")) {
      const ninetyDaysAgo = new Date();
      ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);
      const { data: recentSaleItems } = await supabase
        .from("sales_invoice_items")
        .select("product_id, invoice_id, sales_invoices!inner(organization_id, created_at)")
        .eq("sales_invoices.organization_id", orgId)
        .gte("sales_invoices.created_at", ninetyDaysAgo.toISOString());

      const soldProductIds = new Set((recentSaleItems ?? []).map((i: any) => i.product_id));
      const { data: allProducts } = await supabase.from("products").select("name, stock, purchase_price").eq("organization_id", orgId).gt("stock", 0);
      const dead = (allProducts ?? []).filter((p: any) => !soldProductIds.has(p.id));

      if (dead.length === 0) return "No dead stock detected — everything has sold at least once in the last 90 days.";
      const value = dead.reduce((s: number, p: any) => s + p.stock * Number(p.purchase_price), 0);
      return `${dead.length} product(s) haven't sold in 90+ days, worth ₹${value.toFixed(2)} in unsold stock.`;
    }

    if (q.includes("gst")) {
      return "Check the full GST summary at Reports → GST Summary — I can only give quick answers here, not full statutory breakdowns.";
    }

    return "I can currently answer questions about: today's sales, low stock, top customers, pending repairs, this month's revenue, and dead stock. Try rephrasing using one of those topics.";
  }

  async function handleSend() {
    if (!input.trim()) return;
    const question = input.trim();
    setMessages((prev) => [...prev, { role: "user", text: question }]);
    setInput("");
    setLoading(true);

    const orgId = await getOrgId();
    if (!orgId) {
      setMessages((prev) => [...prev, { role: "assistant", text: "Couldn't find your organization." }]);
      setLoading(false);
      return;
    }

    const responseText = await answer(question, orgId);
    setMessages((prev) => [...prev, { role: "assistant", text: responseText }]);
    setLoading(false);
  }

  return (
    <div className="max-w-2xl space-y-4">
      <div>
        <h1 className="text-2xl md:text-3xl font-bold text-foreground">Ask CycleFlow</h1>
        <p className="text-muted-foreground text-sm">
          Ask questions about your business in plain language — answers are pulled live from your real data.
        </p>
      </div>

      <div className="bg-card border border-border rounded-2xl p-4 space-y-3 max-h-[500px] overflow-y-auto">
        {messages.map((m, i) => (
          <div key={i} className={m.role === "user" ? "text-right" : "text-left"}>
            <span className={`inline-block px-3 py-2 rounded-xl text-sm max-w-[85%] ${m.role === "user" ? "bg-black text-white" : "bg-muted text-foreground"}`}>
              {m.text}
            </span>
          </div>
        ))}
        {loading && <p className="text-sm text-muted-foreground">Thinking...</p>}
      </div>

      <div className="flex gap-2">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleSend()}
          placeholder="e.g. what's low on stock?"
          className="flex-1 border border-border bg-background text-foreground rounded-lg p-3"
        />
        <button onClick={handleSend} disabled={loading} className="bg-black text-white rounded-lg px-6 py-3 font-medium">
          Ask
        </button>
      </div>
    </div>
  );
}