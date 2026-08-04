"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { countryLabel, industryLabel, languageLabel } from "@/lib/catalog-labels";
import type { CatalogClassificationOptions } from "@/lib/data/types";

const ALL = "all";

export function MovieFilterBar({ options }: { options: CatalogClassificationOptions }) {
  const router = useRouter(); const pathname = usePathname(); const searchParams = useSearchParams();
  const setParam = (key: string, value: string) => { const next = new URLSearchParams(searchParams); if (value && value !== ALL) next.set(key, value); else next.delete(key); router.push(next.size ? `${pathname}?${next}` : pathname); };
  const filters = ["country", "language", "industry"];
  return <div className="flex flex-wrap items-center gap-2">
    {options.countries.length ? <Select value={searchParams.get("country") ?? ALL} onValueChange={(value) => setParam("country", value)}><SelectTrigger className="w-40"><SelectValue placeholder="Country" /></SelectTrigger><SelectContent><SelectItem value={ALL}>All countries</SelectItem>{options.countries.map((value) => <SelectItem key={value} value={value}>{countryLabel(value)}</SelectItem>)}</SelectContent></Select> : null}
    {options.languages.length ? <Select value={searchParams.get("language") ?? ALL} onValueChange={(value) => setParam("language", value)}><SelectTrigger className="w-36"><SelectValue placeholder="Language" /></SelectTrigger><SelectContent><SelectItem value={ALL}>All languages</SelectItem>{options.languages.map((value) => <SelectItem key={value} value={value}>{languageLabel(value)}</SelectItem>)}</SelectContent></Select> : null}
    {options.industries.length ? <Select value={searchParams.get("industry") ?? ALL} onValueChange={(value) => setParam("industry", value)}><SelectTrigger className="w-40"><SelectValue placeholder="Industry" /></SelectTrigger><SelectContent><SelectItem value={ALL}>All industries</SelectItem>{options.industries.map((value) => <SelectItem key={value} value={value}>{industryLabel(value)}</SelectItem>)}</SelectContent></Select> : null}
    {filters.some((key) => searchParams.has(key)) ? <Button variant="ghost" size="sm" onClick={() => router.push(pathname)} className="text-muted-foreground"><X className="size-4" />Clear</Button> : null}
  </div>;
}
