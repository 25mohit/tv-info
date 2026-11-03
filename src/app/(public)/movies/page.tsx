import type { Metadata } from "next";
import { Suspense } from "react";
import { Film } from "lucide-react";

import { ProgressiveCatalogGrid } from "@/components/catalog/progressive-catalog-grid";
import { MovieFilterBar } from "@/components/movie/movie-filter-bar";
import { EmptyState } from "@/components/shared/empty-state";
import { CardGridSkeleton } from "@/components/shared/skeletons";
import { getCatalogClassificationOptions, listMovies } from "@/lib/data";

export const metadata: Metadata = {
  title: "Movies",
  description: "Browse movies, their creators, ratings, and release details.",
};

type MovieSearchParams = Promise<Record<string, string | string[] | undefined>>;

async function MovieResults({ searchParams }: { searchParams: MovieSearchParams }) {
  const params = await searchParams;
  const first = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] : value;
  const options = await getCatalogClassificationOptions("movie");
  const requestedCountry = first(params.country);
  const requestedLanguage = first(params.language);
  const requestedIndustry = first(params.industry);
  const filters = {
    country: options.countries.includes(requestedCountry ?? "")
      ? requestedCountry
      : undefined,
    language: options.languages.includes(requestedLanguage ?? "")
      ? requestedLanguage
      : undefined,
    industry: options.industries.includes(requestedIndustry ?? "")
      ? requestedIndustry
      : undefined,
  };
  const result = await listMovies({
    originCountry: filters.country,
    language: filters.language,
    industry: filters.industry,
    page: 1,
    pageSize: 36,
  });
  return (
    <div className="space-y-6">
      <MovieFilterBar options={options} />
      {result.items.length ? (
        <ProgressiveCatalogGrid
          key={JSON.stringify(filters)}
          kind="movie"
          initialItems={result.items}
          initialHasMore={result.page < result.totalPages}
          params={filters}
        />
      ) : (
        <EmptyState icon={Film} title="No movies match those filters" description="Try removing a filter, or add movies from the admin catalog." />
      )}
    </div>
  );
}

export default function MoviesPage({ searchParams }: { searchParams: MovieSearchParams }) {
  return (
    <div className="container-page space-y-8 py-10">
      <header className="space-y-2">
        <h1 className="font-heading text-3xl font-bold tracking-tight">Movies</h1>
        <p className="text-muted-foreground">Feature films managed in the tvinfo catalog.</p>
      </header>
      <Suspense fallback={<CardGridSkeleton count={36} />}><MovieResults searchParams={searchParams} /></Suspense>
    </div>
  );
}
