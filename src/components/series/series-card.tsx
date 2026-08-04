import Link from "next/link";

import { PosterImage } from "@/components/shared/poster-image";
import { RatingBadge } from "@/components/shared/rating-badge";
import type { Series } from "@/lib/data/types";
import { seriesUrl } from "@/lib/entity-url";
import { yearRange } from "@/lib/format";
import { cn } from "@/lib/utils";

interface SeriesCardProps {
  series: Series;
  sizes?: string;
  priority?: boolean;
  className?: string;
}

export function SeriesCard({
  series,
  sizes = "(min-width: 1024px) 200px, (min-width: 640px) 25vw, 40vw",
  priority,
  className,
}: SeriesCardProps) {
  return (
    <Link
      href={seriesUrl(series)}
      className={cn(
        "group block space-y-2 rounded-lg outline-none transition-transform duration-150 focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.97]",
        className,
      )}
    >
      <PosterImage
        src={series.posterUrl}
        alt={`${series.title} poster`}
        sizes={sizes}
        priority={priority}
        className="transition-transform duration-200 group-hover:scale-[1.02]"
      />
      <div className="space-y-0.5 px-0.5">
        <h3 className="line-clamp-1 text-sm font-medium leading-snug group-hover:text-primary">
          {series.title}
        </h3>
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>{yearRange(series)}</span>
          <RatingBadge rating={series.rating} className="text-xs" />
        </div>
      </div>
    </Link>
  );
}
