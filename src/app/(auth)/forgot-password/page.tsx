"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";

export default function ForgotPasswordPage() {
  const supabase = createClient();
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);

    const form = new FormData(e.currentTarget);
    const email = form.get("email") as string;

    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });

    setLoading(false);

    if (error) {
      toast.error(error.message);
      return;
    }

    setSent(true);
    toast.success("Password reset email sent.");
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-100 p-6">
      <div className="bg-white shadow-lg rounded-xl p-8 w-full max-w-md space-y-4">
        <h1 className="text-2xl font-bold">Reset Password</h1>

        {sent ? (
          <p className="text-slate-600">
            Check your email for a link to reset your password.
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <p className="text-slate-500 text-sm">
              Enter your email and we&apos;ll send you a reset link.
            </p>
            <input
              name="email"
              type="email"
              placeholder="Email"
              required
              className="w-full border rounded-lg p-3"
            />
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-black text-white rounded-lg p-3 font-medium"
            >
              {loading ? "Sending..." : "Send Reset Link"}
            </button>
          </form>
        )}

        <Link href="/login" className="block text-center text-sm text-blue-600">
          Back to login
        </Link>
      </div>
    </div>
  );
}