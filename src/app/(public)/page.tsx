import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { PersonCard } from "@/components/person/person-card";
import { SeriesCard } from "@/components/series/series-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { GenrePill } from "@/components/shared/genre-pill";
import { Rail } from "@/components/shared/rail";
import { RatingBadge } from "@/components/shared/rating-badge";
import { Section } from "@/components/shared/section";
import {
  getFeaturedSeries,
  getNotablePeople,
  getRecentSeries,
  listGenres,
} from "@/lib/data";
import { seasonLabel, yearRange } from "@/lib/format";

export default async function HomePage() {
  const [featured, recent, notablePeople, genres] = await Promise.all([
    getFeaturedSeries(),
    getRecentSeries(12),
    getNotablePeople(12),
    listGenres(),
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
                <Link href={`/series/${hero.slug}`}>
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
