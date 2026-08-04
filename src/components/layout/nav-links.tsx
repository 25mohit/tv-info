"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

export const NAV_LINKS = [
  { href: "/series", label: "Series", match: ["/series"] },
  { href: "/genres", label: "Genres", match: ["/genres", "/genre"] },
  { href: "/people", label: "People", match: ["/people", "/person"] },
] as const;

function isActive(pathname: string, prefixes: readonly string[]) {
  return prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/** Section nav with an underline indicator on the active section. */
export function SectionNav({ className }: { className?: string }) {
  const pathname = usePathname();

  return (
    <nav aria-label="Sections" className={cn("flex items-center gap-7", className)}>
      {NAV_LINKS.map((link) => {
        const active = isActive(pathname, link.match);
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative flex h-10 items-center text-sm font-medium transition-all active:opacity-60",
              active
                ? "text-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {link.label}
            {active ? (
              <span
                aria-hidden
                className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-primary"
              />
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
