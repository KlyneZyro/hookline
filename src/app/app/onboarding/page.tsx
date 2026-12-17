import type { Metadata } from "next";
import { OnboardingForm } from "./onboarding-form";

export const metadata: Metadata = { title: "Get started" };

export default function OnboardingPage() {
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold">Create your organisation</h1>
        <p className="mt-2 max-w-xl text-muted">
          You&apos;ll be its admin. To join an existing organisation instead, ask its admin to add your email from their Team page.
        </p>
      </header>
      <OnboardingForm />
    </div>
  );
}
