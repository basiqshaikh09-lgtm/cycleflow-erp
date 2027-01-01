"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { createLead } from "@/services/lead.service";
import { getMyActiveOrgId } from "@/lib/get-active-org-client";

import { getFriendlyErrorMessage } from "@/lib/friendly-error";
export default function AddLeadPage() {
  const router = useRouter();
  const supabase = createClient();
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);

    const form = new FormData(e.currentTarget);
    const orgId = await getMyActiveOrgId(supabase);
    if (!orgId) {
      toast.error("No organization found.");
      setLoading(false);
      return;
    }

    try {
      await createLead(supabase, {
        organizationId: orgId,
        name: form.get("name") as string,
        phone: (form.get("phone") as string) || undefined,
        email: (form.get("email") as string) || undefined,
        source: (form.get("source") as string) || undefined,
        notes: (form.get("notes") as string) || undefined,
      });
      toast.success("Lead added.");
      router.push("/crm/leads");
      router.refresh();
    } catch (err: any) {
      toast.error(getFriendlyErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-xl space-y-4">
      <div>
        <h1 className="text-xl font-bold text-foreground">Add Lead</h1>
        <p className="text-muted-foreground text-xs">Log a potential customer</p>
      </div>

      <form onSubmit={handleSubmit} className="bg-card border border-border rounded-lg p-5 space-y-3">
        <input name="name" placeholder="Name" required className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <input name="phone" placeholder="Phone (optional)" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <input name="email" type="email" placeholder="Email (optional)" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <input name="source" placeholder="Source (e.g. Walk-in, Referral, Instagram)" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <textarea name="notes" placeholder="Notes (optional)" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <button type="submit" disabled={loading} className="w-full bg-brand text-brand-foreground rounded-md p-2 text-xs font-medium">
          {loading ? "Saving..." : "Add Lead"}
        </button>
      </form>
    </div>
  );
}