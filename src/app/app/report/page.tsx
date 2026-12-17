import type { Metadata } from "next";
import { requireOrg } from "@/lib/session";
import { ReportForm } from "./report-form";

export const metadata: Metadata = { title: "Report an email" };

export default async function ReportPage() {
  const { current } = await requireOrg();
  return (
    <div className="space-y-6">
      <header>
        <p className="label">{current.orgName}</p>
        <h1 className="mt-1 text-2xl font-semibold">Report a suspicious email</h1>
      </header>
      <ReportForm />
    </div>
  );
}
