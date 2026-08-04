import { Sparkles } from "lucide-react";

import { ContentCard } from "@/components/home/content-card";
import { Rail } from "@/components/shared/rail";
import type { ResolvedCuratedCollection } from "@/lib/data/types";

export function CuratedCollections({ collections }: { collections: ResolvedCuratedCollection[] }) {
  if (!collections.length) return null;
  return <div className="space-y-12">{collections.map((collection) => <section key={collection.id} className="space-y-4" aria-labelledby={`collection-${collection.id}`}><div><div className="flex items-center gap-2"><Sparkles className="size-5 text-primary" /><h2 id={`collection-${collection.id}`} className="font-heading text-xl font-semibold sm:text-2xl">{collection.title}</h2></div>{collection.description ? <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{collection.description}</p> : null}</div><Rail label={collection.title}>{collection.items.map((item) => <ContentCard key={`${item.entityType}:${item.id}`} item={item} />)}</Rail></section>)}</div>;
}
