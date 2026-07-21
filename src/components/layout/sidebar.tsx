"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";
import { navigation } from "@/constants/navigation";
import { createClient } from "@/lib/supabase/client";

export default function Sidebar({
  mobileOpen,
  onClose,
}: {
  mobileOpen: boolean;
  onClose: () => void;
}) {
  const pathname = usePathname();
  const supabase = createClient();
  const [orgName, setOrgName] = useState<string | null>(null);

  useEffect(() => {
    async function loadOrgName() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const { data: membership } = await supabase
        .from("org_members")
        .select("organizations(name)")
        .eq("user_id", user.id)
        .maybeSingle();

      const name = (membership?.organizations as any)?.name;
      if (name) setOrgName(name);
    }
    loadOrgName();
  }, []);

  // Close the mobile menu automatically whenever the route changes
  useEffect(() => {
    onClose();
  }, [pathname]);

  const sidebarContent = (
    <>
      <div className="p-6 border-b border-slate-800 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">🚲 CycleFlow ERP</h1>
          <p className="text-slate-400 text-sm mt-1">{orgName ?? "Loading..."}</p>
        </div>
        <button onClick={onClose} className="md:hidden text-slate-400 hover:text-white">
          <X size={22} />
        </button>
      </div>

      <nav className="flex-1 p-4 overflow-y-auto">
        <div className="space-y-2">
          {navigation.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.title}
                href={item.href}
                className={`flex items-center gap-3 rounded-xl px-4 py-3 transition ${
                  active ? "bg-blue-600 text-white" : "hover:bg-slate-800 text-slate-300"
                }`}
              >
                <Icon className="w-5 h-5" />
                <span>{item.title}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      <div className="border-t border-slate-800 p-4">
        <p className="text-xs text-slate-500">Version 1.0</p>
      </div>
    </>
  );

  return (
    <>
      {/* Desktop: always visible, static */}
      <aside className="hidden md:flex w-72 min-h-screen bg-slate-900 text-white flex-col">
        {sidebarContent}
      </aside>

      {/* Mobile: slide-in overlay */}
      {mobileOpen && (
        <div className="md:hidden fixed inset-0 z-40 flex">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={onClose}
          />
          <aside className="relative w-72 min-h-screen bg-slate-900 text-white flex flex-col z-50">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}