import Link from "next/link";

import { PosterImage } from "@/components/shared/poster-image";
import type { Season } from "@/lib/data/types";
import type { Series } from "@/lib/data/types";
import { seasonUrl } from "@/lib/entity-url";
import { episodeLabel, yearOf } from "@/lib/format";

export function SeasonCard({
  season,
  series,
}: {
  season: Season;
  series: Pick<Series, "slug" | "publicId">;
}) {
  const title = season.title ?? `Season ${season.number}`;
  return (
    <Link
      href={seasonUrl(series, season.number)}
      className="group block space-y-2 rounded-lg outline-none transition-transform duration-150 focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.97]"
    >
      <PosterImage
        src={season.posterUrl}
        alt={`${title} poster`}
        sizes="(min-width: 1024px) 200px, (min-width: 640px) 25vw, 40vw"
        className="transition-transform duration-200 group-hover:scale-[1.02]"
      />
      <div className="space-y-0.5 px-0.5">
        <h3 className="line-clamp-1 text-sm font-medium group-hover:text-primary">
          Season {season.number}
        </h3>
        <p className="text-xs text-muted-foreground">
          {[yearOf(season.airDate), episodeLabel(season.episodeCount)]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>
    </Link>
  );
}
