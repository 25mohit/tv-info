"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { countryLabel, industryLabel, languageLabel } from "@/lib/catalog-labels";
import type { CatalogClassificationOptions, Genre } from "@/lib/data/types";

const ALL = "all";

export function MovieFilterBar({ options, genres }: { options: CatalogClassificationOptions; genres: Genre[] }) {
  const router = useRouter(); const pathname = usePathname(); const searchParams = useSearchParams();
  const setParam = (key: string, value: string) => { const next = new URLSearchParams(searchParams); if (value && value !== ALL) next.set(key, value); else next.delete(key); router.push(next.size ? `${pathname}?${next}` : pathname); };
  const filters = ["genre", "status", "country", "language", "industry", "sort"];
  return <div className="flex flex-wrap items-center gap-2">
    <Select value={searchParams.get("genre") ?? ALL} onValueChange={(value) => setParam("genre", value)}><SelectTrigger className="w-36"><SelectValue placeholder="Genre" /></SelectTrigger><SelectContent><SelectItem value={ALL}>All genres</SelectItem>{genres.map((genre) => <SelectItem key={genre.slug} value={genre.slug}>{genre.name}</SelectItem>)}</SelectContent></Select>
    <Select value={searchParams.get("status") ?? ALL} onValueChange={(value) => setParam("status", value)}><SelectTrigger className="w-36"><SelectValue placeholder="Status" /></SelectTrigger><SelectContent><SelectItem value={ALL}>Any status</SelectItem><SelectItem value="released">Released</SelectItem><SelectItem value="upcoming">Upcoming</SelectItem></SelectContent></Select>
    {options.countries.length ? <Select value={searchParams.get("country") ?? ALL} onValueChange={(value) => setParam("country", value)}><SelectTrigger className="w-40"><SelectValue placeholder="Country" /></SelectTrigger><SelectContent><SelectItem value={ALL}>All countries</SelectItem>{options.countries.map((value) => <SelectItem key={value} value={value}>{countryLabel(value)}</SelectItem>)}</SelectContent></Select> : null}
    {options.languages.length ? <Select value={searchParams.get("language") ?? ALL} onValueChange={(value) => setParam("language", value)}><SelectTrigger className="w-36"><SelectValue placeholder="Language" /></SelectTrigger><SelectContent><SelectItem value={ALL}>All languages</SelectItem>{options.languages.map((value) => <SelectItem key={value} value={value}>{languageLabel(value)}</SelectItem>)}</SelectContent></Select> : null}
    {options.industries.length ? <Select value={searchParams.get("industry") ?? ALL} onValueChange={(value) => setParam("industry", value)}><SelectTrigger className="w-40"><SelectValue placeholder="Industry" /></SelectTrigger><SelectContent><SelectItem value={ALL}>All industries</SelectItem>{options.industries.map((value) => <SelectItem key={value} value={value}>{industryLabel(value)}</SelectItem>)}</SelectContent></Select> : null}
    <Select value={searchParams.get("sort") ?? "popular"} onValueChange={(value) => setParam("sort", value)}><SelectTrigger className="w-36"><SelectValue placeholder="Sort" /></SelectTrigger><SelectContent><SelectItem value="popular">Popular</SelectItem><SelectItem value="newest">Newest</SelectItem><SelectItem value="rating">Top rated</SelectItem><SelectItem value="title">Title A–Z</SelectItem></SelectContent></Select>
    {filters.some((key) => searchParams.has(key)) ? <Button variant="ghost" size="sm" onClick={() => router.push(pathname)} className="text-muted-foreground"><X className="size-4" />Clear</Button> : null}
  </div>;
}
