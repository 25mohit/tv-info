"use client";

import Link from "next/link";
import { useState } from "react";

import { PosterImage } from "@/components/shared/poster-image";
import { RatingBadge } from "@/components/shared/rating-badge";
import type { FilmographyEntry, Movie, Series } from "@/lib/data/types";
import { movieUrl, seriesUrl } from "@/lib/entity-url";
import { yearRange } from "@/lib/format";

type DisplayEntry = {
  entry: FilmographyEntry;
  roles: string[];
};

function resolveEntry(entry: FilmographyEntry) {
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
  return { entity, isMovie, movie, series };
}

function entryRole(entry: FilmographyEntry) {
  return entry.kind === "cast"
    ? entry.characterName
      ? `as ${entry.characterName}`
      : "Cast"
    : entry.job;
}

function prepareEntries(entries: FilmographyEntry[]) {
  const grouped = new Map<string, DisplayEntry>();
  for (const entry of entries) {
    const resolved = resolveEntry(entry);
    if (!resolved) continue;
    const key = `${resolved.isMovie ? "movie" : "series"}:${resolved.entity.id}`;
    const role = entryRole(entry);
    const existing = grouped.get(key);
    if (existing) {
      if (role && !existing.roles.includes(role)) existing.roles.push(role);
    } else {
      grouped.set(key, { entry, roles: role ? [role] : [] });
    }
  }
  return [...grouped.values()];
}

function FilmographyRow({ item }: { item: DisplayEntry }) {
  const { entry, roles } = item;
  const resolved = resolveEntry(entry);
  if (!resolved) return null;
  const { entity, movie, series } = resolved;
  const href = movie ? movieUrl(movie) : seriesUrl(series!);
  const year = movie ? movie.releaseDate?.slice(0, 4) ?? "—" : yearRange(series!);
  const role = roles.slice(0, 3).join(" · ");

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

function FilmographyGroup({
  title,
  entries,
  initiallyVisible = 8,
}: {
  title?: string;
  entries: DisplayEntry[];
  initiallyVisible?: number;
}) {
  const [expanded, setExpanded] = useState(false);
  if (entries.length === 0) return null;
  const visibleEntries = expanded ? entries : entries.slice(0, initiallyVisible);
  const hiddenCount = entries.length - initiallyVisible;

  return (
    <div className="space-y-2">
      {title ? (
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-heading text-base font-semibold">{title}</h3>
          <span className="text-xs tabular-nums text-muted-foreground">
            {entries.length} {entries.length === 1 ? "title" : "titles"}
          </span>
        </div>
      ) : null}
      <div className="divide-y rounded-xl border bg-card px-1 sm:px-2">
        {visibleEntries.map((item) => {
          const resolved = resolveEntry(item.entry);
          return resolved ? (
            <FilmographyRow
              key={`${resolved.isMovie ? "movie" : "series"}:${resolved.entity.id}`}
              item={item}
            />
          ) : null;
        })}
      </div>
      {hiddenCount > 0 ? (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((value) => !value)}
          className="rounded-sm text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          {expanded ? "Show fewer" : `Show all ${entries.length}`}
        </button>
      ) : null}
    </div>
  );
}

export function FilmographyList({
  title,
  entries,
  categorized = false,
}: {
  title: string;
  entries: FilmographyEntry[];
  categorized?: boolean;
}) {
  if (entries.length === 0) return null;
  const prepared = prepareEntries(entries);
  const movies = prepared.filter(({ entry }) => resolveEntry(entry)?.isMovie);
  const appearances = prepared.filter(({ entry, roles }) =>
    !resolveEntry(entry)?.isMovie && roles.some((role) => /^as (self|himself|herself)\b/i.test(role)),
  );
  const appearanceIds = new Set(appearances.map(({ entry }) => resolveEntry(entry)?.entity.id));
  const television = prepared.filter(({ entry }) => {
    const resolved = resolveEntry(entry);
    return resolved && !resolved.isMovie && !appearanceIds.has(resolved.entity.id);
  });

  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-heading text-xl font-semibold tracking-tight">
          {title}
        </h2>
        <span className="text-sm text-muted-foreground">
          {prepared.length} {prepared.length === 1 ? "title" : "titles"}
        </span>
      </div>
      {categorized ? (
        <div className="space-y-6">
          <FilmographyGroup title="Movies" entries={movies} />
          <FilmographyGroup title="TV roles" entries={television} />
          <FilmographyGroup title="Self & guest appearances" entries={appearances} />
        </div>
      ) : (
        <FilmographyGroup entries={prepared} />
      )}
    </section>
  );
}
