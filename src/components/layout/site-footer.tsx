import Link from "next/link";
import { Tv } from "lucide-react";
import { cacheLife } from "next/cache";

import { ThemeSwitcher } from "@/components/layout/theme-switcher";

const FOOTER_LINKS = [
  { href: "/series", label: "All series" },
  { href: "/movies", label: "Movies" },
  { href: "/genres", label: "Genres" },
  { href: "/people", label: "People" },
  { href: "/search", label: "Search" },
  { href: "/watchlist", label: "Watchlist" },
  { href: "/login", label: "Sign in" },
  { href: "/terms", label: "Terms" },
  { href: "/privacy", label: "Privacy" },
];

export async function SiteFooter() {
  "use cache";
  cacheLife("days");
  return (
    <footer className="mt-20 border-t">
      <div className="container-page flex flex-col gap-6 py-10 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-3">
          <span className="flex size-9 items-center justify-center rounded-lg bg-primary/15 text-primary">
            <Tv className="size-5" aria-hidden />
          </span>
          <div>
            <p className="font-heading text-base font-bold leading-none tracking-tight">
              tv<span className="text-primary">info</span>
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              The TV series encyclopedia
            </p>
          </div>
        </div>
        <nav aria-label="Footer">
          <ul className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
            {FOOTER_LINKS.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="text-muted-foreground transition-colors hover:text-foreground"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <div className="border-t">
        <div className="container-page flex flex-col gap-1.5 py-5 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {new Date().getFullYear()} tvinfo.space — made for people who
            never stop at one episode
          </p>
          <div className="flex items-center gap-4">
            <p>
              Data from{" "}
              <a
                href="https://www.tvmaze.com"
                rel="noreferrer"
                target="_blank"
                className="underline underline-offset-2 hover:text-foreground"
              >
                TVmaze
              </a>{" "}
              (CC BY-SA)
            </p>
            <ThemeSwitcher />
          </div>
        </div>
      </div>
    </footer>
  );
}
