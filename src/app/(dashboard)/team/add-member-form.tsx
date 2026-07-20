"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

const ROLES = ["admin", "manager", "staff", "mechanic", "accountant"];

export default function AddMemberForm() {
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
        fullName: form.get("full_name"),
        email: form.get("email"),
        password: form.get("password"),
        role: form.get("role"),
      }),
    });

    const result = await res.json();
    setLoading(false);

    if (!res.ok) {
      toast.error(result.error ?? "Failed to add team member.");
      return;
    }

    toast.success("Team member added.");
    (e.target as HTMLFormElement).reset();
    router.refresh();
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white rounded-2xl border p-6 grid grid-cols-2 gap-4"
    >
      <input name="full_name" placeholder="Full Name" required className="border rounded-lg p-3" />
      <input name="email" type="email" placeholder="Email" required className="border rounded-lg p-3" />
      <input name="password" type="password" placeholder="Password" required minLength={6} className="border rounded-lg p-3" />
      <select name="role" required className="border rounded-lg p-3">
        {ROLES.map((r) => (
          <option key={r} value={r} className="capitalize">
            {r.charAt(0).toUpperCase() + r.slice(1)}
          </option>
        ))}
      </select>

      <button
        type="submit"
        disabled={loading}
        className="col-span-2 bg-black text-white rounded-lg p-3 font-medium"
      >
        {loading ? "Adding..." : "Add Team Member"}
      </button>
    </form>
  );
}