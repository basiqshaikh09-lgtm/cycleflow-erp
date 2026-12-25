"use client";

import { Suspense, useState } from "react";
import Sidebar from "./sidebar";
import Navbar from "./navbar";
import AskCycleFlowWidget from "@/components/ask-cycleflow-widget";
import FeedbackWidget from "@/components/feedback-widget";
import OfflineSetup from "@/components/offline-setup";
import AutoBackupDownload from "@/components/auto-backup-download";
import NavProgress from "./nav-progress";
import { canAccess } from "@/lib/permissions";
import { rememberShop } from "@/lib/get-active-org-client";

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
  userName,
  allOrgs,
}: {
  children: React.ReactNode;
  orgId: string;
  orgName: string;
  role: string;
  userName: string | null;
  allOrgs: OrgOption[];
}) {
  // while drawing, not in an effect: the forms inside look it up in their first effect
  rememberShop({ orgId, role, userName });
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="flex">
      <div className="contents print:hidden">
        <Suspense fallback={null}><NavProgress /></Suspense>
        <Sidebar
          mobileOpen={mobileOpen}
          onClose={() => setMobileOpen(false)}
          orgId={orgId}
          orgName={orgName}
          role={role}
          allOrgs={allOrgs}
        />
      </div>
      <div className="flex-1 bg-background min-h-screen w-full">
        <div className="contents print:hidden">
          <OfflineSetup orgId={orgId} role={role} canBill={canAccess(role, "Sales")} />
          <Navbar onMenuClick={() => setMobileOpen(true)} orgName={orgName} orgId={orgId} role={role} />
        </div>
        <main className="p-4 md:p-8 min-h-[calc(100vh-4rem)] print:p-0 print:min-h-0">{children}</main>
      </div>
      <div className="contents print:hidden">
        {/* it answers with sales totals and top customers, so only people who can see the dashboard get it */}
        {canAccess(role, "Dashboard") && <AskCycleFlowWidget organizationId={orgId} />}
        <FeedbackWidget organizationId={orgId} />
        {(role === "owner" || role === "admin") && <AutoBackupDownload orgId={orgId} orgName={orgName} />}
      </div>
    </div>
  );
}