import type { Metadata } from "next";
import { Suspense } from "react";
import { SearchX, Tv } from "lucide-react";

import { PersonCard } from "@/components/person/person-card";
import { MovieCard } from "@/components/movie/movie-card";
import { SearchForm } from "@/components/search/search-form";
import { SeriesGrid } from "@/components/series/series-grid";
import { EmptyState } from "@/components/shared/empty-state";
import { Section } from "@/components/shared/section";
import { CardGridSkeleton } from "@/components/shared/skeletons";
import { searchAll } from "@/lib/data";
import { importTmdbSearch } from "@/lib/search/tmdb-fallback";

export const metadata: Metadata = {
  title: "Search",
  description: "Search every series, movie, and person on tvinfo.",
};

async function SearchResults({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const sp = await searchParams;
  const q = (Array.isArray(sp.q) ? sp.q[0] : sp.q)?.trim() ?? "";

  if (q.length < 2) {
    return (
      <EmptyState
        icon={Tv}
        title="Search the encyclopedia"
        description="Find any series or person — try “Breaking Bad” or “Pedro Pascal”."
      />
    );
  }

  let results = await searchAll(q, 24);
  const hasMissingCategory =
    results.series.length === 0 || results.people.length === 0 || results.movies.length === 0;
  if (hasMissingCategory && q.length >= 3) {
    try {
      const external = await importTmdbSearch(q);
      const merge = <T extends { id: string }>(local: T[], imported: T[]) =>
        [...new Map([...local, ...imported].map((item) => [item.id, item])).values()];
      results = {
        series: merge(results.series, external.series),
        people: merge(results.people, external.people),
        movies: merge(results.movies, external.movies),
      };
    } catch (error) {
      console.error("TMDB search fallback failed", error instanceof Error ? error.message : error);
    }
  }
  const hasResults = results.series.length > 0 || results.people.length > 0 || results.movies.length > 0;

  if (!hasResults) {
    return (
      <EmptyState
        icon={SearchX}
        title={`No results for “${q}”`}
        description="Check the spelling or try a shorter query."
      />
    );
  }

  return (
    <div className="space-y-10">
      {results.series.length > 0 ? (
        <Section title="Series">
          <SeriesGrid series={results.series} />
        </Section>
      ) : null}
      {results.people.length > 0 ? (
        <Section title="People">
          <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {results.people.map((person) => (
              <PersonCard key={person.id} person={person} />
            ))}
          </div>
        </Section>
      ) : null}
      {results.movies.length > 0 ? (
        <Section title="Movies">
          <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {results.movies.map((movie) => <MovieCard key={movie.id} movie={movie} />)}
          </div>
        </Section>
      ) : null}
    </div>
  );
}

export default function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  return (
    <div className="container-page space-y-8 py-10">
      <header className="space-y-4">
        <h1 className="font-heading text-3xl font-bold tracking-tight">
          Search
        </h1>
        <Suspense>
          <SearchForm />
        </Suspense>
      </header>

      <Suspense fallback={<CardGridSkeleton count={12} />}>
        <SearchResults searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
