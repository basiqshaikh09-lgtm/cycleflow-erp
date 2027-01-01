"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { X } from "lucide-react";
import { navigation } from "@/constants/navigation";
import { canAccess } from "@/lib/permissions";
import OrgSwitcher from "./org-switcher";

interface OrgOption {
  id: string;
  name: string;
  role: string;
}

export default function Sidebar({
  mobileOpen,
  onClose,
  orgId,
  orgName,
  role,
  allOrgs,
}: {
  mobileOpen: boolean;
  onClose: () => void;
  orgId: string;
  orgName: string;
  role: string | null;
  allOrgs: OrgOption[];
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [pressed, setPressed] = useState<string | null>(null);
  const readied = useRef(new Set<string>());

  useEffect(() => {
    setPressed(null);
    onClose();
  }, [pathname]);

  // one light request, only for the link the person is about to press (not for every link on the page)
  function ready(href: string) {
    if (href === pathname || readied.current.has(href)) return;
    readied.current.add(href);
    router.prefetch(href);
  }

  const visibleNav = navigation.filter((item) => canAccess(role, item.title));
  // /sales/123/edit belongs to Sales, /sales/pos to its own item: the longest match wins
  const current = visibleNav.map((n) => n.href).filter((h) => pathname === h || pathname.startsWith(`${h}/`)).sort((x, y) => y.length - x.length)[0];

  const sidebarContent = (
    <>
      <div className="px-4 py-4 border-b border-sidebar-border flex-shrink-0">
        <div className="flex items-center justify-between mb-2">
          <h1 className="text-base font-bold text-sidebar-foreground tracking-tight">🚲 CycleFlow</h1>
          <button onClick={onClose} className="md:hidden text-sidebar-foreground/60 hover:text-sidebar-foreground">
            <X size={20} />
          </button>
        </div>
        <OrgSwitcher orgId={orgId} orgName={orgName} allOrgs={allOrgs} />
      </div>

      <nav className="flex-1 min-h-0 px-2 py-2 overflow-y-auto">
        <div className="space-y-0.5">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = (pressed ?? current) === item.href;
            return (
              <Link prefetch={false}
                key={item.title}
                href={item.href}
                onPointerEnter={() => ready(item.href)}
                onTouchStart={() => ready(item.href)}
                onClick={(e) => { if (!e.metaKey && !e.ctrlKey && !e.shiftKey && item.href !== pathname) setPressed(item.href); }}
                className={`flex items-center gap-2.5 rounded-md px-3 py-2 text-sm transition ${
                  active ? "bg-brand text-brand-foreground font-medium" : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-foreground"
                }`}
              >
                <Icon className="w-4 h-4 flex-shrink-0" />
                <span className="truncate">{item.title}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      <div className="border-t border-sidebar-border px-4 py-3 flex-shrink-0">
        <p className="text-xs text-sidebar-foreground/60">Version 1.0</p>
      </div>
    </>
  );

  return (
    <>
      <aside className="hidden md:flex w-60 h-screen sticky top-0 self-start flex-shrink-0 z-30 bg-sidebar flex-col">
        {sidebarContent}
      </aside>
      {mobileOpen && (
        <div className="md:hidden fixed inset-0 z-40 flex">
          <div className="fixed inset-0 bg-black/50" onClick={onClose} />
          <aside className="relative w-60 h-full bg-sidebar flex flex-col z-50">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}