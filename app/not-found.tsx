import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-lg flex-col items-start gap-4 rounded-lg border border-border bg-surface p-6">
      <p className="font-mono text-sm text-muted">404</p>
      <h1 className="font-display text-xl font-semibold">We can&apos;t find that page</h1>
      <p className="text-muted">The link may be old or mistyped, or the record isn&apos;t in your demo.</p>
      <Link
        href="/"
        className="inline-flex min-h-10 items-center rounded-md bg-accent px-4 text-sm font-semibold text-accent-contrast hover:opacity-90"
      >
        Back to the sync
      </Link>
    </div>
  );
}
