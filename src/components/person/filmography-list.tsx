import Link from "next/link";

import { PosterImage } from "@/components/shared/poster-image";
import { RatingBadge } from "@/components/shared/rating-badge";
import type { FilmographyEntry } from "@/lib/data/types";
import { movieUrl, seriesUrl } from "@/lib/entity-url";
import { yearRange } from "@/lib/format";

function FilmographyRow({ entry }: { entry: FilmographyEntry }) {
  const entity = entry.entity;
  const href = entry.entityType === "movie" ? movieUrl(entry.movie) : seriesUrl(entry.series);
  const year = entry.entityType === "movie"
    ? entry.movie.releaseDate?.slice(0, 4) ?? "—"
    : yearRange(entry.series);
  const role =
    entry.kind === "cast"
      ? entry.characterName
        ? `as ${entry.characterName}`
        : "Cast"
      : entry.job;

  return (
    <Link
      href={href}
      className="group flex items-center gap-4 rounded-lg px-2 py-2.5 transition-all duration-150 hover:bg-accent/50 active:scale-[0.995] active:bg-accent sm:px-3"
    >
      <PosterImage
        src={entity.posterUrl}
        alt=""
        sizes="56px"
        className="w-12 shrink-0 sm:w-14"
      />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium leading-snug group-hover:text-primary">
          {entity.title}
        </p>
        {role ? (
          <p className="truncate text-sm text-muted-foreground">{role}</p>
        ) : null}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-0.5 text-sm text-muted-foreground">
        <span>{year}</span>
        <RatingBadge rating={entity.rating} className="text-xs" />
      </div>
    </Link>
  );
}

export function FilmographyList({
  title,
  entries,
}: {
  title: string;
  entries: FilmographyEntry[];
}) {
  if (entries.length === 0) return null;
  return (
    <section className="space-y-3">
      <h2 className="font-heading text-xl font-semibold tracking-tight">
        {title}
      </h2>
      <div className="divide-y rounded-xl border bg-card px-1 sm:px-2">
        {entries.map((entry) => (
          <FilmographyRow key={entry.id} entry={entry} />
        ))}
      </div>
    </section>
  );
}
