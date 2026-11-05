"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { PlatformSort } from "@/lib/data/types";

const ALL = "all";

export function PlatformFilterBar({
  countries,
  query,
  country,
  sort,
}: {
  countries: { code: string; name: string }[];
  query?: string;
  country?: string;
  sort: PlatformSort;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value && value !== ALL && !(key === "sort" && value === "popular")) next.set(key, value);
    else next.delete(key);
    next.delete("page");
    router.push(next.size ? `${pathname}?${next}` : pathname);
  };

  return (
    <div className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-[minmax(220px,1fr)_180px_180px_auto]">
      <form className="contents" action="/platforms">
        <label className="relative">
          <span className="sr-only">Search platforms</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input name="q" defaultValue={query} placeholder="Search platforms…" className="pl-9" />
        </label>
        <input type="hidden" name="country" value={country ?? ""} />
        <input type="hidden" name="sort" value={sort} />
        <Button type="submit" className="sm:col-start-4 sm:row-start-1">Search</Button>
      </form>
      <div className="sm:col-start-2 sm:row-start-1">
        <SearchableSelect
          value={country ?? ALL}
          onValueChange={(value) => setParam("country", value)}
          options={[
            { value: ALL, label: "All countries" },
            ...countries.map((item) => ({ value: item.code, label: item.name, keywords: item.code })),
          ]}
          ariaLabel="Filter streaming platforms by country"
          placeholder="All countries"
          searchPlaceholder="Search countries…"
          className="w-full"
        />
      </div>
      <div className="sm:col-start-3 sm:row-start-1">
        <Select value={sort} onValueChange={(value) => setParam("sort", value)}>
          <SelectTrigger className="w-full" aria-label="Sort streaming platforms"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="popular">Largest catalog</SelectItem>
            <SelectItem value="upcoming">Most upcoming</SelectItem>
            <SelectItem value="name">Name</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {query || country || sort !== "popular" ? (
        <Button type="button" variant="ghost" size="sm" onClick={() => router.push(pathname)} className="justify-self-start text-muted-foreground sm:col-span-4">
          <X className="size-4" /> Clear filters
        </Button>
      ) : null}
    </div>
  );
}
