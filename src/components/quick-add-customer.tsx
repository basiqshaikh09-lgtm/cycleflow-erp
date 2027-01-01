"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Plus, X } from "lucide-react";
import { createCustomer } from "@/services/customer.service";

import { getFriendlyErrorMessage } from "@/lib/friendly-error";
interface Customer {
  id: string;
  name: string;
  phone?: string | null;
}

export default function QuickAddCustomer({
  organizationId,
  onCreated,
}: {
  organizationId: string;
  onCreated: (customer: Customer) => void;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleCreate() {
    if (!name.trim()) {
      toast.error("Enter at least a name.");
      return;
    }
    setLoading(true);

    const { data, error } = await createCustomer({
      organization_id: organizationId,
      name: name.trim(),
      phone: phone.trim() || undefined,
    });

    setLoading(false);

    if (error || !data) {
      toast.error(getFriendlyErrorMessage(error));
      return;
    }

    toast.success("Customer added.");
    onCreated({ id: data.id, name: data.name, phone: data.phone });
    setName("");
    setPhone("");
    setOpen(false);
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="w-full flex items-center justify-center gap-1.5 border border-dashed border-border rounded-md p-2 text-xs text-muted-foreground hover:text-foreground hover:border-foreground"
      >
        <Plus size={12} /> New customer
      </button>
    );
  }

  return (
    <div className="border border-border rounded-md p-2.5 space-y-2 bg-muted/40">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-foreground">Quick Add Customer</span>
        <button type="button" onClick={() => setOpen(false)} className="text-muted-foreground hover:text-foreground">
          <X size={14} />
        </button>
      </div>
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Customer name"
        className="w-full border border-border bg-background text-foreground rounded-md p-1.5 text-xs"
      />
      <input
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
        placeholder="Phone number (optional)"
        className="w-full border border-border bg-background text-foreground rounded-md p-1.5 text-xs"
      />
      <button
        type="button"
        onClick={handleCreate}
        disabled={loading}
        className="w-full bg-brand text-brand-foreground rounded-md p-1.5 text-xs font-medium"
      >
        {loading ? "Adding..." : "Add & Select"}
      </button>
    </div>
  );
}