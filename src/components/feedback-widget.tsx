"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { MessageSquarePlus, X } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";

import { getFriendlyErrorMessage } from "@/lib/friendly-error";
export default function FeedbackWidget({ organizationId }: { organizationId: string }) {
  const supabase = createClient();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [type, setType] = useState("bug");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit() {
    if (!message.trim()) {
      toast.error("Describe the issue or idea first.");
      return;
    }

    setLoading(true);

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      toast.error("Please login first.");
      setLoading(false);
      return;
    }

    const { error } = await supabase.from("feedback").insert({
      organization_id: organizationId,
      user_id: user.id,
      type,
      message: message.trim(),
      page_url: pathname,
    });

    setLoading(false);

    if (error) {
      toast.error(getFriendlyErrorMessage(error));
      return;
    }

    toast.success("Thanks — feedback sent.");
    setMessage("");
    setOpen(false);
  }

  return (
    <>
      <button
        onClick={() => setOpen((v) => !v)}
        className="fixed bottom-6 left-6 z-40 bg-card dark:bg-slate-800 border border-border text-foreground rounded-full w-12 h-12 flex items-center justify-center shadow-lg hover:scale-105 transition"
        title="Send feedback"
      >
        {open ? <X size={18} /> : <MessageSquarePlus size={18} />}
      </button>

      {open && (
        <div className="fixed bottom-20 left-6 z-40 w-80 bg-card border border-border rounded-2xl shadow-2xl p-4 space-y-3">
          <h3 className="font-semibold text-foreground">Send Feedback</h3>

          <select value={type} onChange={(e) => setType(e.target.value)} className="w-full border border-border bg-background text-foreground rounded-lg p-2 text-sm">
            <option value="bug">Something's broken</option>
            <option value="confusing">Confusing / unclear</option>
            <option value="idea">Feature idea</option>
            <option value="other">Other</option>
          </select>

          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="What happened, or what would help?"
            rows={4}
            className="w-full border border-border bg-background text-foreground rounded-lg p-2 text-sm"
          />

          <p className="text-xs text-muted-foreground">This page: {pathname}</p>

          <button onClick={handleSubmit} disabled={loading} className="w-full bg-primary text-primary-foreground rounded-lg p-2 text-sm font-medium">
            {loading ? "Sending..." : "Send"}
          </button>
        </div>
      )}
    </>
  );
}