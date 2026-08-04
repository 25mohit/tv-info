import Link from "next/link";

import { RatingBadge } from "@/components/shared/rating-badge";
import { StillImage } from "@/components/shared/still-image";
import type { Episode, Series } from "@/lib/data/types";
import { episodeUrl } from "@/lib/entity-url";
import { episodeCode, formatDate, formatRuntime } from "@/lib/format";

export function EpisodeRow({
  episode,
  series,
}: {
  episode: Episode;
  series: Pick<Series, "slug" | "publicId">;
}) {
  const meta = [formatDate(episode.airDate), formatRuntime(episode.runtimeMinutes)]
    .filter(Boolean)
    .join(" · ");

  return (
    <Link
      href={episodeUrl(series, episode.seasonNumber, episode.number)}
      className="group flex gap-4 rounded-lg px-2 py-3 transition-all duration-150 hover:bg-accent/50 active:scale-[0.995] active:bg-accent sm:px-3"
    >
      <StillImage
        src={episode.stillUrl}
        alt=""
        sizes="(min-width: 640px) 176px, 144px"
        className="w-36 shrink-0 sm:w-44"
      />
      <div className="min-w-0 flex-1 space-y-1 py-0.5">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <span className="font-mono text-xs text-muted-foreground">
            {episodeCode(episode.seasonNumber, episode.number)}
          </span>
          <h3 className="text-sm font-medium leading-snug group-hover:text-primary sm:text-base">
            {episode.title}
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
          {meta ? <span>{meta}</span> : null}
          <RatingBadge rating={episode.rating} className="text-xs" />
        </div>
        {episode.overview ? (
          <p className="line-clamp-2 hidden text-sm text-muted-foreground sm:block">
            {episode.overview}
          </p>
        ) : null}
      </div>
    </Link>
  );
}
