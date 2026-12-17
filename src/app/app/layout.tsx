import Link from "next/link";
import { Suspense } from "react";
import { requireSession, canTriage } from "@/lib/session";
import { signOut } from "@/app/login/actions";
import { switchOrg } from "./actions";

async function Sidebar() {
  const { email, memberships, current } = await requireSession();
  const links: [string, string][] = [
    ["/app", current && canTriage(current.role) ? "Queue" : "My reports"],
    ["/app/report", "Report an email"],
  ];
  if (current?.role === "admin") links.push(["/app/team", "Team"]);

  return (
    <aside className="flex flex-col gap-6 border-b border-line bg-panel p-5 md:min-h-screen md:w-60 md:border-r md:border-b-0">
      <Link href="/app" className="font-mono text-sm font-medium">hookline_</Link>

      {current && (
        <div>
          <p className="label">Organisation</p>
          {memberships.length > 1 ? (
            <form action={switchOrg} className="mt-1 flex gap-1">
              <select name="orgId" defaultValue={current.orgId} className="field py-1 text-sm" aria-label="Switch organisation">
                {memberships.map((m) => <option key={m.orgId} value={m.orgId}>{m.orgName}</option>)}
              </select>
              <button className="btn btn-ghost px-2 py-1 text-xs">Go</button>
            </form>
          ) : (
            <p className="mt-1 text-sm font-medium">{current.orgName}</p>
          )}
          <p className="mt-1 font-mono text-xs text-muted">role: {current.role}</p>
        </div>
      )}

      <nav className="flex gap-4 text-sm md:flex-col md:gap-2">
        {links.map(([href, label]) => (
          <Link key={href} href={href} className="hover:underline">{label}</Link>
        ))}
      </nav>

      <div className="mt-auto space-y-2 text-xs text-muted">
        <p className="truncate" title={email}>{email}</p>
        <form action={signOut}><button className="underline">Sign out</button></form>
      </div>
    </aside>
  );
}

export default function AppLayout({ children }: LayoutProps<"/app">) {
  return (
    <div className="md:flex">
      <Suspense fallback={<aside className="bg-panel p-5 md:min-h-screen md:w-60" />}>
        <Sidebar />
      </Suspense>
      <main className="min-w-0 flex-1 p-6 md:p-10">
        <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>{children}</Suspense>
      </main>
    </div>
  );
}
