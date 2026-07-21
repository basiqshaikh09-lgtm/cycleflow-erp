"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, LogOut, User, Menu } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";

export default function Navbar({ onMenuClick }: { onMenuClick: () => void }) {
  const router = useRouter();
  const supabase = createClient();
  const [menuOpen, setMenuOpen] = useState(false);
  const [orgName, setOrgName] = useState("CycleFlow ERP");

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

  async function handleSignOut() {
    await supabase.auth.signOut();
    toast.success("Signed out.");
    router.push("/login");
    router.refresh();
  }

  return (
    <header className="h-16 bg-white shadow px-4 md:px-8 flex items-center justify-between relative">
      <div className="flex items-center gap-3">
        <button
          onClick={onMenuClick}
          className="md:hidden text-slate-600 hover:text-black"
        >
          <Menu size={22} />
        </button>
        <h2 className="font-semibold text-lg md:text-xl truncate">{orgName}</h2>
      </div>

      <div className="flex items-center gap-5">
        <button className="relative text-slate-600 hover:text-black">
          <Bell size={22} />
        </button>

        <div className="relative">
          <button
            onClick={() => setMenuOpen((v) => !v)}
            className="flex items-center gap-2 text-slate-600 hover:text-black"
          >
            <div className="bg-slate-200 rounded-full p-1.5">
              <User size={18} />
            </div>
          </button>

          {menuOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
              <div className="absolute right-0 top-12 bg-white border rounded-xl shadow-lg py-2 w-44 z-20">
                <button
                  onClick={handleSignOut}
                  className="w-full flex items-center gap-2 px-4 py-2 text-sm text-red-600 hover:bg-slate-50"
                >
                  <LogOut size={16} />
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