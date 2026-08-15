"use client";

import { useState } from "react";
import Sidebar from "./sidebar";
import Navbar from "./navbar";
import AskCycleFlowWidget from "@/components/ask-cycleflow-widget";
import FeedbackWidget from "@/components/feedback-widget";
import OfflineBanner from "@/components/offline-banner";

interface OrgOption {
  id: string;
  name: string;
  role: string;
}

export default function DashboardShell({
  children,
  orgId,
  orgName,
  role,
  allOrgs,
}: {
  children: React.ReactNode;
  orgId: string;
  orgName: string;
  role: string;
  allOrgs: OrgOption[];
}) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="flex">
      <OfflineBanner />
      <Sidebar
        mobileOpen={mobileOpen}
        onClose={() => setMobileOpen(false)}
        orgId={orgId}
        orgName={orgName}
        role={role}
        allOrgs={allOrgs}
      />
      <div className="flex-1 bg-background min-h-screen w-full">
        <Navbar onMenuClick={() => setMobileOpen(true)} orgName={orgName} orgId={orgId} />
        <main className="p-4 md:p-8 min-h-[calc(100vh-4rem)]">{children}</main>
      </div>
      <AskCycleFlowWidget organizationId={orgId} />
      <FeedbackWidget organizationId={orgId} />
    </div>
  );
}