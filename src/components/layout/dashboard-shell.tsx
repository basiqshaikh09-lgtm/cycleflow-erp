"use client";

import { useEffect, useState } from "react";
import Sidebar from "./sidebar";
import Navbar from "./navbar";
import AskCycleFlowWidget from "@/components/ask-cycleflow-widget";
import FeedbackWidget from "@/components/feedback-widget";
import { createClient } from "@/lib/supabase/client";

export default function DashboardShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [orgName, setOrgName] = useState<string | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const supabase = createClient();

  useEffect(() => {
    async function loadData() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data: membership } = await supabase
        .from("org_members")
        .select("role, organizations(name)")
        .eq("user_id", user.id)
        .maybeSingle();

      if (membership) {
        setRole(membership.role);
        const name = (membership.organizations as any)?.name;
        if (name) setOrgName(name);
      }
    }
    loadData();
  }, []);

  return (
    <div className="flex">
      <Sidebar mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} orgName={orgName} role={role} />
      <div className="flex-1 bg-background min-h-screen w-full">
        <Navbar onMenuClick={() => setMobileOpen(true)} orgName={orgName} />
        <main className="p-4 md:p-8 min-h-[calc(100vh-4rem)]">
          {children}
        </main>
      </div>
      <AskCycleFlowWidget />
      <FeedbackWidget />
    </div>
  );
}