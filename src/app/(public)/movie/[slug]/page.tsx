import { notFound, redirect } from "next/navigation";

import { getAllMovieParams, getMovieBySlug } from "@/lib/data";
import { movieUrl } from "@/lib/entity-url";

export async function generateStaticParams() {
  const movies = await getAllMovieParams();
  return movies.length
    ? movies.map(({ slug }) => ({ slug }))
    : [{ slug: "catalog-sample" }];
}

export default async function LegacyMoviePage({ params }: { params: Promise<{ slug: string }> }) {
  const movie = await getMovieBySlug((await params).slug);
  if (!movie) notFound();
  redirect(movieUrl(movie));
}
