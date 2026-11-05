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
import type { Movie, Series } from "@/lib/data/types";

const STATUSES = Object.keys(WATCH_STATUS_LABELS) as WatchStatus[];

export function WatchlistButton(props: { series: Series; movie?: never } | { movie: Movie; series?: never }) {
  const { get, add, setStatus, remove } = useWatchlist();
  const entity = props.series ?? props.movie;
  const entityType: "series" | "movie" = props.movie ? "movie" : "series";
  const entry = get(entity.id, entityType);

  const summary = {
    entityType,
    entityId: entity.id,
    ...(entityType === "series" ? { seriesId: entity.id } : {}),
    slug: entity.slug,
    publicId: entity.publicId,
    title: entity.title,
    posterUrl: entity.posterUrl,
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
              entry ? setStatus(entity.id, status, entityType) : add(summary, status)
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
              onClick={() => remove(entity.id, entityType)}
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
