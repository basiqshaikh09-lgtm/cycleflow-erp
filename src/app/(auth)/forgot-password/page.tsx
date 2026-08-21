"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Script from "next/script";
import { toast } from "sonner";
import { Bike } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function ForgotPasswordPage() {
  const supabase = createClient();
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [captchaToken, setCaptchaToken] = useState("");

  useEffect(() => {
    (window as any).onTurnstileSuccess = (token: string) => setCaptchaToken(token);
  }, []);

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
      (window as any).turnstile?.reset();
      setCaptchaToken("");
      return;
    }

    setSent(true);
    toast.success("Password reset email sent.");
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6 text-slate-900">
      <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js" strategy="afterInteractive" />

      <div className="w-full max-w-sm space-y-6">
        <div className="flex items-center gap-2 justify-center">
          <div className="bg-slate-900 text-white rounded-xl p-2">
            <Bike size={22} />
          </div>
          <span className="text-lg font-bold text-slate-900">CycleFlow ERP</span>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
          <h1 className="text-xl font-bold text-slate-900">Reset Password</h1>

          {sent ? (
            <p className="text-slate-600 text-sm mt-3">
              Check your email for a link to reset your password.
            </p>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4 mt-4">
              <p className="text-slate-500 text-sm">Enter your email and we&apos;ll send you a reset link.</p>
              <input
                name="email"
                type="email"
                placeholder="you@business.com"
                required
                className="w-full border border-slate-200 rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent"
              />

              <div
                className="cf-turnstile"
                data-sitekey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY}
                data-callback="onTurnstileSuccess"
              />

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-slate-900 hover:bg-slate-800 text-white rounded-lg py-2.5 text-sm font-medium transition"
              >
                {loading ? "Sending..." : "Send Reset Link"}
              </button>
            </form>
          )}

          <Link href="/login" className="block text-center text-sm text-slate-500 hover:text-slate-900 mt-4">
            Back to login
          </Link>
        </div>
      </div>
    </div>
  );
}