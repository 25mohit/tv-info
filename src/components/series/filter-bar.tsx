"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { SearchableSelect } from "@/components/ui/searchable-select";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { CatalogClassificationOptions, Genre } from "@/lib/data/types";
import { countryLabel, industryLabel, languageLabel } from "@/lib/catalog-labels";

const ALL = "all";

const STATUS_OPTIONS = [
  { value: "airing", label: "Airing" },
  { value: "ended", label: "Ended" },
  { value: "upcoming", label: "Upcoming" },
];

const SORT_OPTIONS = [
  { value: "popular", label: "Most popular" },
  { value: "title", label: "Title A–Z" },
  { value: "newest", label: "Newest" },
];

interface FilterBarProps {
  genres?: Genre[];
  classification: CatalogClassificationOptions;
}

export function FilterBar({ genres, classification }: FilterBarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value && value !== ALL) next.set(key, value);
    else next.delete(key);
    next.delete("page");
    const qs = next.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname);
  };

  const hasFilters = ["genre", "status", "sort", "country", "language", "industry"].some((k) =>
    searchParams.has(k),
  );

  return (
    <div className="flex flex-wrap items-center gap-2">
      {genres ? (
        <SearchableSelect
          value={searchParams.get("genre") ?? ALL}
          onValueChange={(v) => setParam("genre", v)}
          options={[{ value: ALL, label: "All genres" }, ...genres.map((genre) => ({ value: genre.slug, label: genre.name }))]}
          ariaLabel="Filter by genre"
          placeholder="All genres"
          searchPlaceholder="Search genres…"
          className="w-36"
        />
      ) : null}

      <Select
        value={searchParams.get("status") ?? ALL}
        onValueChange={(v) => setParam("status", v)}
      >
        <SelectTrigger className="w-32" aria-label="Filter by status">
          <SelectValue placeholder="Status" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>Any status</SelectItem>
          {STATUS_OPTIONS.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {classification.countries.length ? <SearchableSelect value={searchParams.get("country") ?? ALL} onValueChange={(v) => setParam("country", v)} options={[{ value: ALL, label: "All countries" }, ...classification.countries.map((value) => ({ value, label: countryLabel(value), keywords: value }))]} ariaLabel="Filter by origin country" placeholder="All countries" searchPlaceholder="Search countries…" className="w-40" /> : null}

      {classification.languages.length ? <SearchableSelect value={searchParams.get("language") ?? ALL} onValueChange={(v) => setParam("language", v)} options={[{ value: ALL, label: "All languages" }, ...classification.languages.map((value) => ({ value, label: languageLabel(value), keywords: value }))]} ariaLabel="Filter by language" placeholder="All languages" searchPlaceholder="Search languages…" className="w-36" /> : null}

      {classification.industries.length ? <SearchableSelect value={searchParams.get("industry") ?? ALL} onValueChange={(v) => setParam("industry", v)} options={[{ value: ALL, label: "All industries" }, ...classification.industries.map((value) => ({ value, label: industryLabel(value), keywords: value }))]} ariaLabel="Filter by industry" placeholder="All industries" searchPlaceholder="Search industries…" className="w-40" /> : null}

      <Select
        value={searchParams.get("sort") ?? "popular"}
        onValueChange={(v) => setParam("sort", v)}
      >
        <SelectTrigger className="w-36" aria-label="Sort by">
          <SelectValue placeholder="Sort" />
        </SelectTrigger>
        <SelectContent>
          {SORT_OPTIONS.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {hasFilters ? (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => router.push(pathname)}
          className="text-muted-foreground"
        >
          <X className="size-4" aria-hidden />
          Clear
        </Button>
      ) : null}
    </div>
  );
}
