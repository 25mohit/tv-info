"use client";

import { useState } from "react";
import { CalendarDays } from "lucide-react";

import { ContentCard } from "@/components/home/content-card";
import { Rail } from "@/components/shared/rail";
import type { UpcomingReleaseItem } from "@/lib/data/types";

const releaseFormat = new Intl.DateTimeFormat("en", { day: "numeric", month: "short", timeZone: "UTC" });

function releaseBadge(value?: string) {
  if (!value) return "Coming soon";
  const date = new Date(`${value}T00:00:00Z`);
  // Date can silently roll an impossible day into the next month.
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return "Coming soon";
  return releaseFormat.format(date);
}

export function UpcomingReleases({ items }: { items: UpcomingReleaseItem[] }) {
  const [filter, setFilter] = useState<"all" | "series" | "movie">("all");
  if (!items.length) return null;
  const visible = filter === "all" ? items : items.filter((item) => item.entityType === filter);
  return <section className="space-y-4" aria-labelledby="upcoming-heading">
    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end"><div><div className="flex items-center gap-2"><CalendarDays className="size-5 text-primary" /><h2 id="upcoming-heading" className="font-heading text-xl font-semibold sm:text-2xl">Upcoming releases</h2></div><p className="mt-1 text-sm text-muted-foreground">Series premieres and movies arriving next.</p></div><div role="group" aria-label="Filter upcoming releases" className="flex w-fit gap-1 rounded-lg bg-muted p-1">{(["all","series","movie"] as const).map((value) => <button key={value} type="button" onClick={() => setFilter(value)} aria-pressed={filter === value} className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-all active:scale-95 ${filter === value ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>{value === "movie" ? "Movies" : value}</button>)}</div></div>
    {visible.length ? <Rail key={filter} label="Upcoming releases" className="animate-in fade-in duration-300">{visible.map((item) => <ContentCard key={`${item.entityType}:${item.id}`} item={item} badge={releaseBadge(item.releaseDate)} />)}</Rail> : <div className="rounded-xl border border-dashed py-10 text-center text-sm text-muted-foreground">No upcoming {filter} releases listed yet.</div>}
  </section>;
}
