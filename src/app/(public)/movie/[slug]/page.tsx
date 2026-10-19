import { notFound, redirect } from "next/navigation";

import { getMovieBySlug } from "@/lib/data";
import { movieUrl } from "@/lib/entity-url";

export default async function LegacyMoviePage({ params }: { params: Promise<{ slug: string }> }) {
  const movie = await getMovieBySlug((await params).slug);
  if (!movie) notFound();
  redirect(movieUrl(movie));
}
