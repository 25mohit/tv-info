import type { Metadata } from "next";
import Image from "next/image";
import { notFound, redirect } from "next/navigation";

import { EntityEngagement } from "@/components/shared/entity-engagement";
import { PersonCard } from "@/components/person/person-card";
import { CrewList } from "@/components/series/crew-list";
import { WatchlistButton } from "@/components/series/watchlist-button";
import { Section } from "@/components/shared/section";
import { GenrePill } from "@/components/shared/genre-pill";
import { PosterImage } from "@/components/shared/poster-image";
import { RatingBadge } from "@/components/shared/rating-badge";
import { Badge } from "@/components/ui/badge";
import { getAllMovieParams, getMovieByPublicId, getMovieCredits, listGenres } from "@/lib/data";
import { movieUrl } from "@/lib/entity-url";
import { formatDate, formatRuntime } from "@/lib/format";
import { countryLabel, industryLabel, languageLabel } from "@/lib/catalog-labels";

type Params = { slug: string; publicId: string };

export const revalidate = 3600;

export async function generateStaticParams(): Promise<Params[]> {
  return getAllMovieParams();
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const movie = await getMovieByPublicId((await params).publicId);
  if (!movie) return {};
  return { title: movie.title, description: movie.overview.slice(0, 160), openGraph: { images: movie.posterUrl ? [movie.posterUrl] : undefined } };
}

export default async function MoviePage({ params }: { params: Promise<Params> }) {
  const route = await params;
  const movie = await getMovieByPublicId(route.publicId);
  if (!movie) notFound();
  if (route.slug !== movie.slug) redirect(movieUrl(movie));
  const [allGenres, credits] = await Promise.all([listGenres("movie"), getMovieCredits(movie.id)]);
  const genres = allGenres.filter((genre) => movie.genres.includes(genre.slug));
  return (
    <article>
      <section className="relative overflow-hidden border-b">
        {movie.backdropUrl ? <><Image src={movie.backdropUrl} alt="" aria-hidden fill priority sizes="100vw" className="object-cover opacity-25" /><div className="absolute inset-0 bg-linear-to-t from-background via-background/70 to-background/30" /></> : null}
        <div className="container-page relative flex flex-col gap-8 py-12 sm:flex-row lg:py-16">
          <PosterImage src={movie.posterUrl} alt={`${movie.title} poster`} priority sizes="240px" className="w-44 shrink-0 shadow-xl sm:w-60" />
          <div className="max-w-3xl space-y-4">
            <Badge variant={movie.status === "upcoming" ? "default" : "secondary"} className="capitalize">{movie.status}</Badge>
            <h1 className="font-heading text-3xl font-bold tracking-tight sm:text-5xl">{movie.title}</h1>
            <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
              <RatingBadge rating={movie.rating} />
              <span>{formatDate(movie.releaseDate)}</span><span>{formatRuntime(movie.runtimeMinutes)}</span><span>{movie.studio}</span>
            </div>
            <div className="flex flex-wrap gap-2">{genres.map((genre) => <GenrePill key={genre.slug} genre={genre} />)}</div>
            {movie.industryTags?.length ? <div className="flex flex-wrap gap-2">{movie.industryTags.map((tag) => <Badge key={tag} variant="outline">{industryLabel(tag)}</Badge>)}</div> : null}
            <p className="leading-relaxed text-foreground/90">{movie.overview}</p>
            <div className="flex flex-wrap gap-3">
              <WatchlistButton movie={movie} />
              <EntityEngagement entityType="movie" entityId={movie.id} publicId={movie.publicId} />
            </div>
          </div>
        </div>
      </section>
      <div className="container-page py-10">
        <dl className="grid max-w-2xl gap-4 rounded-xl border bg-card p-5 text-sm sm:grid-cols-2">
          {[['Public ID',movie.publicId],['Release date',formatDate(movie.releaseDate)],['Studio',movie.studio],['Language',movie.language ? languageLabel(movie.language) : undefined],['Origin',movie.originCountries?.map(countryLabel).join(', ')],['Production countries',movie.productionCountries?.map(countryLabel).join(', ')],['Spoken languages',movie.spokenLanguages?.map(languageLabel).join(', ')],['Production companies',movie.productionCompanies?.join(', ')]].filter(([,value]) => value).map(([label,value]) => <div key={label}><dt className="text-muted-foreground">{label}</dt><dd className="mt-1 font-medium">{value}</dd></div>)}
        </dl>
        {credits.cast.length ? (
          <Section title="Cast" className="mt-12">
            <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {credits.cast.slice(0, 36).map((member) => (
                <PersonCard key={member.id} person={member.person} subtitle={member.characterName} />
              ))}
            </div>
          </Section>
        ) : null}
        {credits.crew.length ? (
          <Section title="Crew" className="mt-12">
            <CrewList crew={credits.crew} />
          </Section>
        ) : null}
      </div>
    </article>
  );
}
