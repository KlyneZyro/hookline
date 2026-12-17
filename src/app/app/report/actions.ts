"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { analyzeEmail } from "@/lib/analysis";
import { protectedDomains } from "@/lib/protected-domains";
import { requireOrg } from "@/lib/session";

export type SubmitState = { error?: string };

const input = z.object({
  raw: z.string().trim().min(10, "Paste the full email, including headers if you can.").max(100_000, "That message is too large (100 KB max)."),
});

export async function submitReport(_prev: SubmitState, form: FormData): Promise<SubmitState> {
  const parsed = input.safeParse({ raw: form.get("raw") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };

  const { supabase, current } = await requireOrg();
  // Scored on the server; the browser preview is only a convenience.
  const analysis = analyzeEmail(parsed.data.raw, { protectedDomains: protectedDomains() });

  const { data, error } = await supabase
    .from("reports")
    .insert({
      org_id: current.orgId,
      subject: analysis.subject,
      sender: analysis.sender,
      raw_message: parsed.data.raw,
      risk_score: analysis.score,
      signals: analysis.signals,
    })
    .select("id")
    .single();

  if (error) {
    if (error.code === "P0429") return { error: "You've sent a lot of reports in the last hour. Please try again later." };
    console.error("report insert failed", { code: error.code });
    return { error: "Could not save the report. Please try again." };
  }
  redirect(`/app/reports/${data.id}?submitted=1`);
}
