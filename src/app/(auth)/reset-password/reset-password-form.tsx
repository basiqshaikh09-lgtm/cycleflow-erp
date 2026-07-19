"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const supabase = createClient();

  const [status, setStatus] = useState<"verifying" | "ready" | "failed">(
    "verifying"
  );
  const [debugError, setDebugError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

 useEffect(() => {
    console.log("PROOF OF LIFE: new reset-password code is running");
    let resolved = false;

    function markReady() {
      if (resolved) return;
      resolved = true;
      setStatus("ready");
    }

    function markFailed(reason: string) {
      if (resolved) return;
      resolved = true;
      setDebugError(reason);
      setStatus("failed");
    }

    async function tryCodeExchange() {
      const code = searchParams.get("code");
      if (!code) return;

      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (error) {
        markFailed(error.message);
      } else {
        markReady();
      }
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY" || event === "SIGNED_IN") {
        markReady();
      }
    });

    async function checkExistingSession() {
      const { data } = await supabase.auth.getSession();
      if (data.session) markReady();
    }

    tryCodeExchange();
    checkExistingSession();

    const timeout = setTimeout(() => {
      if (!resolved) {
        resolved = true;
        setDebugError("Timed out waiting for verification.");
        setStatus("failed");
      }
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

    if (error) {
      toast.error(error.message);
      return;
    }

    toast.success("Password updated. Please log in.");
    router.push("/login");
  }

  if (status === "verifying") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-muted p-6">
        <Card className="w-full max-w-md">
          <CardContent className="py-10 text-center text-slate-500">
            Verifying your reset link...
          </CardContent>
        </Card>
      </div>
    );
  }

  if (status === "failed") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-muted p-6">
        <Card className="w-full max-w-md">
          <CardContent className="py-10 text-center space-y-4">
            <p className="text-slate-600">
              This reset link is invalid or has expired.
            </p>
            {debugError && (
              <p className="text-xs text-red-500 bg-red-50 rounded p-2 break-words">
                Debug: {debugError}
              </p>
            )}
            <Link
              href="/forgot-password"
              className="text-black font-medium hover:underline"
            >
              Request a new link
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted p-6">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Set a New Password</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <Label>New Password</Label>
              <Input name="password" type="password" required minLength={6} />
            </div>
            <div>
              <Label>Confirm Password</Label>
              <Input name="confirm_password" type="password" required minLength={6} />
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? "Updating..." : "Update Password"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}