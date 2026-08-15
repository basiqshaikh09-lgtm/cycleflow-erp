"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut, User, Menu, Search } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import NotificationsBell from "./notifications-bell";
import ThemeToggle from "@/components/theme-toggle";

export default function Navbar({
  onMenuClick,
  orgName,
  orgId,
}: {
  onMenuClick: () => void;
  orgName: string | null;
  orgId: string;
}) {
  const router = useRouter();
  const supabase = createClient();
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");

  async function handleSignOut() {
    await supabase.auth.signOut();
    toast.success("Signed out.");
    router.push("/login");
    router.refresh();
  }

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (searchTerm.trim()) {
      router.push(`/search?q=${encodeURIComponent(searchTerm.trim())}`);
    }
  }

  return (
    <header className="h-12 bg-card border-b border-border px-4 md:px-6 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <button onClick={onMenuClick} aria-label="Open menu" className="md:hidden text-muted-foreground hover:text-foreground flex-shrink-0">
          <Menu size={20} />
        </button>
        <h2 className="font-semibold text-sm truncate hidden sm:block text-foreground">{orgName ?? "CycleFlow ERP"}</h2>
      </div>

      <form onSubmit={handleSearchSubmit} className="flex-1 max-w-sm hidden md:block" role="search">
        <div className="relative">
          <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <label htmlFor="global-search" className="sr-only">Search</label>
          <input
            id="global-search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search..."
            className="w-full border border-border bg-background text-foreground rounded-md pl-8 pr-3 py-1.5 text-xs"
          />
        </div>
      </form>

      <div className="flex items-center gap-4 flex-shrink-0">
        <ThemeToggle />
        <NotificationsBell organizationId={orgId} />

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
    </header>
  );
}