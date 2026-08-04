import { FilterBar } from "@/components/series/filter-bar";
import { ProgressiveCatalogGrid } from "@/components/catalog/progressive-catalog-grid";
import { EmptyState } from "@/components/shared/empty-state";
import { listSeries } from "@/lib/data";
import type {
  Genre,
  CatalogClassificationOptions,
  ListSeriesParams,
  SeriesSort,
  SeriesStatus,
} from "@/lib/data/types";

export type BrowseSearchParams = Promise<
  Record<string, string | string[] | undefined>
>;

const first = (v: string | string[] | undefined) =>
  Array.isArray(v) ? v[0] : v;

const STATUSES: SeriesStatus[] = ["airing", "ended", "upcoming"];
const SORTS: SeriesSort[] = ["popular", "title", "newest", "rating"];

interface SeriesBrowseProps {
  searchParams: BrowseSearchParams;
  /** Genre select options; omit when the genre is fixed by the route. */
  genres?: Genre[];
  /** Locks results to one genre (used by /genre/[slug]). */
  fixedGenre?: string;
  classification: CatalogClassificationOptions;
}

/**
 * Filterable, paginated series listing. Reads searchParams, so it must be
 * rendered inside a <Suspense> boundary.
 */
export async function SeriesBrowse({
  searchParams,
  genres,
  fixedGenre,
  classification,
}: SeriesBrowseProps) {
  const sp = await searchParams;

  const rawStatus = first(sp.status);
  const rawSort = first(sp.sort);
  const rawGenre = fixedGenre ?? first(sp.genre);

  const params: ListSeriesParams = {
    genre: rawGenre,
    status: STATUSES.includes(rawStatus as SeriesStatus)
      ? (rawStatus as SeriesStatus)
      : undefined,
    originCountry: first(sp.country),
    language: first(sp.language),
    industry: first(sp.industry),
    sort: SORTS.includes(rawSort as SeriesSort)
      ? (rawSort as SeriesSort)
      : "popular",
    page: 1,
    pageSize: 36,
  };

  const result = await listSeries(params);

  return (
    <div className="space-y-6">
      <FilterBar genres={fixedGenre ? undefined : genres} classification={classification} />

      {result.items.length > 0 ? (
        <ProgressiveCatalogGrid
          key={JSON.stringify(params)}
          kind="series"
          initialItems={result.items}
          initialHasMore={result.page < result.totalPages}
          params={{
            genre: rawGenre,
            status: rawStatus,
            country: first(sp.country),
            language: first(sp.language),
            industry: first(sp.industry),
            sort: rawSort,
          }}
        />
      ) : (
        <EmptyState
          title="No series match those filters"
          description="Try removing a filter or exploring a different genre."
        />
      )}
    </div>
  );
}
