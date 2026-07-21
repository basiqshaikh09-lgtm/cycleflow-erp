"use client";

import { useState } from "react";
import Sidebar from "./sidebar";
import Navbar from "./navbar";

export default function DashboardShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="flex">
      <Sidebar
        mobileOpen={mobileOpen}
        onClose={() => setMobileOpen(false)}
      />

      <div className="flex-1 bg-gray-100 min-h-screen w-full">
        <Navbar onMenuClick={() => setMobileOpen(true)} />

        <main className="p-4 md:p-8">{children}</main>
      </div>
    </div>
  );
}