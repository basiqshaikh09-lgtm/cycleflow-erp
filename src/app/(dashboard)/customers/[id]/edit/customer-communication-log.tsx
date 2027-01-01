"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { addCommunication } from "@/services/communication.service";

import { getFriendlyErrorMessage } from "@/lib/friendly-error";
interface Log {
  id: string;
  type: string;
  message: string;
  created_at: string;
}

export default function CustomerCommunicationLog({
  organizationId,
  customerId,
  initialLogs,
}: {
  organizationId: string;
  customerId: string;
  initialLogs: Log[];
}) {
  const router = useRouter();
  const supabase = createClient();
  const [type, setType] = useState("call");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleAdd() {
    if (!message.trim()) {
      toast.error("Enter a message.");
      return;
    }

    setLoading(true);
    try {
      await addCommunication(supabase, {
        organizationId,
        customerId,
        type,
        message: message.trim(),
      });
      setMessage("");
      toast.success("Logged.");
      router.refresh();
    } catch (err: any) {
      toast.error(getFriendlyErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="bg-card rounded-2xl border p-6 space-y-4">
      <h2 className="font-semibold">Communication Log</h2>

      <div className="flex flex-wrap gap-2">
        <select value={type} onChange={(e) => setType(e.target.value)} className="border border-border bg-background text-foreground rounded-lg p-2 text-sm">
          <option value="call">Call</option>
          <option value="whatsapp">WhatsApp</option>
          <option value="email">Email</option>
          <option value="visit">Visit</option>
          <option value="note">Note</option>
        </select>
        <input
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="What happened?"
          className="flex-1 min-w-40 border border-border bg-background text-foreground rounded-lg p-2 text-sm"
        />
        <button onClick={handleAdd} disabled={loading} className="bg-primary text-primary-foreground rounded-lg px-4 py-2 text-sm font-medium">
          {loading ? "..." : "Log"}
        </button>
      </div>

      <div className="space-y-2 max-h-64 overflow-y-auto">
        {initialLogs.length === 0 ? (
          <p className="text-sm text-muted-foreground">No communication logged yet.</p>
        ) : (
          initialLogs.map((log) => (
            <div key={log.id} className="text-sm border-b pb-2">
              <span className="capitalize font-medium">{log.type}</span>
              <span className="text-muted-foreground"> — {log.message}</span>
              <div className="text-xs text-muted-foreground">{new Date(log.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}