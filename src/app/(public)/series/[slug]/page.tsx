import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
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
import { EntityEngagement } from "@/components/shared/entity-engagement";
import {
  getAllSeriesSlugs,
  getRelatedSeries,
  getSeasons,
  getSeriesByPublicId,
  getSeriesBySlug,
  getSeriesCredits,
  getTopEpisodes,
  listGenres,
} from "@/lib/data";
import type { Series } from "@/lib/data/types";
import {
  episodeCode,
  episodeLabel,
  formatDate,
  formatRuntime,
  seasonLabel,
  yearRange,
} from "@/lib/format";
import { seriesJsonLd } from "@/lib/seo";
import { episodeUrl, seriesUrl } from "@/lib/entity-url";
import { countryLabel, industryLabel, languageLabel } from "@/lib/catalog-labels";

type SeriesRouteParams = { slug: string; publicId?: string };

export const revalidate = 3600;

export async function generateStaticParams() {
  return (await getAllSeriesSlugs()).map((slug) => ({ slug }));
}

async function resolveSeries({ slug, publicId }: SeriesRouteParams) {
  return publicId ? getSeriesByPublicId(publicId) : getSeriesBySlug(slug);
}

export async function generateMetadata({
  params,
}: {
  params: Promise<SeriesRouteParams>;
}): Promise<Metadata> {
  const routeParams = await params;
  const series = await resolveSeries(routeParams);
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
  params: Promise<SeriesRouteParams>;
}) {
  const routeParams = await params;
  const series = await resolveSeries(routeParams);
  if (!series) notFound();
  if (!routeParams.publicId || routeParams.slug !== series.slug) {
    redirect(seriesUrl(series));
  }

  const [seasons, credits, related, allGenres, topEpisodes] =
    await Promise.all([
      getSeasons(series.id),
      getSeriesCredits(series.id),
      getRelatedSeries(series.id),
      listGenres("series"),
      getTopEpisodes(series.id),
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
            {series.industryTags?.length ? <div className="flex flex-wrap gap-2">{series.industryTags.map((tag) => <Badge key={tag} variant="outline">{industryLabel(tag)}</Badge>)}</div> : null}
            <p className="leading-relaxed text-foreground/90">
              {series.overview}
            </p>
            <div className="pt-1">
              <WatchlistButton series={series} />
            </div>
            <EntityEngagement
              entityType="series"
              entityId={series.id}
              publicId={series.publicId}
            />
          </div>
        </div>
      </section>

      <div className="container-page py-12">
        <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
          <div className="min-w-0 space-y-12">
        {seasons.length > 0 ? (
          <Section title="Seasons">
            <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {seasons.map((season) => (
                <SeasonCard
                  key={season.id}
                  season={season}
                  series={series}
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

          </div>

          {/* Facts sidebar */}
          <aside className="space-y-6 lg:sticky lg:top-32 lg:self-start">
            <div className="rounded-xl border bg-card p-5">
              <h2 className="font-heading font-semibold">Series facts</h2>
              <dl className="mt-4 space-y-2.5 border-t pt-4 text-sm">
                {(
                  [
                    { label: "Status", value: STATUS_LABEL[series.status] },
                    { label: "Premiered", value: formatDate(series.firstAirDate) },
                    {
                      label: "Ended",
                      value:
                        series.status === "ended"
                          ? formatDate(series.lastAirDate)
                          : undefined,
                    },
                    { label: "Network", value: series.network },
                    { label: "Language", value: series.language },
                    { label: "Origin", value: series.originCountries?.map(countryLabel).join(", ") },
                    { label: "Production countries", value: series.productionCountries?.map(countryLabel).join(", ") },
                    { label: "Spoken languages", value: series.spokenLanguages?.map(languageLabel).join(", ") },
                    { label: "Production companies", value: series.productionCompanies?.join(", ") },
                    { label: "Public ID", value: series.publicId },
                    {
                      label: "Episode runtime",
                      value: formatRuntime(series.runtimeMinutes),
                    },
                  ] as { label: string; value?: string }[]
                )
                  .filter((f) => f.value)
                  .map((fact) => (
                    <div
                      key={fact.label}
                      className="flex items-baseline justify-between gap-4"
                    >
                      <dt className="text-muted-foreground">{fact.label}</dt>
                      <dd className="text-right font-medium">{fact.value}</dd>
                    </div>
                  ))}
                {series.rating ? (
                  <div className="flex items-baseline justify-between gap-4">
                    <dt className="text-muted-foreground">Rating</dt>
                    <dd>
                      <RatingBadge rating={series.rating} />
                    </dd>
                  </div>
                ) : null}
              </dl>
              {series.officialSite || series.tvmazeId ? (
                <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 border-t pt-4 text-sm">
                  {series.officialSite ? (
                    <a
                      href={series.officialSite}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 text-primary underline-offset-4 hover:underline"
                    >
                      Official site
                      <ExternalLink className="size-3.5" aria-hidden />
                    </a>
                  ) : null}
                  {series.tvmazeId ? (
                    <a
                      href={`https://www.tvmaze.com/shows/${series.tvmazeId}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                    >
                      TVmaze
                      <ExternalLink className="size-3.5" aria-hidden />
                    </a>
                  ) : null}
                </div>
              ) : null}
            </div>

            {topEpisodes.length > 0 ? (
              <div className="rounded-xl border bg-card p-5">
                <h2 className="font-heading font-semibold">
                  Top-rated episodes
                </h2>
                <ol className="mt-3 space-y-0.5">
                  {topEpisodes.map((e, i) => (
                    <li key={e.id}>
                      <Link
                        href={episodeUrl(series, e.seasonNumber, e.number)}
                        className="group -mx-2 flex items-center gap-3 rounded-md px-2 py-1.5 transition-colors hover:bg-accent"
                      >
                        <span className="w-4 shrink-0 text-center font-mono text-xs text-muted-foreground">
                          {i + 1}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="line-clamp-1 text-sm font-medium group-hover:text-primary">
                            {e.title}
                          </span>
                          <span className="font-mono text-xs text-muted-foreground">
                            {episodeCode(e.seasonNumber, e.number)}
                          </span>
                        </span>
                        <RatingBadge
                          rating={e.rating}
                          className="shrink-0 text-xs"
                        />
                      </Link>
                    </li>
                  ))}
                </ol>
              </div>
            ) : null}
          </aside>
        </div>

        {credits.crew.length > 0 || related.length > 0 ? (
        <div className="mt-12 grid gap-12 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0 space-y-12">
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
        </div>
        ) : null}
      </div>
    </article>
  );
}
