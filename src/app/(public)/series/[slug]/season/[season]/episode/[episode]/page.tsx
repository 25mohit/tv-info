import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";

import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { JsonLd } from "@/components/shared/json-ld";
import { PosterImage } from "@/components/shared/poster-image";
import { RatingBadge } from "@/components/shared/rating-badge";
import { StillImage } from "@/components/shared/still-image";
import {
  getAllEpisodeParams,
  getEpisode,
  getSeasonWithEpisodes,
  getSeriesByPublicId,
  getSeriesBySlug,
} from "@/lib/data";
import type { Episode, Series } from "@/lib/data/types";
import { episodeUrl, seasonUrl, seriesUrl } from "@/lib/entity-url";
import { episodeCode, formatDate, formatRuntime } from "@/lib/format";
import { breadcrumbJsonLd, episodeJsonLd } from "@/lib/seo";
import { cn } from "@/lib/utils";

interface EpisodeRouteParams {
  slug: string;
  publicId?: string;
  season: string;
  episode: string;
}

export const revalidate = 3600;

export async function generateStaticParams() {
  return (await getAllEpisodeParams()).map(({ slug, season, episode }) => ({
    slug,
    season,
    episode,
  }));
}

function parsePositiveInt(raw: string): number | null {
  const n = Number.parseInt(raw, 10);
  return Number.isNaN(n) || n < 0 || String(n) !== raw ? null : n;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<EpisodeRouteParams>;
}): Promise<Metadata> {
  const { slug, publicId, season, episode } = await params;
  const s = parsePositiveInt(season);
  const e = parsePositiveInt(episode);
  if (s === null || e === null) return {};
  const series = publicId
    ? await getSeriesByPublicId(publicId)
    : await getSeriesBySlug(slug);
  const data = series ? await getEpisode(series.id, s, e) : null;
  if (!series || !data) return {};
  return {
    title: `${data.episode.title} (${series.title} ${episodeCode(s, e)})`,
    description:
      data.episode.overview?.slice(0, 160) ??
      `${series.title} ${episodeCode(s, e)} — ${data.episode.title}`,
  };
}

function NeighborCard({
  episode,
  direction,
  series,
}: {
  episode: Episode;
  direction: "prev" | "next";
  series: Pick<Series, "slug" | "publicId">;
}) {
  const isNext = direction === "next";
  return (
    <Link
      href={episodeUrl(series, episode.seasonNumber, episode.number)}
      rel={direction}
      className={cn(
        "group flex items-center gap-3 rounded-xl border bg-card p-3 transition-all duration-150 hover:border-primary/50 active:scale-[0.98]",
        isNext && "sm:flex-row-reverse sm:text-right",
      )}
    >
      <StillImage
        src={episode.stillUrl}
        alt=""
        sizes="112px"
        className="w-24 shrink-0 sm:w-28"
      />
      <div className="min-w-0">
        <p className="flex items-center gap-1 text-xs text-muted-foreground">
          {!isNext ? (
            <ChevronLeft className="size-3.5" aria-hidden />
          ) : null}
          {isNext ? "Next episode" : "Previous episode"}
          {isNext ? <ChevronRight className="size-3.5" aria-hidden /> : null}
        </p>
        <p className="mt-1 line-clamp-1 font-medium leading-snug group-hover:text-primary">
          {episode.title}
        </p>
        <p className="mt-0.5 font-mono text-xs text-muted-foreground">
          {episodeCode(episode.seasonNumber, episode.number)}
        </p>
      </div>
    </Link>
  );
}

