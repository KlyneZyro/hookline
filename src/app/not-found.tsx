import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto grid min-h-[60vh] max-w-md content-center gap-3 px-6">
      <p className="label">404</p>
      <h1 className="text-2xl font-semibold">Not found</h1>
      <p className="text-muted">It doesn&apos;t exist, or you don&apos;t have access to it.</p>
      <Link href="/app" className="underline">Back to Hookline</Link>
    </main>
  );
}
