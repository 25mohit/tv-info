import { FilterBar } from "@/components/series/filter-bar";
import { SeriesGrid } from "@/components/series/series-grid";
import { EmptyState } from "@/components/shared/empty-state";
import { Pagination } from "@/components/shared/pagination";
import { listSeries } from "@/lib/data";
import type {
  Genre,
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
  basePath: string;
  /** Genre select options; omit when the genre is fixed by the route. */
  genres?: Genre[];
  /** Locks results to one genre (used by /genre/[slug]). */
  fixedGenre?: string;
}

/**
 * Filterable, paginated series listing. Reads searchParams, so it must be
 * rendered inside a <Suspense> boundary.
 */
export async function SeriesBrowse({
  searchParams,
  basePath,
  genres,
  fixedGenre,
}: SeriesBrowseProps) {
  const sp = await searchParams;

  const rawStatus = first(sp.status);
  const rawSort = first(sp.sort);
  const rawGenre = fixedGenre ?? first(sp.genre);
  const rawPage = Number.parseInt(first(sp.page) ?? "1", 10);

  const params: ListSeriesParams = {
    genre: rawGenre,
    status: STATUSES.includes(rawStatus as SeriesStatus)
      ? (rawStatus as SeriesStatus)
      : undefined,
    sort: SORTS.includes(rawSort as SeriesSort)
      ? (rawSort as SeriesSort)
      : "popular",
    page: Number.isNaN(rawPage) ? 1 : rawPage,
  };

  const result = await listSeries(params);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterBar genres={fixedGenre ? undefined : genres} />
        <p className="text-sm text-muted-foreground" role="status">
          {result.total} series
        </p>
      </div>

      {result.items.length > 0 ? (
        <>
          <SeriesGrid series={result.items} />
          <Pagination
            page={result.page}
            totalPages={result.totalPages}
            basePath={basePath}
            params={{
              genre: fixedGenre ? undefined : rawGenre,
              status: first(sp.status),
              sort: first(sp.sort),
            }}
          />
        </>
      ) : (
        <EmptyState
          title="No series match those filters"
          description="Try removing a filter or exploring a different genre."
        />
      )}
    </div>
  );
}
