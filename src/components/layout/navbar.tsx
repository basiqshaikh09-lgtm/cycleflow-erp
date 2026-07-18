"use client";

import { Bell } from "lucide-react";

export default function Navbar() {
  return (
    <header className="h-16 bg-white shadow px-8 flex items-center justify-between">
      <h2 className="font-semibold text-xl">
        CycleFlow ERP
      </h2>

      <button className="relative">
        <Bell size={22} />
      </button>
    </header>
  );
}