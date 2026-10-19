import Link from "next/link";
import { Bookmark, Tv } from "lucide-react";

import { MobileNav } from "@/components/layout/mobile-nav";
import { AccountMenu } from "@/components/auth/account-menu";
import { SectionNav } from "@/components/layout/nav-links";
import { SearchCommand } from "@/components/search/search-command";
import { Button } from "@/components/ui/button";
import { getTrendingContent } from "@/lib/data";

export async function SiteHeader() {
  // The global shell should still render when Atlas is temporarily
  // unreachable. Database-backed pages and account actions can then show
  // their own scoped state instead of the header crashing the entire route.
  const searchSuggestions = await getTrendingContent(18).catch(() => []);
  return (
    <header className="sticky top-0 z-50 border-b bg-background/90 backdrop-blur supports-backdrop-filter:bg-background/70">
      {/* Brand accent line */}
      <div
        aria-hidden
        className="h-0.5 bg-linear-to-r from-primary via-primary/35 to-transparent"
      />

      {/* Row 1 — brand · search · account */}
      <div className="container-page grid h-14 grid-cols-[auto_1fr_auto] items-center gap-3 sm:gap-6">
        <Link
          href="/"
          className="flex items-center gap-2.5 font-heading text-lg font-bold tracking-tight"
        >
          <span className="flex size-8 items-center justify-center rounded-lg bg-primary/15 text-primary">
            <Tv className="size-4.5" aria-hidden />
          </span>
          <span>
            tv<span className="text-primary">info</span>
          </span>
        </Link>

        <div className="flex justify-end sm:justify-center">
          <SearchCommand initialSuggestions={searchSuggestions} />
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            variant="ghost"
            size="sm"
            className="hidden text-muted-foreground md:inline-flex"
            asChild
          >
            <Link href="/watchlist">
              <Bookmark className="size-4" aria-hidden />
              Watchlist
            </Link>
          </Button>
          <AccountMenu />
          <MobileNav />
        </div>
      </div>

      {/* Row 2 — section nav */}
      <div className="hidden border-t border-border/50 md:block">
        <SectionNav className="container-page" />
      </div>
    </header>
  );
}
