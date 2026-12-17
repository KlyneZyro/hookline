import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { OrgRole } from "@/lib/labels";

export { canTriage, STATUS_LABEL, type OrgRole, type ReportStatus } from "@/lib/labels";

export const ORG_COOKIE = "hl_org";

export type Membership = { orgId: string; orgName: string; role: OrgRole };

/**
 * Resolves the signed-in user, their memberships and the org they are working in.
 * The org cookie is only a UI preference: every query is still filtered by RLS.
 */
export async function requireSession() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) redirect("/login");

  const { data: rows, error } = await supabase
    .from("memberships")
    .select("org_id, role, organizations(name)")
    .eq("user_id", claims.sub)
    .order("created_at");
  if (error) throw new Error(`Could not load memberships: ${error.message}`);

  const memberships: Membership[] = (rows ?? []).map((r) => ({
    orgId: r.org_id,
    orgName: r.organizations?.name ?? "Unknown organisation",
    role: r.role,
  }));

  const preferred = (await cookies()).get(ORG_COOKIE)?.value;
  const current = memberships.find((m) => m.orgId === preferred) ?? memberships[0] ?? null;

  return {
    supabase,
    userId: claims.sub,
    email: typeof claims.email === "string" ? claims.email : "",
    memberships,
    current,
  };
}

/** Same as requireSession, but sends users without an org to onboarding. */
export async function requireOrg() {
  const session = await requireSession();
  if (!session.current) redirect("/app/onboarding");
  return { ...session, current: session.current };
}
