"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { countryLabel, industryLabel, languageLabel } from "@/lib/catalog-labels";
import type { CatalogClassificationOptions, Genre } from "@/lib/data/types";

const ALL = "all";

export function MovieFilterBar({ options, genres }: { options: CatalogClassificationOptions; genres: Genre[] }) {
  const router = useRouter(); const pathname = usePathname(); const searchParams = useSearchParams();
  const setParam = (key: string, value: string) => { const next = new URLSearchParams(searchParams); if (value && value !== ALL) next.set(key, value); else next.delete(key); router.push(next.size ? `${pathname}?${next}` : pathname); };
  const filters = ["genre", "status", "country", "language", "industry", "sort"];
  return <div className="flex flex-wrap items-center gap-2">
    <SearchableSelect value={searchParams.get("genre") ?? ALL} onValueChange={(value) => setParam("genre", value)} options={[{ value: ALL, label: "All genres" }, ...genres.map((genre) => ({ value: genre.slug, label: genre.name }))]} ariaLabel="Filter movies by genre" placeholder="All genres" searchPlaceholder="Search genres…" className="w-36" />
    <Select value={searchParams.get("status") ?? ALL} onValueChange={(value) => setParam("status", value)}><SelectTrigger className="w-36"><SelectValue placeholder="Status" /></SelectTrigger><SelectContent><SelectItem value={ALL}>Any status</SelectItem><SelectItem value="released">Released</SelectItem><SelectItem value="upcoming">Upcoming</SelectItem></SelectContent></Select>
    {options.countries.length ? <SearchableSelect value={searchParams.get("country") ?? ALL} onValueChange={(value) => setParam("country", value)} options={[{ value: ALL, label: "All countries" }, ...options.countries.map((value) => ({ value, label: countryLabel(value), keywords: value }))]} ariaLabel="Filter movies by country" placeholder="All countries" searchPlaceholder="Search countries…" className="w-40" /> : null}
    {options.languages.length ? <SearchableSelect value={searchParams.get("language") ?? ALL} onValueChange={(value) => setParam("language", value)} options={[{ value: ALL, label: "All languages" }, ...options.languages.map((value) => ({ value, label: languageLabel(value), keywords: value }))]} ariaLabel="Filter movies by language" placeholder="All languages" searchPlaceholder="Search languages…" className="w-36" /> : null}
    {options.industries.length ? <SearchableSelect value={searchParams.get("industry") ?? ALL} onValueChange={(value) => setParam("industry", value)} options={[{ value: ALL, label: "All industries" }, ...options.industries.map((value) => ({ value, label: industryLabel(value), keywords: value }))]} ariaLabel="Filter movies by industry" placeholder="All industries" searchPlaceholder="Search industries…" className="w-40" /> : null}
    <Select value={searchParams.get("sort") ?? "popular"} onValueChange={(value) => setParam("sort", value)}><SelectTrigger className="w-36"><SelectValue placeholder="Sort" /></SelectTrigger><SelectContent><SelectItem value="popular">Popular</SelectItem><SelectItem value="newest">Newest</SelectItem><SelectItem value="rating">Top rated</SelectItem><SelectItem value="title">Title A–Z</SelectItem></SelectContent></Select>
    {filters.some((key) => searchParams.has(key)) ? <Button variant="ghost" size="sm" onClick={() => router.push(pathname)} className="text-muted-foreground"><X className="size-4" />Clear</Button> : null}
  </div>;
}
