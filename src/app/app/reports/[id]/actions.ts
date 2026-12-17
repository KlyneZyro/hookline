"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { STATUSES } from "@/lib/filters";
import { canTriage, requireOrg } from "@/lib/session";

export type TriageState = { error?: string; ok?: boolean };

const input = z.object({
  id: z.uuid(),
  status: z.enum(STATUSES),
  note: z.string().max(4000, "Notes are limited to 4,000 characters.").transform((s) => s.trim() || null),
});

export async function triage(_prev: TriageState, form: FormData): Promise<TriageState> {
  const parsed = input.safeParse({ id: form.get("id"), status: form.get("status"), note: form.get("note") ?? "" });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input." };

  const { supabase, current } = await requireOrg();
  // UI check for a clear message; the RLS update policy is the real gate.
  if (!canTriage(current.role)) return { error: "Only analysts can triage reports." };

  const { data, error } = await supabase
    .from("reports")
    .update({ status: parsed.data.status, analyst_note: parsed.data.note })
    .eq("id", parsed.data.id)
    .select("id");
  if (error) return { error: "Could not save. Please try again." };
  if (!data?.length) return { error: "You don't have access to this report." };

  revalidatePath(`/app/reports/${parsed.data.id}`);
  revalidatePath("/app");
  return { ok: true };
}
