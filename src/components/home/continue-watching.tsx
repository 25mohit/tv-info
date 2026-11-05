"use client";

import Image from "next/image";
import Link from "next/link";
import { Play, Tv } from "lucide-react";

import { Rail } from "@/components/shared/rail";
import { useWatchlist, WATCH_STATUS_LABELS } from "@/hooks/use-watchlist";
import { watchlistIdentity } from "@/lib/watchlist-store";

export function ContinueWatching() {
  const { entries } = useWatchlist();
  const visible = [...entries].filter((entry) => entry.status !== "completed").sort((a, b) => (a.status === "watching" ? -1 : 1) - (b.status === "watching" ? -1 : 1) || b.addedAt - a.addedAt).slice(0, 10);
  if (!visible.length) return null;
  return <section className="space-y-4" aria-labelledby="continue-heading">
    <div className="flex items-end justify-between gap-4"><div><h2 id="continue-heading" className="font-heading text-xl font-semibold sm:text-2xl">Continue watching</h2><p className="mt-1 text-sm text-muted-foreground">Pick up your series or start something from your list.</p></div><Link href="/watchlist" className="text-sm text-muted-foreground hover:text-primary">Open watchlist</Link></div>
    <Rail label="Continue watching series">
      {visible.map((entry) => { const type = entry.entityType ?? "series"; return <Link key={watchlistIdentity(entry)} href={entry.publicId ? `/${type}/${entry.slug}/${entry.publicId}` : `/${type}/${entry.slug}`} className="group block space-y-2">
        <div className="relative aspect-2/3 overflow-hidden rounded-lg bg-muted">{entry.posterUrl ? <Image src={entry.posterUrl} alt={entry.title} fill sizes="176px" className="object-cover transition-transform duration-300 group-hover:scale-[1.03]" /> : <div className="flex h-full items-center justify-center"><Tv className="size-6 text-muted-foreground" /></div>}<span className="absolute inset-0 flex items-center justify-center bg-black/0 transition-colors group-hover:bg-black/35"><span className="grid size-11 scale-90 place-items-center rounded-full bg-primary text-primary-foreground opacity-0 shadow-lg transition-all group-hover:scale-100 group-hover:opacity-100"><Play className="ml-0.5 size-5 fill-current" /></span></span></div>
        <div><h3 className="line-clamp-1 text-sm font-medium group-hover:text-primary">{entry.title}</h3><p className="text-xs text-muted-foreground">{WATCH_STATUS_LABELS[entry.status]}</p></div>
      </Link>; })}
    </Rail>
  </section>;
}
