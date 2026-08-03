import { Suspense } from "react";
import OnboardingForm from "./onboarding-form";

export default function OnboardingPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center text-slate-500">Loading...</div>}>
      <OnboardingForm />
    </Suspense>
  );
}