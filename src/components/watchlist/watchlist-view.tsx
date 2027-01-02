"use client";

import Link from "next/link";
import { BookmarkPlus, Trash2 } from "lucide-react";

import { PosterImage } from "@/components/shared/poster-image";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  useWatchlist,
  WATCH_STATUS_LABELS,
  type WatchlistEntry,
  type WatchStatus,
} from "@/hooks/use-watchlist";
import { movieUrl, seriesUrl } from "@/lib/entity-url";
import { watchlistIdentity } from "@/lib/watchlist-store";

const STATUS_ORDER: WatchStatus[] = ["watching", "planned", "completed"];

function WatchlistRow({ entry }: { entry: WatchlistEntry }) {
  const entityType = entry.entityType ?? "series";
  const entityId = entry.entityId ?? entry.seriesId!;
  const href = entry.publicId
    ? entityType === "movie"
      ? movieUrl({ slug: entry.slug, publicId: entry.publicId })
      : seriesUrl({ slug: entry.slug, publicId: entry.publicId })
    : `/${entityType}/${entry.slug}`;
  const { setStatus, remove } = useWatchlist();

  return (
    <li className="flex items-center gap-4 py-3">
      <Link
        href={href}
        aria-label={entry.title}
        className="flex min-w-0 flex-1 items-center gap-4 font-medium leading-snug hover:text-primary"
      >
        <PosterImage
          src={entry.posterUrl}
          alt={`${entry.title} poster`}
          sizes="56px"
          className="w-14 shrink-0"
        />
        <span className="min-w-0">{entry.title}</span>
      </Link>
      <Select
        value={entry.status}
        onValueChange={(v) => setStatus(entityId, v as WatchStatus, entityType)}
      >
        <SelectTrigger
          className="w-36"
          aria-label={`Status for ${entry.title}`}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {STATUS_ORDER.map((status) => (
            <SelectItem key={status} value={status}>
              {WATCH_STATUS_LABELS[status]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button
        variant="ghost"
        size="icon"
        aria-label={`Remove ${entry.title} from watchlist`}
        onClick={() => remove(entityId, entityType)}
      >
        <Trash2 className="size-4" aria-hidden />
      </Button>
    </li>
  );
}

export function WatchlistView() {
  const { entries } = useWatchlist();

  if (entries.length === 0) {
    return (
      <EmptyState
        icon={BookmarkPlus}
        title="Your watchlist is empty"
        description="Open any series or movie and choose “Add to watchlist.” Guest entries stay on this device and sync automatically when you sign in."
      >
        <Button asChild>
          <Link href="/series">Browse series</Link>
        </Button>
      </EmptyState>
    );
  }

  return (
    <div className="space-y-8">
      {STATUS_ORDER.map((status) => {
        const group = entries
          .filter((e) => e.status === status)
          .sort((a, b) => b.addedAt - a.addedAt);
        if (group.length === 0) return null;
        return (
          <section key={status} className="space-y-2">
            <h2 className="font-heading text-xl font-semibold">
              {WATCH_STATUS_LABELS[status]}{" "}
              <span className="text-sm font-normal text-muted-foreground">
                ({group.length})
              </span>
            </h2>
            <ul className="divide-y rounded-xl border bg-card px-4">
              {group.map((entry) => (
                <WatchlistRow key={watchlistIdentity(entry)} entry={entry} />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
