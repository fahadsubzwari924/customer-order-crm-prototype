import Link from "next/link";
import { Suspense } from "react";
import { DemoBadge } from "@/components/demo-badge";
import { NavLinks, NavLinksStatic } from "@/components/nav-links";

export const PRODUCT_NAME = "OrderSync";

export function SiteHeader() {
  return (
    <header className="border-b border-border bg-surface">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-3 sm:px-6">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <Link href="/" className="flex min-h-10 items-center gap-2 font-semibold text-text">
            <svg aria-hidden viewBox="0 0 32 32" className="size-7 shrink-0">
              <rect width="32" height="32" rx="6" className="fill-accent" />
              <path
                d="M9 12h11l-3-3M23 20H12l3 3"
                fill="none"
                className="stroke-accent-contrast"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            {PRODUCT_NAME}
          </Link>
          <Suspense fallback={<NavLinksStatic />}>
            <NavLinks />
          </Suspense>
        </div>
        <DemoBadge />
      </div>
    </header>
  );
}
