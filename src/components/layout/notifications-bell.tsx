"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

interface Notification {
  id: string;
  message: string;
  href: string;
}

export default function NotificationsBell() {
  const supabase = createClient();
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data: membership } = await supabase
        .from("org_members")
        .select("organization_id")
        .eq("user_id", user.id)
        .maybeSingle();

      if (!membership) return;
      const orgId = membership.organization_id;

      const [{ data: lowStock }, { data: dueCustomers }, { data: readyRepairs }, { data: warrantyRepairs }] = await Promise.all([
        supabase.from("products").select("id, name, stock, min_stock").eq("organization_id", orgId),
        supabase.from("customers").select("id, name, pending_amount").eq("organization_id", orgId).gt("pending_amount", 0),
        supabase.from("repair_tickets").select("id, problem, customers(name)").eq("organization_id", orgId).eq("status", "ready_for_delivery"),
        supabase.from("repair_tickets").select("id, problem, warranty_days, created_at, customers(name)").eq("organization_id", orgId).gt("warranty_days", 0),
      ]);

      const list: Notification[] = [];

      for (const p of (lowStock ?? []).filter((p) => p.stock <= p.min_stock)) {
        list.push({ id: `stock-${p.id}`, message: `Low stock: ${p.name} (${p.stock} left)`, href: "/products" });
      }
      for (const c of dueCustomers ?? []) {
        list.push({ id: `due-${c.id}`, message: `${c.name} owes ₹${c.pending_amount}`, href: "/customers" });
      }
      for (const r of readyRepairs ?? []) {
        list.push({ id: `ready-${r.id}`, message: `Ready for pickup: ${(r.customers as any)?.name} — ${r.problem}`, href: `/repairs/${r.id}` });
      }
      for (const w of warrantyRepairs ?? []) {
        const warrantyEnd = new Date(new Date(w.created_at).getTime() + w.warranty_days * 86400000);
        const daysLeft = Math.ceil((warrantyEnd.getTime() - Date.now()) / 86400000);
        if (daysLeft >= 0 && daysLeft <= 7) {
          list.push({ id: `warranty-${w.id}`, message: `Warranty expiring in ${daysLeft}d: ${(w.customers as any)?.name}`, href: `/repairs/${w.id}` });
        }
      }

      setNotifications(list.slice(0, 15));
    }
    load();
  }, []);

  return (
    <div className="relative">
      <button onClick={() => setOpen((v) => !v)} className="relative text-muted-foreground hover:text-foreground">
        <Bell size={22} />
        {notifications.length > 0 && (
          <span className="absolute -top-1 -right-1 bg-red-600 text-white text-[10px] rounded-full w-4 h-4 flex items-center justify-center">
            {notifications.length > 9 ? "9+" : notifications.length}
          </span>
        )}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-10 bg-popover border border-border rounded-xl shadow-lg py-2 w-72 z-20 max-h-96 overflow-y-auto">
            {notifications.length === 0 ? (
              <p className="p-4 text-sm text-muted-foreground">No alerts right now.</p>
            ) : (
              notifications.map((n) => (
                <Link key={n.id} href={n.href} onClick={() => setOpen(false)} className="block px-4 py-2 text-sm hover:bg-muted border-b border-border last:border-b-0 text-foreground">
                  {n.message}
                </Link>
              ))
            )}
          </div>
        </>
      )}
    </div>
  );
}