import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";

import { PersonCard } from "@/components/person/person-card";
import { CrewList } from "@/components/series/crew-list";
import { SeasonCard } from "@/components/series/season-card";
import { SeriesCard } from "@/components/series/series-card";
import { WatchlistButton } from "@/components/series/watchlist-button";
import { Badge } from "@/components/ui/badge";
import { GenrePill } from "@/components/shared/genre-pill";
import { JsonLd } from "@/components/shared/json-ld";
import { PosterImage } from "@/components/shared/poster-image";
import { Rail } from "@/components/shared/rail";
import { RatingBadge } from "@/components/shared/rating-badge";
import { Section } from "@/components/shared/section";
import {
  getAllSeriesSlugs,
  getRelatedSeries,
  getSeasons,
  getSeriesBySlug,
  getSeriesCredits,
  listGenres,
} from "@/lib/data";
import type { Series } from "@/lib/data/types";
import {
  episodeLabel,
  formatRuntime,
  seasonLabel,
  yearRange,
} from "@/lib/format";
import { seriesJsonLd } from "@/lib/seo";

export async function generateStaticParams() {
  const slugs = await getAllSeriesSlugs();
  return slugs.map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const series = await getSeriesBySlug(slug);
  if (!series) return {};
  return {
    title: series.title,
    description: series.overview.slice(0, 160),
    openGraph: {
      title: `${series.title} · tvinfo`,
      description: series.overview.slice(0, 200),
      images: series.posterUrl ? [series.posterUrl] : undefined,
    },
  };
}

const STATUS_LABEL: Record<Series["status"], string> = {
  airing: "Airing",
  ended: "Ended",
  upcoming: "Upcoming",
};

export default async function SeriesDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const series = await getSeriesBySlug(slug);
  if (!series) notFound();

  const [seasons, credits, related, allGenres] = await Promise.all([
    getSeasons(series.id),
    getSeriesCredits(series.id),
    getRelatedSeries(series.id),
    listGenres(),
  ]);
  const genres = allGenres.filter((g) => series.genres.includes(g.slug));

  const meta = [
    yearRange(series),
    seasonLabel(series.seasonCount),
    episodeLabel(series.episodeCount),
    formatRuntime(series.runtimeMinutes),
  ].filter(Boolean);

  return (
    <article>
      <JsonLd data={seriesJsonLd(series, genres)} />
      {/* Hero */}
      <section className="relative overflow-hidden border-b">
        {series.backdropUrl ? (
          <>
            <Image
              src={series.backdropUrl}
              alt=""
              aria-hidden
              fill
              priority
              sizes="100vw"
              className="object-cover object-top opacity-30"
            />
            <div
              aria-hidden
              className="absolute inset-0 bg-linear-to-t from-background via-background/60 to-background/20"
            />
          </>
        ) : null}
        <div className="container-page relative flex flex-col gap-8 py-10 sm:flex-row lg:py-16">
          <PosterImage
            src={series.posterUrl}
            alt={`${series.title} poster`}
            sizes="(min-width: 640px) 240px, 160px"
            priority
            className="w-40 shrink-0 shadow-xl sm:w-56 lg:w-60"
          />
          <div className="max-w-3xl space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant={series.status === "airing" ? "default" : "secondary"}
              >
                {STATUS_LABEL[series.status]}
              </Badge>
              {series.network ? (
                <Badge variant="outline">{series.network}</Badge>
              ) : null}
            </div>
            <h1 className="font-heading text-3xl font-bold tracking-tight sm:text-4xl lg:text-5xl">
              {series.title}
            </h1>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
              <RatingBadge rating={series.rating} />
              {meta.map((m) => (
                <span key={m}>{m}</span>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              {genres.map((g) => (
                <GenrePill key={g.slug} genre={g} />
              ))}
            </div>
            <p className="leading-relaxed text-foreground/90">
              {series.overview}
            </p>
            <div className="pt-1">
              <WatchlistButton series={series} />
            </div>
            {series.officialSite ? (
              <a
                href={series.officialSite}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-sm text-primary underline-offset-4 hover:underline"
              >
                Official site
                <ExternalLink className="size-3.5" aria-hidden />
              </a>
            ) : null}
          </div>
        </div>
      </section>

      <div className="container-page space-y-12 py-12">
        {seasons.length > 0 ? (
          <Section title="Seasons">
            <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {seasons.map((season) => (
                <SeasonCard
                  key={season.id}
                  season={season}
                  seriesSlug={series.slug}
                />
              ))}
            </div>
          </Section>
        ) : null}

        {credits.cast.length > 0 ? (
          <Section title="Cast">
            <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {credits.cast.map((member) => (
                <PersonCard
                  key={member.id}
                  person={member.person}
                  subtitle={member.characterName}
                />
              ))}
            </div>
          </Section>
        ) : null}

        {credits.crew.length > 0 ? (
          <Section title="Crew">
            <CrewList crew={credits.crew} />
          </Section>
        ) : null}

        {related.length > 0 ? (
          <Section title="More like this" href="/series">
            <Rail label={`Series similar to ${series.title}`}>
              {related.map((s) => (
                <SeriesCard key={s.id} series={s} />
              ))}
            </Rail>
          </Section>
        ) : null}
      </div>
    </article>
  );
}
