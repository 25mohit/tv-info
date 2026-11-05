import type { Metadata } from "next";

import { PlatformCard } from "@/components/platform/platform-card";
import { PlatformFilterBar } from "@/components/platform/platform-filter-bar";
import { Pagination } from "@/components/shared/pagination";
import { getPlatformCountries, listPlatforms } from "@/lib/data";
import type { PlatformSort } from "@/lib/data/types";

export const metadata: Metadata = {
  title: "Streaming Platforms",
  description: "Browse streaming services and the TV series scheduled on each platform.",
};
export const revalidate = 3600;

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const first = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] : value;

export default async function PlatformsPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const q = first(sp.q)?.trim().slice(0, 80);
  const country = first(sp.country);
  const requestedSort = first(sp.sort);
  const sort: PlatformSort = ["popular", "name", "upcoming"].includes(requestedSort ?? "")
    ? requestedSort as PlatformSort : "popular";
  const page = Math.max(1, Number.parseInt(first(sp.page) ?? "1", 10) || 1);
  const countries = await getPlatformCountries();
  const validCountry = countries.some((item) => item.code === country) ? country : undefined;
  const result = await listPlatforms({ q, country: validCountry, sort, page, pageSize: 24 });

  return (
    <div className="container-page space-y-8 py-10">
      <header className="space-y-2">
        <h1 className="font-heading text-3xl font-bold tracking-tight">Streaming platforms</h1>
        <p className="max-w-2xl text-muted-foreground">
          Browse web channels found in the TVmaze schedule. Broadcast networks remain separate, so platform results stay meaningful.
        </p>
      </header>
      <PlatformFilterBar countries={countries} query={q} country={validCountry} sort={sort} />
      {result.items.length ? (
        <>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {result.items.map((platform) => <PlatformCard key={platform.id} platform={platform} />)}
          </div>
          <Pagination page={result.page} totalPages={result.totalPages} basePath="/platforms" params={{ q, country: validCountry, sort }} />
        </>
      ) : (
        <div className="rounded-xl border border-dashed py-16 text-center text-muted-foreground">No streaming platforms match those filters.</div>
      )}
    </div>
  );
}
