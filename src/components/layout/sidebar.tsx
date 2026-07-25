"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";
import { navigation } from "@/constants/navigation";

const ADMIN_ONLY_TITLES = ["Team", "Settings"];

export default function Sidebar({
  mobileOpen,
  onClose,
  orgName,
  role,
}: {
  mobileOpen: boolean;
  onClose: () => void;
  orgName: string | null;
  role: string | null;
}) {
  const pathname = usePathname();

  useEffect(() => {
    onClose();
  }, [pathname]);

  const isAdmin = role === "owner" || role === "admin";
  const visibleNav = navigation.filter(
    (item) => !ADMIN_ONLY_TITLES.includes(item.title) || isAdmin
  );

  const sidebarContent = (
    <>
      <div className="px-4 py-4 border-b border-sidebar-border flex items-center justify-between">
        <div className="min-w-0">
          <h1 className="text-base font-bold text-sidebar-foreground tracking-tight">🚲 CycleFlow</h1>
          <p className="text-sidebar-foreground/60 text-xs mt-0.5 truncate">{orgName ?? "Loading..."}</p>
        </div>
        <button onClick={onClose} className="md:hidden text-sidebar-foreground/60 hover:text-sidebar-foreground">
          <X size={20} />
        </button>
      </div>

      <nav className="flex-1 px-2 py-2 overflow-y-auto">
        <div className="space-y-0.5">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.title}
                href={item.href}
                className={`flex items-center gap-2.5 rounded-md px-3 py-2 text-sm transition ${
                  active
                    ? "bg-brand text-brand-foreground font-medium"
                    : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-foreground"
                }`}
              >
                <Icon className="w-4 h-4 flex-shrink-0" />
                <span className="truncate">{item.title}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      <div className="border-t border-sidebar-border px-4 py-3">
        <p className="text-xs text-sidebar-foreground/40">Version 1.0</p>
      </div>
    </>
  );

  return (
    <>
      <aside className="hidden md:flex w-60 min-h-screen bg-sidebar flex-col">
        {sidebarContent}
      </aside>
      {mobileOpen && (
        <div className="md:hidden fixed inset-0 z-40 flex">
          <div className="fixed inset-0 bg-black/50" onClick={onClose} />
          <aside className="relative w-60 min-h-screen bg-sidebar flex flex-col z-50">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}