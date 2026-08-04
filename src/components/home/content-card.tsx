import Image from "next/image";
import Link from "next/link";
import { Film, Tv, UserRound } from "lucide-react";

import type { TrendingContentItem } from "@/lib/data/types";
import { movieUrl, personUrl, seriesUrl } from "@/lib/entity-url";

function href(item: TrendingContentItem) {
  if (item.entityType === "series") return seriesUrl(item);
  if (item.entityType === "movie") return movieUrl(item);
  return personUrl(item);
}

export function ContentCard({ item, badge }: { item: TrendingContentItem; badge?: string }) {
  const Icon = item.entityType === "series" ? Tv : item.entityType === "movie" ? Film : UserRound;
  return <Link href={href(item)} className="group block space-y-2 rounded-lg outline-none transition-transform active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-ring">
    <div className="relative aspect-2/3 overflow-hidden rounded-lg bg-muted">
      {item.imageUrl ? <Image src={item.imageUrl} alt={item.title} fill sizes="(min-width:640px) 176px, 144px" className={`object-cover transition-transform duration-300 group-hover:scale-[1.03] ${item.entityType === "person" ? "object-top" : ""}`} /> : <div className="flex h-full items-center justify-center text-muted-foreground"><Icon className="size-6" /></div>}
      {badge ? <span className="absolute left-2 top-2 rounded-md bg-background/90 px-2 py-1 text-[10px] font-semibold text-foreground shadow-sm backdrop-blur">{badge}</span> : null}
      <span className="absolute bottom-2 right-2 rounded-md bg-black/70 px-2 py-1 text-[10px] font-medium capitalize text-white backdrop-blur">{item.entityType}</span>
    </div>
    <div className="space-y-0.5 px-0.5"><h3 className="line-clamp-1 text-sm font-medium group-hover:text-primary">{item.title}</h3>{item.subtitle ? <p className="line-clamp-1 text-xs text-muted-foreground">{item.subtitle}</p> : null}</div>
  </Link>;
}
