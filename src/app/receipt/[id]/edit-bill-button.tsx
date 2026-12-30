"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { canEditBills } from "@/lib/edit-bill";

// Only for the owner, an admin or a manager of this shop. A customer who opens the bill link never sees it,
// and the database refuses everyone else anyway.
export default function EditBillButton({ invoiceId, orgId }: { invoiceId: string; orgId: string }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getSession().then(async ({ data }) => {
      if (!data.session) return;
      const { data: me } = await supabase.from("org_members").select("role").eq("user_id", data.session.user.id).eq("organization_id", orgId).maybeSingle();
      setShow(canEditBills(me?.role ?? null));
    }).catch(() => {});
  }, [orgId]);
  if (!show) return null;
  return <a href={`/sales/${invoiceId}/edit`} className="bg-white border border-slate-400 text-slate-900 rounded-lg px-4 py-2 text-sm font-medium">Edit bill</a>;
}
