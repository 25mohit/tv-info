"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Film, Flame, Tv, UserRound } from "lucide-react";

import { Rail } from "@/components/shared/rail";
import { Badge } from "@/components/ui/badge";
import type { TrendingContentItem } from "@/lib/data/types";
import { movieUrl, personUrl, seriesUrl } from "@/lib/entity-url";

type Filter = "all" | TrendingContentItem["entityType"];

const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "series", label: "Series" },
  { value: "movie", label: "Movies" },
  { value: "person", label: "People" },
];

function itemUrl(item: TrendingContentItem) {
  if (item.entityType === "series") return seriesUrl(item);
  if (item.entityType === "movie") return movieUrl(item);
  return personUrl(item);
}

function TypeIcon({ type }: { type: TrendingContentItem["entityType"] }) {
  if (type === "series") return <Tv className="size-5" aria-hidden />;
  if (type === "movie") return <Film className="size-5" aria-hidden />;
  return <UserRound className="size-5" aria-hidden />;
}

export function TrendingSection({ items }: { items: TrendingContentItem[] }) {
  const [filter, setFilter] = useState<Filter>("all");
  const ranked = items.map((item, index) => ({ ...item, rank: index + 1 }));
  const filtered = filter === "all"
    ? ranked
    : ranked.filter((item) => item.entityType === filter);
  const visible = filtered.map((item, index) => ({
    ...item,
    displayRank: filter === "all" ? item.rank : index + 1,
  }));

  return (
    <section aria-labelledby="trending-heading" className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Flame className="size-5 text-primary" aria-hidden />
            <h2 id="trending-heading" className="font-heading text-xl font-semibold tracking-tight">
              Trending this week
            </h2>
          </div>
          <p className="text-sm text-muted-foreground">
            What viewers are opening and liking right now.
          </p>
        </div>
        <div role="group" aria-label="Filter trending content" className="flex w-fit items-center gap-1 rounded-lg bg-muted p-1">
          {FILTERS.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setFilter(option.value)}
              aria-pressed={filter === option.value}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-[color,background-color,transform,box-shadow] duration-200 active:scale-95 ${filter === option.value ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {visible.length ? (
        <Rail key={filter} label={`${filter === "all" ? "All" : filter} trending content`} className="animate-in fade-in slide-in-from-bottom-1 duration-300 motion-reduce:animate-none">
          {visible.map((item) => (
            <Link
              key={`${item.entityType}:${item.id}`}
              href={itemUrl(item)}
              className="group block space-y-2 rounded-lg outline-none transition-transform duration-150 active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-ring"
            >
              <div className="relative aspect-2/3 overflow-hidden rounded-lg bg-muted">
                {item.imageUrl ? (
                  <Image src={item.imageUrl} alt={item.title} fill sizes="(min-width: 640px) 176px, 144px" className={`object-cover transition-transform duration-300 group-hover:scale-[1.03] ${item.entityType === "person" ? "object-top" : ""}`} />
                ) : (
                  <div className="flex h-full items-center justify-center text-muted-foreground"><TypeIcon type={item.entityType} /></div>
                )}
                <Badge className="absolute left-2 top-2 min-w-8 justify-center bg-background/90 text-foreground shadow-sm backdrop-blur-sm">
                  #{item.displayRank}
                </Badge>
                <span className="absolute bottom-2 right-2 rounded-md bg-black/70 px-2 py-1 text-[10px] font-medium capitalize text-white backdrop-blur-sm">
                  {item.entityType}
                </span>
              </div>
              <div className="space-y-1 px-0.5">
                <h3 className="line-clamp-1 text-sm font-medium group-hover:text-primary">{item.title}</h3>
                <p className="line-clamp-1 text-xs text-muted-foreground">{item.subtitle || "Popular on tvinfo"}</p>
              </div>
            </Link>
          ))}
        </Rail>
      ) : (
        <div className="rounded-xl border border-dashed px-5 py-10 text-center text-sm text-muted-foreground">
          No {FILTERS.find((option) => option.value === filter)?.label.toLowerCase()} are trending yet.
        </div>
      )}
    </section>
  );
}
