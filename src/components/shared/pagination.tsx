import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { Button } from "@/components/ui/button";

interface PaginationProps {
  page: number;
  totalPages: number;
  basePath: string;
  /** Current query params to preserve across page links. */
  params?: Record<string, string | undefined>;
}

function pageHref(
  basePath: string,
  params: Record<string, string | undefined>,
  page: number,
): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) search.set(key, value);
  }
  if (page > 1) search.set("page", String(page));
  else search.delete("page");
  const qs = search.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}

export function Pagination({
  page,
  totalPages,
  basePath,
  params = {},
}: PaginationProps) {
  if (totalPages <= 1) return null;
  return (
    <nav
      aria-label="Pagination"
      className="flex items-center justify-center gap-2 pt-6 sm:gap-3"
    >
      {page > 1 ? (
        <Button
          variant="outline"
          size="sm"
          className="min-w-9 rounded-lg sm:min-w-24"
          asChild
        >
          <Link
            href={pageHref(basePath, params, page - 1)}
            rel="prev"
            aria-label="Previous page"
          >
            <ChevronLeft className="size-4" aria-hidden />
            <span className="hidden sm:inline">Previous</span>
          </Link>
        </Button>
      ) : (
        <Button
          variant="outline"
          size="sm"
          className="min-w-9 rounded-lg sm:min-w-24"
          disabled
          aria-label="Previous page"
        >
          <ChevronLeft className="size-4" aria-hidden />
          <span className="hidden sm:inline">Previous</span>
        </Button>
      )}

      <span className="min-w-24 rounded-lg bg-muted/40 px-3 py-2 text-center text-sm font-medium text-muted-foreground tabular-nums">
        Page {page}
      </span>

      {page < totalPages ? (
        <Button
          variant="outline"
          size="sm"
          className="min-w-9 rounded-lg sm:min-w-24"
          asChild
        >
          <Link
            href={pageHref(basePath, params, page + 1)}
            rel="next"
            aria-label="Next page"
          >
            <span className="hidden sm:inline">Next</span>
            <ChevronRight className="size-4" aria-hidden />
          </Link>
        </Button>
      ) : (
        <Button
          variant="outline"
          size="sm"
          className="min-w-9 rounded-lg sm:min-w-24"
          disabled
          aria-label="Next page"
        >
          <span className="hidden sm:inline">Next</span>
          <ChevronRight className="size-4" aria-hidden />
        </Button>
      )}
    </nav>
  );
}
