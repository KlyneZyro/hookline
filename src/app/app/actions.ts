"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { ORG_COOKIE, requireSession } from "@/lib/session";

export async function switchOrg(form: FormData) {
  const orgId = z.uuid().safeParse(form.get("orgId"));
  const { memberships } = await requireSession();
  if (!orgId.success || !memberships.some((m) => m.orgId === orgId.data)) redirect("/app");

  (await cookies()).set(ORG_COOKIE, orgId.data, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 90,
  });
  redirect("/app");
}
