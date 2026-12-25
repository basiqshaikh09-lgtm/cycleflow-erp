"use client";

import { useState } from "react";
import { Sparkles, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { fetchAll } from "@/lib/fetch-all";

interface Message {
  role: "user" | "assistant";
  text: string;
}

export default function AskCycleFlowWidget({ organizationId }: { organizationId: string }) {
  const supabase = createClient();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    { role: "assistant", text: "Ask me things like:\n\u2022 today's sales\n\u2022 why did sales fall\n\u2022 low stock\n\u2022 dead stock\n\u2022 inactive customers\n\u2022 repairs taking too long\n\u2022 top customers\n\u2022 revenue this month" },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);

  async function answerWhySalesFell(orgId: string): Promise<string> {
    const now = new Date();
    const periodBStart = new Date(now);
    periodBStart.setDate(periodBStart.getDate() - 30);
    const periodAStart = new Date(now);
    periodAStart.setDate(periodAStart.getDate() - 60);

    const invoices = await fetchAll<{ id: string; total: number; created_at: string }>((from, to) =>
      supabase
        .from("sales_invoices")
        .select("id, total, created_at")
        .eq("organization_id", orgId)
        .eq("type", "invoice")
        .gte("created_at", periodAStart.toISOString())
        .order("id")
        .range(from, to)
    );

    const revenueA = (invoices ?? [])
      .filter((i) => new Date(i.created_at) < periodBStart)
      .reduce((s, i) => s + Number(i.total), 0);
    const revenueB = (invoices ?? [])
      .filter((i) => new Date(i.created_at) >= periodBStart)
      .reduce((s, i) => s + Number(i.total), 0);

    if (revenueA === 0) {
      return "Not enough sales history yet to compare periods (need at least 30 days of prior data).";
    }

    const pctChange = ((revenueB - revenueA) / revenueA) * 100;

    if (pctChange >= -5) {
      return `Finding: Sales haven't meaningfully fallen.\n\nEvidence: Last 30 days: \u20b9${revenueB.toFixed(2)} vs. the 30 days before that: \u20b9${revenueA.toFixed(2)} (${pctChange >= 0 ? "+" : ""}${pctChange.toFixed(1)}%).\n\nNo action needed based on this comparison.`;
    }

    const items = await fetchAll<any>((from, to) =>
      supabase
        .from("sales_invoice_items")
        .select("id, product_id, quantity, products(name, stock, min_stock), sales_invoices!inner(organization_id, type, created_at)")
        .eq("sales_invoices.organization_id", orgId)
        .eq("sales_invoices.type", "invoice")
        .gte("sales_invoices.created_at", periodAStart.toISOString())
        .order("id")
        .range(from, to)
    );

    const qtyA: Record<string, { name: string; qty: number; stock: number; min_stock: number }> = {};
    const qtyB: Record<string, number> = {};

    for (const item of items ?? []) {
      const invDate = new Date((item.sales_invoices as any).created_at);
      const pid = item.product_id;
      const name = (item.products as any)?.name ?? "Unknown";
      if (invDate < periodBStart) {
        if (!qtyA[pid]) qtyA[pid] = { name, qty: 0, stock: (item.products as any)?.stock ?? 0, min_stock: (item.products as any)?.min_stock ?? 0 };
        qtyA[pid].qty += item.quantity;
      } else {
        qtyB[pid] = (qtyB[pid] ?? 0) + item.quantity;
      }
    }

    const declines = Object.entries(qtyA)
      .map(([pid, a]) => ({ ...a, delta: (qtyB[pid] ?? 0) - a.qty }))
      .filter((d) => d.delta < 0)
      .sort((a, b) => a.delta - b.delta)
      .slice(0, 3);

    let evidence = declines.length > 0
      ? declines.map((d) => `${d.name}: ${d.qty} \u2192 ${d.qty + d.delta} units sold (${d.stock <= d.min_stock ? "currently low/out of stock" : `${d.stock} in stock`})`).join("\n")
      : "No single product stands out \u2014 the decline looks spread across the catalog.";

    const stockIssue = declines.some((d) => d.stock <= d.min_stock);

    return `Finding: Sales dropped ${Math.abs(pctChange).toFixed(1)}% over the last 30 days.\n\nEvidence: Last 30 days: \u20b9${revenueB.toFixed(2)} vs. prior 30 days: \u20b9${revenueA.toFixed(2)}.\nBiggest declining products:\n${evidence}\n\nRecommendation: ${stockIssue ? "One or more of your biggest-declining products is low or out of stock \u2014 restocking it is the most likely lever." : "Consider whether a competitor, season, or pricing change affected these specific products."}`;
  }

  async function answerInactiveCustomers(orgId: string): Promise<string> {
    const { data: invoices } = await supabase
      .from("sales_invoices")
      .select("customer_id, created_at, total, customers(name)")
      .eq("organization_id", orgId)
      .eq("type", "invoice")
      .not("customer_id", "is", null)
      .order("created_at", { ascending: false })
      .limit(3000);

    const byCustomer: Record<string, { name: string; last: Date; spend: number }> = {};
    for (const inv of invoices ?? []) {
      if (!inv.customer_id) continue;
      const date = new Date(inv.created_at);
      const name = (inv.customers as any)?.name ?? "Unknown";
      if (!byCustomer[inv.customer_id]) byCustomer[inv.customer_id] = { name, last: date, spend: 0 };
      if (date > byCustomer[inv.customer_id].last) byCustomer[inv.customer_id].last = date;
      byCustomer[inv.customer_id].spend += Number(inv.total);
    }

    const sixtyDaysAgo = new Date();
    sixtyDaysAgo.setDate(sixtyDaysAgo.getDate() - 60);

    const inactive = Object.values(byCustomer)
      .filter((c) => c.last < sixtyDaysAgo)
      .sort((a, b) => a.last.getTime() - b.last.getTime())
      .slice(0, 8);

    if (inactive.length === 0) {
      return "No previously active customers have gone quiet for 60+ days \u2014 good retention right now.";
    }

    const list = inactive.map((c) => {
      const daysAgo = Math.floor((Date.now() - c.last.getTime()) / 86400000);
      return `${c.name} \u2014 last bought ${daysAgo}d ago (\u20b9${c.spend.toFixed(0)} lifetime)`;
    }).join("\n");

    return `Finding: ${inactive.length} previously active customer(s) haven't purchased in 60+ days.\n\nEvidence:\n${list}\n\nRecommendation: A quick WhatsApp or call to your highest lifetime-spend names on this list is usually the best return on effort.`;
  }

  async function answerSlowRepairs(orgId: string): Promise<string> {
    const { data } = await supabase
      .from("repair_tickets")
      .select("problem, status, created_at, customers(name)")
      .eq("organization_id", orgId)
      .not("status", "in", "(delivered,cancelled)");

    const fiveDaysAgo = new Date();
    fiveDaysAgo.setDate(fiveDaysAgo.getDate() - 5);

    const slow = (data ?? [])
      .filter((r) => new Date(r.created_at) < fiveDaysAgo)
      .map((r) => ({ ...r, days: Math.floor((Date.now() - new Date(r.created_at).getTime()) / 86400000) }))
      .sort((a, b) => b.days - a.days)
      .slice(0, 8);

    if (slow.length === 0) {
      return "No repairs have been sitting open for more than 5 days right now.";
    }

    const list = slow.map((r: any) => `${r.customers?.name} \u2014 ${r.problem} (${r.days}d, status: ${r.status.replace(/_/g, " ")})`).join("\n");

    return `Finding: ${slow.length} repair(s) have been open for more than 5 days.\n\nEvidence:\n${list}\n\nRecommendation: Worth checking these specifically for a parts-availability or scheduling bottleneck.`;
  }

  async function answer(question: string, orgId: string): Promise<string> {
    const q = question.toLowerCase();

    if (q.includes("why") && q.includes("sales") && (q.includes("fell") || q.includes("drop") || q.includes("down") || q.includes("decreas") || q.includes("declin"))) {
      return answerWhySalesFell(orgId);
    }

    if (q.includes("inactive") || q.includes("haven't purchased") || q.includes("havent purchased") || q.includes("haven't bought") || q.includes("havent bought") || q.includes("stopped buying")) {
      return answerInactiveCustomers(orgId);
    }

    if (q.includes("taking too long") || q.includes("slow repair") || q.includes("stuck repair") || q.includes("delayed repair") || q.includes("overdue repair")) {
      return answerSlowRepairs(orgId);
    }

    if (q.includes("today") && q.includes("sale")) {
      const start = new Date();
      start.setHours(0, 0, 0, 0);
      const data = await fetchAll<{ id: string; total: number }>((from, to) => supabase.from("sales_invoices").select("id, total").eq("organization_id", orgId).eq("type", "invoice").gte("created_at", start.toISOString()).order("id").range(from, to));
      const total = (data ?? []).reduce((s, i) => s + Number(i.total), 0);
      return `Today's sales: \u20b9${total.toFixed(2)} across ${data?.length ?? 0} invoice(s).`;
    }

    if (q.includes("low stock") || q.includes("out of stock")) {
      const { data } = await supabase.rpc("get_low_stock", { p_organization_id: orgId, p_limit: 8 });
      const low = (data ?? []) as { name: string; stock: number; total: number }[];
      const lowCount = Number(low[0]?.total ?? 0);
      if (low.length === 0) return "No products are currently low on stock.";
      return `${lowCount} product(s) are low on stock: ${low.slice(0, 8).map((p) => `${p.name} (${p.stock} left)`).join(", ")}${lowCount > 8 ? "..." : ""}`;
    }

    if (q.includes("top customer")) {
      const data = await fetchAll<any>((from, to) => supabase.from("sales_invoices").select("id, customer_id, total, customers(name)").eq("organization_id", orgId).eq("type", "invoice").order("id").range(from, to));
      const totals: Record<string, { name: string; total: number }> = {};
      for (const inv of data ?? []) {
        if (!inv.customer_id) continue;
        const name = (inv.customers as any)?.name ?? "Unknown";
        if (!totals[inv.customer_id]) totals[inv.customer_id] = { name, total: 0 };
        totals[inv.customer_id].total += Number(inv.total);
      }
      const top = Object.values(totals).sort((a, b) => b.total - a.total).slice(0, 5);
      if (top.length === 0) return "No customer purchase data yet.";
      return "Top customers by spend: " + top.map((t) => `${t.name} (\u20b9${t.total.toFixed(2)})`).join(", ");
    }

    if (q.includes("pending repair") || q.includes("repair status")) {
      const { data } = await supabase.from("repair_tickets").select("problem, status, customers(name)").eq("organization_id", orgId).not("status", "in", "(delivered,cancelled)");
      if (!data || data.length === 0) return "No pending repairs right now.";
      return `${data.length} pending repair(s): ` + data.slice(0, 6).map((r: any) => `${r.customers?.name} \u2014 ${r.problem} (${r.status})`).join("; ");
    }

    if (q.includes("revenue this month") || (q.includes("revenue") && q.includes("month"))) {
      const start = new Date();
      start.setDate(1);
      start.setHours(0, 0, 0, 0);
      const data = await fetchAll<{ id: string; total: number }>((from, to) => supabase.from("sales_invoices").select("id, total").eq("organization_id", orgId).eq("type", "invoice").gte("created_at", start.toISOString()).order("id").range(from, to));
      const total = (data ?? []).reduce((s, i) => s + Number(i.total), 0);
      return `Revenue so far this month: \u20b9${total.toFixed(2)}.`;
    }

    if (q.includes("dead stock") || q.includes("slow moving")) {
      const ninetyDaysAgo = new Date();
      ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);
      const recentSaleItems = await fetchAll<any>((from, to) =>
        supabase
          .from("sales_invoice_items")
          .select("id, product_id, sales_invoices!inner(organization_id, type, created_at)")
          .eq("sales_invoices.organization_id", orgId)
          .eq("sales_invoices.type", "invoice")
          .gte("sales_invoices.created_at", ninetyDaysAgo.toISOString())
          .order("id")
          .range(from, to)
      );

      const soldProductIds = new Set((recentSaleItems ?? []).map((i: any) => i.product_id));
      const allProducts = await fetchAll<any>((from, to) => supabase.from("products").select("id, name, stock, purchase_price").eq("organization_id", orgId).gt("stock", 0).order("id").range(from, to));
      const dead = (allProducts ?? []).filter((p: any) => !soldProductIds.has(p.id));

      if (dead.length === 0) return "No dead stock detected \u2014 everything has sold at least once in the last 90 days.";
      const value = dead.reduce((s: number, p: any) => s + p.stock * Number(p.purchase_price), 0);
      return `Finding: ${dead.length} product(s) haven't sold in 90+ days.\n\nEvidence: Worth \u20b9${value.toFixed(2)} in unsold stock, currently tying up cash.\n\nRecommendation: Consider a clearance discount or checking if these should still be reordered from your supplier.`;
    }

    if (q.includes("gst")) {
      return "Check the full GST summary at Reports \u2192 GST Summary.";
    }

    return "I can answer: today's sales, why sales fell, low stock, dead stock, inactive customers, repairs taking too long, top customers, this month's revenue.";
  }

  async function handleSend() {
    if (!input.trim()) return;
    const question = input.trim();
    setMessages((prev) => [...prev, { role: "user", text: question }]);
    setInput("");
    setLoading(true);

    const responseText = await answer(question, organizationId).catch(() => "Sorry, I couldn't read that just now. Please try again.");
    setMessages((prev) => [...prev, { role: "assistant", text: responseText }]);
    setLoading(false);
  }

  return (
    <>
      <button
        onClick={() => setOpen((v) => !v)}
        className="fixed bottom-6 right-6 z-40 bg-primary text-primary-foreground rounded-full w-14 h-14 flex items-center justify-center shadow-lg hover:scale-105 transition"
        title="Ask CycleFlow"
      >
        {open ? <X size={22} /> : <Sparkles size={22} />}
      </button>

      {open && (
        <div className="fixed bottom-24 right-6 z-40 w-80 sm:w-96 bg-card border border-border rounded-2xl shadow-2xl flex flex-col max-h-[70vh]">
          <div className="p-4 border-b border-border">
            <h3 className="font-semibold text-foreground flex items-center gap-2">
              <Sparkles size={16} /> Ask CycleFlow
            </h3>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {messages.map((m, i) => (
              <div key={i} className={m.role === "user" ? "text-right" : "text-left"}>
                <span className={`inline-block px-3 py-2 rounded-xl text-sm max-w-[85%] whitespace-pre-line ${m.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted text-foreground"}`}>
                  {m.text}
                </span>
              </div>
            ))}
            {loading && <p className="text-sm text-muted-foreground">Thinking...</p>}
          </div>

          <div className="p-3 border-t border-border flex gap-2">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSend()}
              placeholder="Ask something..."
              className="flex-1 border border-border bg-background text-foreground rounded-lg p-2 text-sm"
            />
            <button onClick={handleSend} disabled={loading} className="bg-primary text-primary-foreground rounded-lg px-3 py-2 text-sm font-medium">
              Send
            </button>
          </div>
        </div>
      )}
    </>
  );
}