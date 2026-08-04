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
import { seriesUrl } from "@/lib/entity-url";

const STATUS_ORDER: WatchStatus[] = ["watching", "planned", "completed"];

function WatchlistRow({ entry }: { entry: WatchlistEntry }) {
  const href = entry.publicId
    ? seriesUrl({ slug: entry.slug, publicId: entry.publicId })
    : `/series/${entry.slug}`;
  const { setStatus, remove } = useWatchlist();

  return (
    <li className="flex items-center gap-4 py-3">
      <Link href={href} className="shrink-0">
        <PosterImage
          src={entry.posterUrl}
          alt={`${entry.title} poster`}
          sizes="56px"
          className="w-14"
        />
      </Link>
      <Link
        href={href}
        className="min-w-0 flex-1 font-medium leading-snug hover:text-primary"
      >
        {entry.title}
      </Link>
      <Select
        value={entry.status}
        onValueChange={(v) => setStatus(entry.seriesId, v as WatchStatus)}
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
        onClick={() => remove(entry.seriesId)}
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
        description="Open any series and choose “Add to watchlist.” Guest entries stay on this device and sync automatically when you sign in."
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
                <WatchlistRow key={entry.seriesId} entry={entry} />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
