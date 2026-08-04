import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { listGenres, listSeries } from "@/lib/data";

export const metadata: Metadata = {
  title: "Genres",
  description: "Browse TV series by genre on tvinfo.",
};

/** Stable fallback hue per genre when no series backdrop exists. */
function hueFrom(text: string): number {
  let hash = 0;
  for (let i = 0; i < text.length; i++) {
    hash = (hash * 31 + text.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) % 360;
}

export default async function GenresPage() {
  const genres = await listGenres();
  const cards = await Promise.all(
    genres.map(async (genre) => {
      const result = await listSeries({ genre: genre.slug, pageSize: 50 });
      return {
        ...genre,
        total: result.total,
        // Top-rated series in the genre provides the card artwork.
        backdrop: result.items.find((s) => s.backdropUrl)?.backdropUrl,
      };
    }),
  );

  return (
    <div className="container-page space-y-8 py-10">
      <header className="space-y-2">
        <h1 className="font-heading text-3xl font-bold tracking-tight">
          Genres
        </h1>
        <p className="max-w-2xl text-muted-foreground">
          Every series, organized by what it is.
        </p>
      </header>

      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((genre) => (
          <li key={genre.slug}>
            <Link
              href={`/genre/${genre.slug}`}
              className="group relative flex h-32 items-end overflow-hidden rounded-xl border outline-none transition-transform duration-150 focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.98]"
            >
              {genre.backdrop ? (
                <Image
                  src={genre.backdrop}
                  alt=""
                  aria-hidden
                  fill
                  sizes="(min-width: 1024px) 400px, (min-width: 640px) 50vw, 100vw"
                  className="object-cover transition-transform duration-300 group-hover:scale-105"
                />
              ) : (
                <div
                  aria-hidden
                  className="absolute inset-0"
                  style={{
                    background: `linear-gradient(135deg, oklch(0.4 0.09 ${hueFrom(genre.name)}), oklch(0.22 0.06 ${(hueFrom(genre.name) + 70) % 360}))`,
                  }}
                />
              )}
              {/* Linear gradient overlay keeps text readable over any artwork */}
              <div
                aria-hidden
                className="absolute inset-0 bg-linear-to-r from-black/80 via-black/50 to-black/15"
              />
              <div className="relative flex w-full items-end justify-between gap-4 p-5">
                <div>
                  <h2 className="font-heading text-xl font-semibold text-white">
                    {genre.name}
                  </h2>
                  <p className="text-sm text-white/70">
                    {genre.total} series
                  </p>
                </div>
                <ArrowRight
                  className="size-5 text-white/70 transition-transform group-hover:translate-x-1 group-hover:text-white"
                  aria-hidden
                />
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
