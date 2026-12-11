"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "Sync" },
  { href: "/app", label: "Your app (sample)" },
  { href: "/crm", label: "HubSpot" },
];

// Same links without the "current page" mark, shown while the path is read at runtime.
export function NavLinksStatic() {
  return <Links path="" />;
}

export function NavLinks() {
  return <Links path={usePathname()} />;
}

function Links({ path }: { path: string }) {
  return (
    <nav aria-label="Main" className="flex flex-wrap items-center gap-1 text-sm">
      {LINKS.map((l) => {
        const active = l.href === "/" ? path === "/" || path.startsWith("/records") : path.startsWith(l.href);
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? "page" : undefined}
            className={`inline-flex min-h-9 items-center rounded-md px-2.5 font-medium ${
              active ? "bg-ground text-text" : "text-muted hover:bg-ground hover:text-text"
            }`}
          >
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
