"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Tv2 } from "lucide-react";

import { ContentCard } from "@/components/home/content-card";
import { Rail } from "@/components/shared/rail";
import type { PlatformContentGroup } from "@/lib/data/types";

export function PopularPlatforms({ groups }: { groups: PlatformContentGroup[] }) {
  const [selected, setSelected] = useState(groups[0]?.slug ?? "");
  if (!groups.length) return null;
  const group = groups.find((item) => item.slug === selected) ?? groups[0];
  return <section className="space-y-4" aria-labelledby="platform-heading">
    <div><div className="flex items-center gap-2"><Tv2 className="size-5 text-primary" /><h2 id="platform-heading" className="font-heading text-xl font-semibold sm:text-2xl">Popular by streaming platform</h2></div><p className="mt-1 text-sm text-muted-foreground">Explore web channels separately from broadcast networks and movie studios.</p></div>
    <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none" role="tablist">{groups.map((item) => <button key={item.slug} role="tab" aria-selected={item.slug === group.slug} onClick={() => setSelected(item.slug)} className={`shrink-0 rounded-full border px-4 py-2 text-sm font-medium transition-all active:scale-95 ${item.slug === group.slug ? "border-primary/40 bg-primary text-primary-foreground shadow-sm" : "border-border text-muted-foreground hover:text-foreground"}`}>{item.name}</button>)}</div>
    <div key={group.slug} className="space-y-4 rounded-2xl border bg-card/40 p-4 animate-in fade-in slide-in-from-bottom-1 duration-300 sm:p-6"><div className="flex items-start justify-between gap-4"><div><h3 className="font-heading text-lg font-semibold">{group.name}</h3><p className="text-sm text-muted-foreground">{group.catalogCount} {group.catalogCount === 1 ? "title" : "titles"} in tvinfo</p></div><Link href={`/platform/${group.slug}`} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary">View platform <ArrowRight className="size-3.5" /></Link></div><Rail label={`Popular on ${group.name}`}>{group.items.map((item) => <ContentCard key={`${item.entityType}:${item.id}`} item={item} />)}</Rail></div>
  </section>;
}
