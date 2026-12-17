// Shared between server and client components. Keep free of server-only imports.
import type { Database } from "@/lib/supabase/database.types";

export type OrgRole = Database["public"]["Enums"]["org_role"];
export type ReportStatus = Database["public"]["Enums"]["report_status"];

export const STATUS_LABEL: Record<ReportStatus, string> = {
  new: "New",
  triaging: "Triaging",
  confirmed_phish: "Confirmed phish",
  false_positive: "False positive",
  closed: "Closed",
};

export const canTriage = (role: OrgRole) => role === "analyst" || role === "admin";
