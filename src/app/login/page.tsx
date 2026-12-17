import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

async function Form({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const { next } = await searchParams;
  // Demo shortcuts only appear when explicitly enabled (local/dev seed data).
  const showDemo = process.env.NEXT_PUBLIC_SHOW_DEMO_ACCOUNTS === "true";
  return <LoginForm next={typeof next === "string" ? next : undefined} showDemo={showDemo} />;
}

export default function LoginPage(props: PageProps<"/login">) {
  return (
    <main className="mx-auto grid min-h-screen max-w-md content-center px-6">
      <Link href="/" className="font-mono text-sm">hookline_</Link>
      <h1 className="mt-6 text-2xl font-semibold">Sign in</h1>
      <div className="mt-6 rounded-md border border-line bg-panel p-6">
        <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
          <Form searchParams={props.searchParams} />
        </Suspense>
      </div>
    </main>
  );
}
