import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";

import {
  SeriesBrowse,
  type BrowseSearchParams,
} from "@/components/series/series-browse";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { CardGridSkeleton } from "@/components/shared/skeletons";
import {
  getAllGenreSlugs,
  getCatalogClassificationOptions,
  getGenre,
} from "@/lib/data";

interface GenreRouteParams {
  slug: string;
}

export const revalidate = 3600;

export async function generateStaticParams(): Promise<GenreRouteParams[]> {
  return (await getAllGenreSlugs()).map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<GenreRouteParams>;
}): Promise<Metadata> {
  const { slug } = await params;
  const genre = await getGenre(slug, "series");
  if (!genre) return {};
  return {
    title: `${genre.name} Series`,
    description: `Every ${genre.name.toLowerCase()} TV series on tvinfo, with seasons, episodes, cast, and crew.`,
  };
}

export default async function GenrePage({
  params,
  searchParams,
}: {
  params: Promise<GenreRouteParams>;
  searchParams: BrowseSearchParams;
}) {
  const { slug } = await params;
  const [genre, classification] = await Promise.all([getGenre(slug, "series"), getCatalogClassificationOptions("series")]);
  if (!genre) notFound();

  return (
    <div className="container-page space-y-8 py-10">
      <Breadcrumbs
        items={[{ label: "Genres", href: "/genres" }, { label: genre.name }]}
      />
      <header className="space-y-2">
        <h1 className="font-heading text-3xl font-bold tracking-tight">
          {genre.name} Series
        </h1>
      </header>

      <Suspense fallback={<CardGridSkeleton count={12} />}>
        <SeriesBrowse
          searchParams={searchParams}
          fixedGenre={genre.slug}
          classification={classification}
        />
      </Suspense>
    </div>
  );
}
