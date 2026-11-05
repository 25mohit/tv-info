"use client";

import { useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

export const NAV_LINKS = [
  { href: "/series", label: "Series", match: ["/series"] },
  { href: "/movies", label: "Movies", match: ["/movies", "/movie"] },
  { href: "/genres", label: "Genres", match: ["/genres", "/genre"] },
  { href: "/people", label: "People", match: ["/people", "/person"] },
  { href: "/platforms", label: "Platforms", match: ["/platforms", "/platform"] },
] as const;

function isActive(pathname: string, prefixes: readonly string[]) {
  return prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/** Section nav with an underline indicator on the active section. */
export function SectionNav({ className }: { className?: string }) {
  const pathname = usePathname();
  const navRef = useRef<HTMLElement>(null);
  const linkRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  const routeHref =
    NAV_LINKS.find((link) => isActive(pathname, link.match))?.href ?? null;
  const visualHref = routeHref;
  const [indicator, setIndicator] = useState({
    left: 0,
    width: 0,
    visible: false,
  });

  useLayoutEffect(() => {
    const activeIndex = NAV_LINKS.findIndex(
      (link) => link.href === visualHref,
    );
    const activeLink = linkRefs.current[activeIndex];

    const updateIndicator = () => {
      if (!activeLink) {
        setIndicator((current) => ({ ...current, visible: false }));
        return;
      }
      setIndicator({
        left: activeLink.offsetLeft,
        width: activeLink.offsetWidth,
        visible: true,
      });
    };

    updateIndicator();
    const observer = new ResizeObserver(updateIndicator);
    if (navRef.current) observer.observe(navRef.current);
    return () => observer.disconnect();
  }, [visualHref]);

  return (
    <nav
      ref={navRef}
      aria-label="Sections"
      className={cn("relative flex items-center gap-7", className)}
    >
      {NAV_LINKS.map((link, index) => {
        const active = link.href === visualHref;
        const currentPage = isActive(pathname, link.match);
        return (
          <Link
            key={link.href}
            ref={(element) => {
              linkRefs.current[index] = element;
            }}
            href={link.href}
            aria-current={currentPage ? "page" : undefined}
            className={cn(
              "relative z-10 flex h-10 items-center text-sm font-medium transition-[color,opacity,transform] duration-200 ease-out active:scale-[0.97] active:opacity-70 motion-reduce:transition-none",
              active
                ? "text-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {link.label}
          </Link>
        );
      })}
      <span
        aria-hidden
        className="pointer-events-none absolute bottom-0 left-0 h-0.5 rounded-full bg-primary shadow-[0_0_8px_color-mix(in_oklab,var(--primary)_35%,transparent)] transition-[transform,width,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
        style={{
          width: indicator.width,
          opacity: indicator.visible ? 1 : 0,
          transform: `translateX(${indicator.left}px)`,
        }}
      />
    </nav>
  );
}
