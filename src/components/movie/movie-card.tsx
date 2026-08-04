import Link from "next/link";

import { PosterImage } from "@/components/shared/poster-image";
import { RatingBadge } from "@/components/shared/rating-badge";
import type { Movie } from "@/lib/data/types";
import { movieUrl } from "@/lib/entity-url";

export function MovieCard({ movie }: { movie: Movie }) {
  return (
    <Link href={movieUrl(movie)} className="group block space-y-2 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <PosterImage
        src={movie.posterUrl}
        alt={`${movie.title} poster`}
        sizes="(min-width: 1024px) 16vw, (min-width: 640px) 25vw, 45vw"
        className="transition-transform duration-200 group-hover:scale-[1.02]"
      />
      <div className="space-y-1 px-0.5">
        <h2 className="line-clamp-1 font-heading font-semibold group-hover:text-primary">{movie.title}</h2>
        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>{movie.releaseDate?.slice(0, 4) ?? "TBA"}</span>
          <RatingBadge rating={movie.rating} className="text-xs" />
        </div>
      </div>
    </Link>
  );
}
