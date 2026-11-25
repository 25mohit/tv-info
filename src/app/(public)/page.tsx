import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { PersonCard } from "@/components/person/person-card";
import { ContentCard } from "@/components/home/content-card";
import { ContinueWatching } from "@/components/home/continue-watching";
import { CuratedCollections } from "@/components/home/curated-collections";
import { PopularPlatforms } from "@/components/home/popular-platforms";
import { TrendingSection } from "@/components/home/trending-section";
import { UpcomingReleases } from "@/components/home/upcoming-releases";
import { ScheduleSection } from "@/components/home/schedule-section";
import { SeriesCard } from "@/components/series/series-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { GenrePill } from "@/components/shared/genre-pill";
import { Rail } from "@/components/shared/rail";
import { RatingBadge } from "@/components/shared/rating-badge";
import { Section } from "@/components/shared/section";
import {
  getFeaturedSeries,
  getHomepageCollections,
  getPopularMovies,
  getPopularPlatforms,
  getTrendingContent,
  getNotablePeople,
  getRecentSeries,
  getUpcomingReleases,
  getAiringTonight,
  getUpcomingSeasonPremieres,
  listGenres,
} from "@/lib/data";
import { seasonLabel, yearRange } from "@/lib/format";
import { seriesUrl } from "@/lib/entity-url";

// The homepage is a live catalog view. Rendering it per request prevents a
// temporary backend failure during deployment from becoming a cached empty
// homepage for the entire revalidation window.
export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [featured, trending, popularMovies, recent, upcoming, platforms, collections, notablePeople, genres, tonight, seasonPremieres] = await Promise.all([
    getFeaturedSeries(),
    getTrendingContent(18),
    getPopularMovies(12),
    getRecentSeries(12),
    getUpcomingReleases(12),
    getPopularPlatforms(8),
    getHomepageCollections(),
    getNotablePeople(12),
    listGenres("series"),
    getAiringTonight(12),
    getUpcomingSeasonPremieres(12),
  ]);
  const hero = featured[0];

  return (
    <div className="space-y-12 pb-4">
      {/* Hero */}
      {hero ? (
        <section className="relative overflow-hidden border-b">
          {hero.backdropUrl ? (
            <>
              <Image
                src={hero.backdropUrl}
                alt=""
                aria-hidden
                fill
                priority
                sizes="100vw"
                className="object-cover object-top opacity-40"
              />
              <div
                aria-hidden
                className="absolute inset-0 bg-linear-to-t from-background via-background/70 to-background/25"
              />
            </>
          ) : null}
          <div className="container-page relative flex min-h-[420px] flex-col justify-end gap-4 py-14 lg:min-h-[520px]">
            <Badge className="w-fit">Featured series</Badge>
            <h1 className="max-w-3xl font-heading text-4xl font-bold tracking-tight sm:text-5xl lg:text-6xl">
              {hero.title}
            </h1>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
              <RatingBadge rating={hero.rating} />
              <span>{yearRange(hero)}</span>
              <span>{seasonLabel(hero.seasonCount)}</span>
              {hero.network ? <span>{hero.network}</span> : null}
            </div>
            <p className="line-clamp-3 max-w-2xl leading-relaxed text-foreground/90">
              {hero.overview}
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Button size="lg" asChild>
                <Link href={seriesUrl(hero)}>
                  Explore {hero.title}
                  <ArrowRight className="size-4" aria-hidden />
                </Link>
              </Button>
              <Button size="lg" variant="secondary" asChild>
                <Link href="/series">Browse all series</Link>
              </Button>
            </div>
          </div>
        </section>
      ) : null}

      <div className="container-page space-y-12">
        <TrendingSection items={trending} />

        <ScheduleSection
          title="Popular shows airing tonight"
          description="Today’s scheduled episodes, ordered by catalog rating and local airtime."
          items={tonight}
        />

        <ScheduleSection
          title="Upcoming season premieres"
          description="The next season openers scheduled across broadcast and streaming."
          items={seasonPremieres}
          showDate
        />

        <ContinueWatching />

        {popularMovies.length ? <Section title="Popular movies" href="/movies"><Rail label="Popular movies">{popularMovies.map((movie) => <ContentCard key={movie.id} item={movie} />)}</Rail></Section> : null}

        <CuratedCollections collections={collections} />

        <Section title="Top rated" href="/series">
          <Rail label="Top rated series">
            {featured.map((series) => (
              <SeriesCard key={series.id} series={series} />
            ))}
          </Rail>
        </Section>

        <Section title="Recently premiered" href="/series?sort=newest">
          <Rail label="Recently premiered series">
            {recent.map((series) => (
              <SeriesCard key={series.id} series={series} />
            ))}
          </Rail>
        </Section>

        <UpcomingReleases items={upcoming} />

        <PopularPlatforms groups={platforms} />

        <Section
          title="One person, many shows"
          href="/people"
          hrefLabel="All people"
        >
          <p className="-mt-2 max-w-2xl text-sm text-muted-foreground">
            tvinfo maps every credit — follow an actor or creator across every
            series they&apos;ve worked on.
          </p>
          <Rail
            label="People appearing across series"
            itemClassName="w-32 sm:w-36"
          >
            {notablePeople.map(({ person, seriesCount }) => (
              <PersonCard
                key={person.id}
                person={person}
                subtitle={seriesCount > 1 ? `${seriesCount} series` : undefined}
              />
            ))}
          </Rail>
        </Section>

        <Section title="Browse by genre" href="/genres">
          <div className="flex flex-wrap gap-2">
            {genres.map((genre) => (
              <GenrePill key={genre.slug} genre={genre} />
            ))}
          </div>
        </Section>
      </div>
    </div>
  );
}
