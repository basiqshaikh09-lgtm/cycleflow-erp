"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { Bike } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const supabase = createClient();

  const [status, setStatus] = useState<"verifying" | "ready" | "failed">("verifying");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let resolved = false;

    function markReady() {
      if (resolved) return;
      resolved = true;
      setStatus("ready");
    }

    function markFailed() {
      if (resolved) return;
      resolved = true;
      setStatus("failed");
    }

    async function tryCodeExchange() {
      const code = searchParams.get("code");
      if (!code) return;
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (error) markFailed();
      else markReady();
    }

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY" || event === "SIGNED_IN") markReady();
    });

    async function checkExistingSession() {
      const { data } = await supabase.auth.getSession();
      if (data.session) markReady();
    }

    tryCodeExchange();
    checkExistingSession();

    const timeout = setTimeout(() => {
      if (!resolved) { resolved = true; setStatus("failed"); }
    }, 6000);

    return () => {
      subscription.unsubscribe();
      clearTimeout(timeout);
    };
  }, []);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);

    const form = new FormData(e.currentTarget);
    const password = form.get("password") as string;
    const confirmPassword = form.get("confirm_password") as string;

    if (password !== confirmPassword) {
      toast.error("Passwords do not match.");
      setLoading(false);
      return;
    }

    const { error } = await supabase.auth.updateUser({ password });
    setLoading(false);

    if (error) { toast.error(error.message); return; }

    toast.success("Password updated. Please log in.");
    router.push("/login");
  }

  const Shell = ({ children }: { children: React.ReactNode }) => (
    <div className="min-h-screen flex items-center justify-center bg-muted dark:bg-background p-6 text-foreground">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex items-center gap-2 justify-center">
          <div className="bg-primary text-primary-foreground rounded-xl p-2"><Bike size={22} /></div>
          <span className="text-lg font-bold text-foreground">CycleFlow ERP</span>
        </div>
        <div className="bg-card border border-border rounded-xl p-6 shadow-sm">{children}</div>
      </div>
    </div>
  );

  if (status === "verifying") {
    return <Shell><p className="text-muted-foreground text-sm text-center">Verifying your reset link...</p></Shell>;
  }

  if (status === "failed") {
    return (
      <Shell>
        <div className="text-center space-y-3">
          <p className="text-foreground text-sm">This reset link is invalid or has expired.</p>
          <Link prefetch={false} href="/forgot-password" className="text-foreground font-medium text-sm hover:underline">
            Request a new link
          </Link>
        </div>
      </Shell>
    );
  }

  return (
    <Shell>
      <h1 className="text-xl font-bold text-foreground mb-4">Set a New Password</h1>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="text-sm font-medium text-foreground block mb-1.5">New Password</label>
          <input name="password" type="password" required minLength={8} className="w-full border border-border rounded-lg px-3.5 py-2.5 text-sm bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-brand" />
        </div>
        <div>
          <label className="text-sm font-medium text-foreground block mb-1.5">Confirm Password</label>
          <input name="confirm_password" type="password" required minLength={8} className="w-full border border-border rounded-lg px-3.5 py-2.5 text-sm bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-brand" />
        </div>
        <button type="submit" disabled={loading} className="w-full bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg py-2.5 text-sm font-medium transition">
          {loading ? "Updating..." : "Update Password"}
        </button>
      </form>
    </Shell>
  );
}