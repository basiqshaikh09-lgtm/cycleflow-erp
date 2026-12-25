"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut, User, Menu, Search, X } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import NotificationsBell from "./notifications-bell";
import ThemeToggle from "@/components/theme-toggle";
import { canAccess } from "@/lib/permissions";
import { isOnline } from "@/lib/connection";
import { listBills } from "@/lib/offline-store";
import { forgetBillingPage } from "@/lib/offline-page";

const SEARCH_HINT = "Search bills, products, customers, phone, barcode…";

export default function Navbar({
  onMenuClick,
  orgName,
  orgId,
  role,
}: {
  onMenuClick: () => void;
  orgName: string | null;
  orgId: string;
  role: string | null;
}) {
  const router = useRouter();
  const supabase = createClient();
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  async function handleSignOut() {
    if (!isOnline()) { toast.error("Logging out needs the internet."); return; }
    const waiting = (await listBills()).length;
    if (waiting > 0 && !window.confirm(`${waiting === 1 ? "1 bill is not uploaded yet. It stays safe on this computer, but uploads" : `${waiting} bills are not uploaded yet. They stay safe on this computer, but upload`} only after someone from the shop logs in here again. Log out anyway?`)) return;
    await forgetBillingPage(); // products, customers and the saved page do not stay on this computer
    await supabase.auth.signOut();
    toast.success("Signed out.");
    router.push("/login");
    router.refresh();
  }

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    const term = searchTerm.trim();
    if (term) {
      setMobileSearchOpen(false);
      router.push(`/search?q=${encodeURIComponent(term)}`);
    }
  }

  return (
    <header className="relative h-12 bg-card border-b border-border px-4 md:px-6 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <button onClick={onMenuClick} aria-label="Open menu" className="md:hidden text-muted-foreground hover:text-foreground flex-shrink-0">
          <Menu size={20} />
        </button>
        <h2 className="font-semibold text-sm truncate hidden sm:block text-foreground">{orgName ?? "CycleFlow ERP"}</h2>
      </div>

      <form onSubmit={handleSearchSubmit} className="flex-1 max-w-md hidden md:block" role="search">
        <div className="relative">
          <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <label htmlFor="global-search" className="sr-only">Search</label>
          <input
            id="global-search"
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={SEARCH_HINT}
            className="w-full border border-border bg-background text-foreground rounded-md pl-8 pr-3 py-1.5 text-xs"
          />
        </div>
      </form>

      <div className="flex items-center gap-4 flex-shrink-0">
        <button
          onClick={() => setMobileSearchOpen((v) => !v)}
          aria-label={mobileSearchOpen ? "Close search" : "Search"}
          className="md:hidden text-muted-foreground hover:text-foreground"
        >
          {mobileSearchOpen ? <X size={18} /> : <Search size={18} />}
        </button>
        <ThemeToggle />
        <NotificationsBell organizationId={orgId} showDues={canAccess(role, "Customers")} showOffline={canAccess(role, "Sales")} />

        <div className="relative">
          <button onClick={() => setMenuOpen((v) => !v)} aria-label="Account menu" className="flex items-center gap-2 text-muted-foreground hover:text-foreground">
            <div className="bg-brand text-brand-foreground rounded-full p-1.5">
              <User size={14} />
            </div>
          </button>

          {menuOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
              <div className="absolute right-0 top-10 bg-popover border border-border rounded-lg shadow-lg py-1 w-40 z-20">
                <button onClick={handleSignOut} className="w-full flex items-center gap-2 px-3 py-2 text-xs text-red-600 hover:bg-muted">
                  <LogOut size={14} />
                  Sign Out
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {mobileSearchOpen && (
        <form
          onSubmit={handleSearchSubmit}
          role="search"
          className="md:hidden absolute left-0 right-0 top-full z-30 bg-card border-b border-border px-4 py-2 shadow-sm"
        >
          <div className="relative">
            <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <label htmlFor="global-search-mobile" className="sr-only">Search</label>
            <input
              id="global-search-mobile"
              type="search"
              autoFocus
              enterKeyHint="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={SEARCH_HINT}
              className="w-full border border-border bg-background text-foreground rounded-md pl-8 pr-3 py-2 text-sm"
            />
          </div>
        </form>
      )}
    </header>
  );
}
