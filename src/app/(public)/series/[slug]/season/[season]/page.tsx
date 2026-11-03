import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { EpisodeRow } from "@/components/series/episode-row";
import { Badge } from "@/components/ui/badge";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { JsonLd } from "@/components/shared/json-ld";
import { PosterImage } from "@/components/shared/poster-image";
import {
  getAllSeasonParams,
  getSeasons,
  getSeasonWithEpisodes,
  getSeriesByPublicId,
  getSeriesBySlug,
} from "@/lib/data";
import { seasonUrl, seriesUrl } from "@/lib/entity-url";
import { episodeLabel, formatDate } from "@/lib/format";
import { breadcrumbJsonLd, seasonJsonLd } from "@/lib/seo";
import { cn } from "@/lib/utils";

interface SeasonRouteParams {
  slug: string;
  publicId?: string;
  season: string;
}

export const revalidate = 3600;

export async function generateStaticParams() {
  return (await getAllSeasonParams()).map(({ slug, season }) => ({
    slug,
    season,
  }));
}

function parseSeasonNumber(raw: string): number | null {
  const n = Number.parseInt(raw, 10);
  return Number.isNaN(n) || n < 0 || String(n) !== raw ? null : n;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<SeasonRouteParams>;
}): Promise<Metadata> {
  const { slug, publicId, season } = await params;
  const seasonNumber = parseSeasonNumber(season);
  const series = publicId
    ? await getSeriesByPublicId(publicId)
    : await getSeriesBySlug(slug);
  if (!series || seasonNumber === null) return {};
  return {
    title: `${series.title} — Season ${seasonNumber}`,
    description: `Every episode of ${series.title} Season ${seasonNumber}: air dates, synopses, and ratings.`,
  };
}

export default async function SeasonPage({
  params,
}: {
  params: Promise<SeasonRouteParams>;
}) {
  const { slug, publicId, season: rawSeason } = await params;
  const seasonNumber = parseSeasonNumber(rawSeason);
  if (seasonNumber === null) notFound();

  const series = publicId
    ? await getSeriesByPublicId(publicId)
    : await getSeriesBySlug(slug);
  if (!series) notFound();
  if (!publicId || slug !== series.slug) {
    redirect(seasonUrl(series, seasonNumber));
  }

  const data = await getSeasonWithEpisodes(series.id, seasonNumber);
  if (!data) notFound();
  const { season, episodes } = data;

  const allSeasons = await getSeasons(series.id);

  const dateRange = [formatDate(season.airDate), formatDate(season.endDate)]
    .filter(Boolean)
    .join(" – ");

  const crumbs = [
    { label: "Series", href: "/series" },
    { label: series.title, href: seriesUrl(series) },
    { label: `Season ${season.number}` },
  ];

  return (
    <div className="container-page space-y-8 py-10">
      <JsonLd data={seasonJsonLd(series, season)} />
      <JsonLd data={breadcrumbJsonLd(crumbs)} />
      <Breadcrumbs items={crumbs} />

      <header className="flex flex-col gap-6 sm:flex-row">
        <PosterImage
          src={season.posterUrl ?? series.posterUrl}
          alt={`${series.title} Season ${season.number} poster`}
          sizes="160px"
          className="w-32 shrink-0 sm:w-40"
        />
        <div className="max-w-3xl space-y-3">
          <h1 className="font-heading text-2xl font-bold tracking-tight sm:text-3xl">
            {series.title}{" "}
            <span className="text-muted-foreground">
              — Season {season.number}
            </span>
          </h1>
          <p className="text-sm text-muted-foreground">
            {[episodeLabel(season.episodeCount), dateRange]
              .filter(Boolean)
              .join(" · ")}
          </p>
          {season.overview ? (
            <p className="leading-relaxed text-foreground/90">
              {season.overview}
            </p>
          ) : null}
        </div>
      </header>

      {allSeasons.length > 1 ? (
        <nav aria-label="Seasons" className="flex flex-wrap gap-2">
          {allSeasons.map((s) => (
            <Badge
              key={s.id}
              variant={s.number === season.number ? "default" : "secondary"}
              className={cn(
                "active:scale-90",
                s.number !== season.number && "hover:bg-accent",
              )}
              asChild
            >
              <Link
                href={seasonUrl(series, s.number)}
                aria-current={s.number === season.number ? "page" : undefined}
              >
                Season {s.number}
              </Link>
            </Badge>
          ))}
        </nav>
      ) : null}

      <section aria-label="Episodes" className="divide-y">
        {episodes.map((episode) => (
          <EpisodeRow key={episode.id} episode={episode} series={series} />
        ))}
      </section>
    </div>
  );
}
