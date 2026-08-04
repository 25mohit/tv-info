"use client";

import { Bookmark, BookmarkCheck, Check, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  useWatchlist,
  WATCH_STATUS_LABELS,
  type WatchStatus,
} from "@/hooks/use-watchlist";
import type { Series } from "@/lib/data/types";

const STATUSES = Object.keys(WATCH_STATUS_LABELS) as WatchStatus[];

export function WatchlistButton({ series }: { series: Series }) {
  const { get, add, setStatus, remove } = useWatchlist();
  const entry = get(series.id);

  const summary = {
    seriesId: series.id,
    slug: series.slug,
    publicId: series.publicId,
    title: series.title,
    posterUrl: series.posterUrl,
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant={entry ? "secondary" : "default"}>
          {entry ? (
            <>
              <BookmarkCheck className="size-4 text-primary" aria-hidden />
              {WATCH_STATUS_LABELS[entry.status]}
            </>
          ) : (
            <>
              <Bookmark className="size-4" aria-hidden />
              Add to watchlist
            </>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        {STATUSES.map((status) => (
          <DropdownMenuItem
            key={status}
            onClick={() =>
              entry ? setStatus(series.id, status) : add(summary, status)
            }
          >
            <Check
              className={`size-4 ${entry?.status === status ? "opacity-100" : "opacity-0"}`}
              aria-hidden
            />
            {WATCH_STATUS_LABELS[status]}
          </DropdownMenuItem>
        ))}
        {entry ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              onClick={() => remove(series.id)}
            >
              <Trash2 className="size-4" aria-hidden />
              Remove
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
