"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

const ROLES = ["admin", "manager", "staff", "mechanic", "accountant"];

export default function AddMemberForm({ organizationId }: { organizationId: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);

    const form = new FormData(e.currentTarget);

    const res = await fetch("/api/team/create", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        organizationId,
        fullName: form.get("full_name"),
        email: form.get("email"),
        password: form.get("password"),
        role: form.get("role"),
      }),
    }).catch(() => null);
    if (!res) { toast.error("No internet. Please try again."); setLoading(false); return; }

    const result = await res.json().catch(() => ({}));
    setLoading(false);

    if (!res.ok) { toast.error(result.error ?? "Failed to add team member."); return; }

    toast.success("Team member added.");
    (e.target as HTMLFormElement).reset();
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="bg-card border border-border rounded-lg p-4 grid grid-cols-2 gap-2">
      <input name="full_name" placeholder="Full Name" required className="border border-border bg-background text-foreground rounded-md p-2 text-xs" />
      <input name="email" type="email" placeholder="Email" required className="border border-border bg-background text-foreground rounded-md p-2 text-xs" />
      <input name="password" type="password" placeholder="Password (at least 8 characters)" required minLength={8} className="border border-border bg-background text-foreground rounded-md p-2 text-xs" />
      <select name="role" required className="border border-border bg-background text-foreground rounded-md p-2 text-xs">
        {ROLES.map((r) => <option key={r} value={r}>{r.charAt(0).toUpperCase() + r.slice(1)}</option>)}
      </select>
      <button type="submit" disabled={loading} className="col-span-2 bg-brand text-brand-foreground rounded-md p-2 text-xs font-medium">
        {loading ? "Adding..." : "Add Team Member"}
      </button>
    </form>
  );
}