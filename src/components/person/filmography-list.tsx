import Link from "next/link";

import { PosterImage } from "@/components/shared/poster-image";
import { RatingBadge } from "@/components/shared/rating-badge";
import type { FilmographyEntry, Movie, Series } from "@/lib/data/types";
import { movieUrl, seriesUrl } from "@/lib/entity-url";
import { yearRange } from "@/lib/format";

function FilmographyRow({ entry }: { entry: FilmographyEntry }) {
  // During a backend-first/frontend-first rolling deployment, legacy responses
  // contain `series` but not the newer `entity`/`entityType` fields. Accept
  // both shapes and skip genuinely orphaned credits instead of failing SSG.
  const legacy = entry as Partial<FilmographyEntry> & {
    entity?: Movie | Series;
    movie?: Movie;
    series?: Series;
  };
  const isMovie = legacy.entityType === "movie" || Boolean(legacy.movie && !legacy.series);
  const movie = legacy.movie ?? (isMovie ? legacy.entity as Movie | undefined : undefined);
  const series = legacy.series ?? (!isMovie ? legacy.entity as Series | undefined : undefined);
  const entity = movie ?? series;
  if (!entity) return null;
  const href = movie ? movieUrl(movie) : seriesUrl(series!);
  const year = movie ? movie.releaseDate?.slice(0, 4) ?? "—" : yearRange(series!);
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
