import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { when } from "@/components/badges";
import { requireOrg } from "@/lib/session";
import { MemberForm } from "./member-form";

export const metadata: Metadata = { title: "Team" };

export default async function TeamPage() {
  const { supabase, current } = await requireOrg();
  if (current.role !== "admin") notFound();

  const { data: members, error } = await supabase.rpc("list_org_members", { p_org: current.orgId });
  if (error) throw new Error(error.message);

  return (
    <div className="space-y-8">
      <header>
        <p className="label">{current.orgName}</p>
        <h1 className="mt-1 text-2xl font-semibold">Team</h1>
      </header>
      <MemberForm />
      <table className="w-full rounded-md border border-line bg-panel text-sm">
        <thead className="border-b border-line text-left">
          <tr>
            <th className="label px-4 py-2 font-normal">Email</th>
            <th className="label px-4 py-2 font-normal">Role</th>
            <th className="label px-4 py-2 font-normal">Joined</th>
          </tr>
        </thead>
        <tbody>
          {members?.map((m) => (
            <tr key={m.user_id} className="border-b border-line/60 last:border-0">
              <td className="px-4 py-2 font-mono text-xs">{m.email}</td>
              <td className="px-4 py-2">{m.role}</td>
              <td className="px-4 py-2 text-muted">{when(m.joined_at)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-xs text-muted">Role changes are enforced in the database: only admins can call it, and the last admin can&apos;t be demoted.</p>
    </div>
  );
}
