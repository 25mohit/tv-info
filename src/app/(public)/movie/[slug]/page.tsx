import { notFound, redirect } from "next/navigation";

import { getAllMovieParams, getMovieBySlug } from "@/lib/data";
import { movieUrl } from "@/lib/entity-url";

export const revalidate = 3600;

export async function generateStaticParams() {
  return (await getAllMovieParams()).map(({ slug }) => ({ slug }));
}

export default async function LegacyMoviePage({ params }: { params: Promise<{ slug: string }> }) {
  const movie = await getMovieBySlug((await params).slug);
  if (!movie) notFound();
  redirect(movieUrl(movie));
}
