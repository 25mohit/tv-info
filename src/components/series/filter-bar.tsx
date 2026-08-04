"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { X } from "lucide-react";

import { Button } from "@/components/ui/button";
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
        <Select
          value={searchParams.get("genre") ?? ALL}
          onValueChange={(v) => setParam("genre", v)}
        >
          <SelectTrigger className="w-36" aria-label="Filter by genre">
            <SelectValue placeholder="Genre" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All genres</SelectItem>
            {genres.map((g) => (
              <SelectItem key={g.slug} value={g.slug}>
                {g.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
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

      {classification.countries.length ? <Select value={searchParams.get("country") ?? ALL} onValueChange={(v) => setParam("country", v)}><SelectTrigger className="w-40" aria-label="Filter by origin country"><SelectValue placeholder="Country" /></SelectTrigger><SelectContent><SelectItem value={ALL}>All countries</SelectItem>{classification.countries.map((value) => <SelectItem key={value} value={value}>{countryLabel(value)}</SelectItem>)}</SelectContent></Select> : null}

      {classification.languages.length ? <Select value={searchParams.get("language") ?? ALL} onValueChange={(v) => setParam("language", v)}><SelectTrigger className="w-36" aria-label="Filter by language"><SelectValue placeholder="Language" /></SelectTrigger><SelectContent><SelectItem value={ALL}>All languages</SelectItem>{classification.languages.map((value) => <SelectItem key={value} value={value}>{languageLabel(value)}</SelectItem>)}</SelectContent></Select> : null}

      {classification.industries.length ? <Select value={searchParams.get("industry") ?? ALL} onValueChange={(v) => setParam("industry", v)}><SelectTrigger className="w-40" aria-label="Filter by industry"><SelectValue placeholder="Industry" /></SelectTrigger><SelectContent><SelectItem value={ALL}>All industries</SelectItem>{classification.industries.map((value) => <SelectItem key={value} value={value}>{industryLabel(value)}</SelectItem>)}</SelectContent></Select> : null}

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
