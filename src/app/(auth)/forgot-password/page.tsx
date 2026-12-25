"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Bike } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import Turnstile from "@/components/turnstile";

export default function ForgotPasswordPage() {
  const supabase = createClient();
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaReset, setCaptchaReset] = useState(0);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!captchaToken) {
      toast.error("Please complete the verification check below.");
      return;
    }

    setLoading(true);

    const form = new FormData(e.currentTarget);
    const email = form.get("email") as string;

    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
      captchaToken,
    });

    setLoading(false);

    if (error) {
      toast.error(error.message);
      setCaptchaToken("");
      setCaptchaReset((k) => k + 1);
      return;
    }

    setSent(true);
    toast.success("Password reset email sent.");
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-muted dark:bg-background p-6 text-foreground">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex items-center gap-2 justify-center">
          <div className="bg-primary text-primary-foreground rounded-xl p-2">
            <Bike size={22} />
          </div>
          <span className="text-lg font-bold text-foreground">CycleFlow ERP</span>
        </div>

        <div className="bg-card border border-border rounded-xl p-6 shadow-sm">
          <h1 className="text-xl font-bold text-foreground">Reset Password</h1>

          {sent ? (
            <p className="text-foreground text-sm mt-3">
              Check your email for a link to reset your password.
            </p>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4 mt-4">
              <p className="text-muted-foreground text-sm">Enter your email and we&apos;ll send you a reset link.</p>
              <input
                name="email"
                type="email"
                placeholder="you@business.com"
                required
                className="w-full border border-border rounded-lg px-3.5 py-2.5 text-sm bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-brand focus:border-transparent"
              />

              <Turnstile onToken={setCaptchaToken} resetKey={captchaReset} />

              <button
                type="submit"
                disabled={loading || !captchaToken}
                className="w-full bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg py-2.5 text-sm font-medium transition"
              >
                {loading ? "Sending..." : !captchaToken ? "Verifying…" : "Send Reset Link"}
              </button>
            </form>
          )}

          <Link prefetch={false} href="/login" className="block text-center text-sm text-muted-foreground hover:text-foreground mt-4">
            Back to login
          </Link>
        </div>
      </div>
    </div>
  );
}
