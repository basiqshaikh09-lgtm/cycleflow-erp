"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Script from "next/script";
import { toast } from "sonner";
import { Bike, Eye, EyeOff, TrendingUp, ShieldCheck, Wrench } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function SignupPage() {
  const router = useRouter();
  const supabase = createClient();
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [captchaToken, setCaptchaToken] = useState("");

  useEffect(() => {
    (window as any).onTurnstileSuccess = (token: string) => setCaptchaToken(token);
  }, []);

  async function handleSignup(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!agreed) {
      toast.error("Please agree to the Terms & Conditions to continue.");
      return;
    }
    if (!captchaToken) {
      toast.error("Please complete the verification check below.");
      return;
    }

    setLoading(true);

    const form = new FormData(e.currentTarget);
    const email = form.get("email") as string;
    const password = form.get("password") as string;

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { captchaToken },
    });

    if (error) {
      toast.error(error.message);
      setLoading(false);
      (window as any).turnstile?.reset();
      setCaptchaToken("");
      return;
    }

    if (data.user) {
      await supabase.from("terms_acceptances").insert({ user_id: data.user.id });
    }

    setLoading(false);
    toast.success("Account created. Please log in.");
    router.push("/login");
  }

  return (
    <div className="min-h-screen flex text-slate-900">
      <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js" strategy="afterInteractive" />

      <div className="hidden lg:flex lg:w-1/2 bg-slate-900 relative overflow-hidden flex-col justify-between p-12">
        <div className="absolute inset-0 bg-gradient-to-br from-blue-950 via-slate-900 to-slate-950" />
        <div className="relative z-10 flex items-center gap-3">
          <div className="bg-white/10 backdrop-blur rounded-xl p-2.5">
            <Bike size={24} className="text-white" />
          </div>
          <span className="text-white text-xl font-bold tracking-tight">CycleFlow ERP</span>
        </div>

        <div className="relative z-10 space-y-8">
          <h1 className="text-4xl font-bold text-white leading-tight">
            The first cloud ERP<br />built for bicycle shops.
          </h1>
          <p className="text-slate-400 text-base max-w-md">
            Billing, inventory, repairs, and accounting in one place — no more juggling separate tools.
          </p>

          <div className="space-y-4 pt-4">
            <div className="flex items-center gap-3 text-slate-300">
              <div className="bg-white/10 rounded-lg p-2"><TrendingUp size={16} /></div>
              <span className="text-sm">Real-time inventory &amp; GST-ready invoicing</span>
            </div>
            <div className="flex items-center gap-3 text-slate-300">
              <div className="bg-white/10 rounded-lg p-2"><Wrench size={16} /></div>
              <span className="text-sm">Full repair workflow, from intake to delivery</span>
            </div>
            <div className="flex items-center gap-3 text-slate-300">
              <div className="bg-white/10 rounded-lg p-2"><ShieldCheck size={16} /></div>
              <span className="text-sm">Secure, isolated data for every business</span>
            </div>
          </div>
        </div>

        <p className="relative z-10 text-slate-500 text-xs">© {new Date().getFullYear()} CycleFlow ERP. Currently in beta.</p>
      </div>

      <div className="w-full lg:w-1/2 flex items-center justify-center p-6 bg-white">
        <div className="w-full max-w-sm space-y-6">
          <div className="lg:hidden flex items-center gap-2 justify-center mb-4">
            <div className="bg-slate-900 text-white rounded-xl p-2">
              <Bike size={22} />
            </div>
            <span className="text-lg font-bold">CycleFlow ERP</span>
          </div>

          <div>
            <h2 className="text-2xl font-bold text-slate-900">Create your account</h2>
            <p className="text-slate-500 text-sm mt-1">Start running your shop on CycleFlow</p>
          </div>

          <form onSubmit={handleSignup} className="space-y-4">
            <div>
              <label className="text-sm font-medium text-slate-700 block mb-1.5">Email</label>
              <input
                name="email"
                type="email"
                placeholder="you@business.com"
                required
                className="w-full border border-slate-200 rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent"
              />
            </div>

            <div>
              <label className="text-sm font-medium text-slate-700 block mb-1.5">Password</label>
              <div className="relative">
                <input
                  name="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="At least 6 characters"
                  required
                  minLength={6}
                  className="w-full border border-slate-200 rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            <label className="flex items-start gap-2 text-xs text-slate-600">
              <input
                type="checkbox"
                checked={agreed}
                onChange={(e) => setAgreed(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                I agree to the{" "}
                <a href="/terms" target="_blank" rel="noopener noreferrer" className="text-slate-900 underline font-medium">
                  Terms &amp; Conditions
                </a>{" "}
                and{" "}
                <a href="/privacy" target="_blank" rel="noopener noreferrer" className="text-slate-900 underline font-medium">
                  Privacy Notice
                </a>
              </span>
            </label>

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
              {loading ? "Creating Account..." : "Create Account"}
            </button>
          </form>

          <p className="text-center text-sm text-slate-500">
            Already have an account?{" "}
            <Link href="/login" className="font-medium text-slate-900 hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}