export default async function EpisodePage({
  params,
}: {
  params: Promise<EpisodeRouteParams>;
}) {
  const { slug, publicId, season: rawSeason, episode: rawEpisode } = await params;
  const seasonNumber = parsePositiveInt(rawSeason);
  const episodeNumber = parsePositiveInt(rawEpisode);
  if (seasonNumber === null || episodeNumber === null) notFound();

  const series = publicId
    ? await getSeriesByPublicId(publicId)
    : await getSeriesBySlug(slug);
  if (!series) notFound();
  if (!publicId || slug !== series.slug) {
    redirect(episodeUrl(series, seasonNumber, episodeNumber));
  }

  const [data, seasonData] = await Promise.all([
    getEpisode(series.id, seasonNumber, episodeNumber),
    getSeasonWithEpisodes(series.id, seasonNumber),
  ]);
  if (!data) notFound();
  const { episode, prev, next } = data;
  const seasonEpisodes = seasonData?.episodes ?? [];

  const crumbs = [
    { label: "Series", href: "/series" },
    { label: series.title, href: seriesUrl(series) },
    {
      label: `Season ${episode.seasonNumber}`,
      href: seasonUrl(series, episode.seasonNumber),
    },
    { label: `Episode ${episode.number}` },
  ];

  const facts: { label: string; value: React.ReactNode }[] = [
    { label: "First aired", value: formatDate(episode.airDate) },
    { label: "Runtime", value: formatRuntime(episode.runtimeMinutes) },
    {
      label: "Rating",
      value: episode.rating ? <RatingBadge rating={episode.rating} /> : null,
    },
    { label: "Network", value: series.network },
  ].filter((f) => f.value);

  return (
    <div className="container-page space-y-8 py-10">
      <JsonLd data={episodeJsonLd(series, episode)} />
      <JsonLd data={breadcrumbJsonLd(crumbs)} />
      <Breadcrumbs items={crumbs} />

      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_320px]">
        {/* Main column */}
        <article className="min-w-0 space-y-6">
          <header className="space-y-2">
            <p className="text-sm text-muted-foreground">
              <Link
                href={seriesUrl(series)}
                className="font-medium text-foreground transition-colors hover:text-primary"
              >
                {series.title}
              </Link>{" "}
              <span aria-hidden>·</span>{" "}
              <span className="font-mono">
                {episodeCode(episode.seasonNumber, episode.number)}
              </span>
            </p>
            <h1 className="font-heading text-3xl font-bold tracking-tight sm:text-4xl">
              {episode.title}
            </h1>
          </header>

          <StillImage
            src={episode.stillUrl}
            alt={`Still from ${episode.title}`}
            sizes="(min-width: 1024px) 860px, 100vw"
            priority
            className="rounded-xl shadow-lg"
          />

          {episode.overview ? (
            <p className="max-w-2xl text-lg leading-relaxed text-foreground/90">
              {episode.overview}
            </p>
          ) : (
            <p className="text-sm italic text-muted-foreground">
              No synopsis available for this episode yet.
            </p>
          )}

          {prev || next ? (
            <nav
              aria-label="Episode navigation"
              className="grid gap-4 border-t pt-6 sm:grid-cols-2"
            >
              {prev ? (
                <NeighborCard
                  episode={prev}
                  direction="prev"
                  series={series}
                />
              ) : (
                <span className="hidden sm:block" />
              )}
              {next ? (
                <NeighborCard
                  episode={next}
                  direction="next"
                  series={series}
                />
              ) : null}
            </nav>
          ) : null}
        </article>

        {/* Facts sidebar */}
        <aside className="space-y-6">
          <div className="rounded-xl border bg-card p-5">
            <div className="flex items-center gap-4">
              <PosterImage
                src={series.posterUrl}
                alt=""
                sizes="56px"
                className="w-14 shrink-0"
              />
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">Part of</p>
                <Link
                  href={seriesUrl(series)}
                  className="font-heading font-semibold leading-snug transition-colors hover:text-primary"
                >
                  {series.title}
                </Link>
              </div>
            </div>
            <dl className="mt-4 space-y-2.5 border-t pt-4 text-sm">
              {facts.map((fact) => (
                <div
                  key={fact.label}
                  className="flex items-baseline justify-between gap-4"
                >
                  <dt className="text-muted-foreground">{fact.label}</dt>
                  <dd className="text-right font-medium">{fact.value}</dd>
                </div>
              ))}
            </dl>
          </div>

          {seasonEpisodes.length > 1 ? (
            <div className="rounded-xl border bg-card p-5">
              <div className="flex items-baseline justify-between gap-4">
                <h2 className="font-heading font-semibold">
                  Season {episode.seasonNumber}
                </h2>
                <Link
                  href={seasonUrl(series, episode.seasonNumber)}
                  className="inline-flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-primary"
                >
                  View all
                  <ArrowRight className="size-3" aria-hidden />
                </Link>
              </div>
              <ol className="mt-3 max-h-80 space-y-0.5 overflow-y-auto text-sm">
                {seasonEpisodes.map((e) => {
                  const isCurrent = e.number === episode.number;
                  return (
                    <li key={e.id}>
                      <Link
                        href={episodeUrl(series, e.seasonNumber, e.number)}
                        aria-current={isCurrent ? "page" : undefined}
                        className={cn(
                          "flex items-baseline gap-3 rounded-md px-2 py-1.5 transition-colors",
                          isCurrent
                            ? "bg-primary/10 font-medium text-primary"
                            : "text-muted-foreground hover:bg-accent hover:text-foreground",
                        )}
                      >
                        <span className="w-7 shrink-0 font-mono text-xs">
                          E{e.number}
                        </span>
                        <span className="line-clamp-1">{e.title}</span>
                      </Link>
                    </li>
                  );
                })}
              </ol>
            </div>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
