import type { Metadata } from "next";
import { Suspense } from "react";

import {
  SeriesBrowse,
  type BrowseSearchParams,
} from "@/components/series/series-browse";
import { CardGridSkeleton } from "@/components/shared/skeletons";
import { getCatalogClassificationOptions, listGenres } from "@/lib/data";

export const metadata: Metadata = {
  title: "TV Series",
  description:
    "Browse every TV series on tvinfo — filter by genre and status, sorted by rating, title, or premiere date.",
};

export default async function SeriesPage({
  searchParams,
}: {
  searchParams: BrowseSearchParams;
}) {
  const [genres, classification] = await Promise.all([listGenres("series"), getCatalogClassificationOptions("series")]);

  return (
    <div className="container-page space-y-8 py-10">
      <header className="space-y-2">
        <h1 className="font-heading text-3xl font-bold tracking-tight">
          TV Series
        </h1>
        <p className="max-w-2xl text-muted-foreground">
          The full catalog — every show with seasons, episodes, cast, and crew.
        </p>
      </header>

      <Suspense fallback={<CardGridSkeleton count={36} />}>
        <SeriesBrowse
          searchParams={searchParams}
          genres={genres}
          classification={classification}
        />
      </Suspense>
    </div>
  );
}
