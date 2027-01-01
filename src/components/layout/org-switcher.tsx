"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ChevronsUpDown, Check, Plus } from "lucide-react";
import { toast } from "sonner";

interface OrgOption {
  id: string;
  name: string;
  role: string;
}

export default function OrgSwitcher({
  orgId,
  orgName,
  allOrgs,
}: {
  orgId: string;
  orgName: string;
  allOrgs: OrgOption[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [switching, setSwitching] = useState(false);

  async function handleSwitch(targetOrgId: string) {
    if (targetOrgId === orgId) {
      setOpen(false);
      return;
    }
    setSwitching(true);
    const res = await fetch("/api/org/switch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ organizationId: targetOrgId }),
    }).catch(() => null);
    setSwitching(false);
    setOpen(false);
    if (!res?.ok) { toast.error("Could not switch the shop. Please try again."); return; }
    {
      router.push("/dashboard");
      router.refresh();
    }
  }

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between gap-2 text-left bg-sidebar-accent/50 hover:bg-sidebar-accent rounded-md px-2.5 py-1.5"
      >
        <p className="text-sidebar-foreground text-xs font-medium truncate">{orgName}</p>
        <ChevronsUpDown size={13} className="text-sidebar-foreground/50 flex-shrink-0" />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute left-0 top-full mt-1 w-64 bg-popover border border-border rounded-lg shadow-lg py-1 z-50">
            {allOrgs.map((o) => (
              <button
                key={o.id}
                onClick={() => handleSwitch(o.id)}
                disabled={switching}
                className="w-full flex items-center justify-between px-3 py-2 text-xs hover:bg-muted text-left"
              >
                <div>
                  <p className="text-foreground font-medium">{o.name}</p>
                  <p className="text-muted-foreground capitalize">{o.role}</p>
                </div>
                {o.id === orgId && <Check size={14} className="text-brand" />}
              </button>
            ))}
            <div className="border-t border-border mt-1 pt-1">
              <Link prefetch={false}
                href="/onboarding?new=true"
                className="w-full flex items-center gap-2 px-3 py-2 text-xs text-brand hover:bg-muted"
              >
                <Plus size={14} /> Add Another Shop
              </Link>
            </div>
          </div>
        </>
      )}
    </div>
  );
}