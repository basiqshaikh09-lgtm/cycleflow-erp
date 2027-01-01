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

export default function NotificationsBell({ organizationId, showDues, showOffline }: { organizationId: string; showDues: boolean; showOffline: boolean }) {
  const supabase = createClient();
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);

  useEffect(() => {
    async function load() {
      const orgId = organizationId;

      const [{ data: lowStock }, { data: dueCustomers }, { data: readyRepairs }, { data: warrantyRepairs }, { data: offlineBills }] = await Promise.all([
        supabase.rpc("get_low_stock", { p_organization_id: orgId, p_limit: 8 }),
        showDues
          ? supabase.from("customers").select("id, name, pending_amount").eq("organization_id", orgId).gt("pending_amount", 0).order("pending_amount", { ascending: false }).limit(8)
          : Promise.resolve({ data: [] as { id: string; name: string; pending_amount: number }[] }),
        supabase.from("repair_tickets").select("id, problem, customers(name)").eq("organization_id", orgId).eq("status", "ready_for_delivery"),
        supabase.from("repair_tickets").select("id, problem, warranty_days, created_at, customers(name)").eq("organization_id", orgId).gt("warranty_days", 0),
        showOffline
          ? supabase.from("offline_bills").select("id, slip_no").eq("organization_id", orgId).eq("status", "attention").limit(5)
          : Promise.resolve({ data: [] as { id: string; slip_no: string }[] }),
      ]);

      const list: Notification[] = [];

      for (const b of offlineBills ?? []) {
        list.push({ id: `offline-${b.id}`, message: `Offline bill ${b.slip_no} needs attention`, href: "/sales/offline" });
      }

      for (const p of (lowStock ?? []) as { id: string; name: string; stock: number }[]) {
        list.push({ id: `stock-${p.id}`, message: `Low stock: ${p.name} (${p.stock} left)`, href: `/products?q=${encodeURIComponent(p.name)}` });
      }
      for (const c of dueCustomers ?? []) {
        list.push({ id: `due-${c.id}`, message: `${c.name} owes ₹${c.pending_amount}`, href: "/sales/dues" });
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
  }, [organizationId, showDues, showOffline]);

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
                <Link prefetch={false} key={n.id} href={n.href} onClick={() => setOpen(false)} className="block px-4 py-2 text-sm hover:bg-muted border-b border-border last:border-b-0 text-foreground">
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