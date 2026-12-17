"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireOrg } from "@/lib/session";

export type TeamState = { error?: string; ok?: string };

const input = z.object({
  email: z.email().max(320),
  role: z.enum(["reporter", "analyst", "admin"]),
});

export async function setMemberRole(_prev: TeamState, form: FormData): Promise<TeamState> {
  const parsed = input.safeParse({ email: form.get("email"), role: form.get("role") });
  if (!parsed.success) return { error: "Enter a valid email and role." };

  const { supabase, current } = await requireOrg();
  const { error } = await supabase.rpc("set_member_role", {
    p_org: current.orgId,
    p_email: parsed.data.email,
    p_role: parsed.data.role,
  });
  if (error) {
    const known: Record<string, string> = {
      "42501": "Only admins can manage the team.",
      P0002: "That person needs to create an account first.",
      P0001: "An organisation needs at least one admin.",
    };
    return { error: known[error.code] ?? "Could not update the member." };
  }
  revalidatePath("/app/team");
  return { ok: `${parsed.data.email} is now ${parsed.data.role === "admin" ? "an" : "a"} ${parsed.data.role}.` };
}
