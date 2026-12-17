"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { ORG_COOKIE } from "@/lib/session";

export type OnboardState = { error?: string };

export async function createOrganization(_prev: OnboardState, form: FormData): Promise<OnboardState> {
  const name = z.string().trim().min(2).max(120).safeParse(form.get("name"));
  if (!name.success) return { error: "Use 2 to 120 characters." };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_organization", { p_name: name.data });
  if (error || !data) return { error: "Could not create the organisation." };

  (await cookies()).set(ORG_COOKIE, data, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" });
  redirect("/app");
}
