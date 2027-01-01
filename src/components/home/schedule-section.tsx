import Link from "next/link";
import { CalendarDays, Clock3 } from "lucide-react";

import { PosterImage } from "@/components/shared/poster-image";
import { Rail } from "@/components/shared/rail";
import { Section } from "@/components/shared/section";
import type { ScheduleEntry } from "@/lib/data/types";
import { seriesUrl } from "@/lib/entity-url";

export function formatScheduleTime(airstamp: string, showDate?: boolean): string | null {
  const date = new Date(airstamp);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("en-IN", showDate
    ? { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }
    : { hour: "numeric", minute: "2-digit" }).format(date);
}

function ScheduleCard({ entry, showDate }: { entry: ScheduleEntry; showDate?: boolean }) {
  const when = formatScheduleTime(entry.airstamp, showDate);
  return (
    <Link
      href={seriesUrl({ slug: entry.seriesSlug, publicId: entry.seriesPublicId })}
      className="group block space-y-2 rounded-lg outline-none transition-transform active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-ring"
    >
      <PosterImage
        src={entry.posterUrl}
        alt={`${entry.seriesTitle} poster`}
        sizes="(min-width: 1024px) 180px, 40vw"
        className="transition-transform group-hover:scale-[1.02]"
      />
      <div className="space-y-1 px-0.5">
        <h3 className="line-clamp-1 text-sm font-medium group-hover:text-primary">{entry.seriesTitle}</h3>
        <p className="line-clamp-1 text-xs text-muted-foreground">
          {entry.seasonNumber ? `S${entry.seasonNumber}` : ""}
          {entry.episodeNumber ? ` E${entry.episodeNumber}` : ""}
          {(entry.seasonNumber || entry.episodeNumber) && entry.episodeTitle ? " · " : ""}
          {entry.episodeTitle}
        </p>
        {when ? (
          <p className="flex items-center gap-1 text-xs font-medium text-primary">
            <Clock3 className="size-3" aria-hidden /> {when}
          </p>
        ) : null}
      </div>
    </Link>
  );
}

export function ScheduleSection({
  title, description, items, showDate, href = "/platforms",
}: {
  title: string;
  description: string;
  items: ScheduleEntry[];
  showDate?: boolean;
  href?: string;
}) {
  if (!items.length) return null;
  return (
    <Section title={title} href={href} hrefLabel="Explore platforms">
      <p className="-mt-2 flex items-center gap-2 text-sm text-muted-foreground">
        <CalendarDays className="size-4 text-primary" aria-hidden /> {description}
      </p>
      <Rail label={title}>
        {items.map((entry) => <ScheduleCard key={entry.id} entry={entry} showDate={showDate} />)}
      </Rail>
    </Section>
  );
}
