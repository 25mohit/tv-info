import { PeopleFilterBar } from "@/components/person/people-filter-bar";
import { ProgressiveCatalogGrid } from "@/components/catalog/progressive-catalog-grid";
import { EmptyState } from "@/components/shared/empty-state";
import { listPeople } from "@/lib/data";
import type {
  CreditKind,
  PeopleFilterOptions,
  PeopleSort,
} from "@/lib/data/types";

export type PeopleSearchParams = Promise<
  Record<string, string | string[] | undefined>
>;

const first = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value[0] : value;

const SORTS: PeopleSort[] = [
  "connected",
  "name",
  "birth-newest",
  "birth-oldest",
];

export async function PeopleBrowse({
  searchParams,
  options,
}: {
  searchParams: PeopleSearchParams;
  options: PeopleFilterOptions;
}) {
  const sp = await searchParams;
  const q = first(sp.q)?.trim().slice(0, 80);
  const gender = first(sp.gender);
  const country = first(sp.country);
  const seriesId = first(sp.series);
  const rawRole = first(sp.role);
  const rawSort = first(sp.sort);
  const defaultMinSeries = q ? 0 : 1;
  const rawMinSeries = Number.parseInt(first(sp.minSeries) ?? String(defaultMinSeries), 10);
  const role = ["cast", "crew"].includes(rawRole ?? "")
    ? (rawRole as CreditKind)
    : undefined;
  const sort = SORTS.includes(rawSort as PeopleSort)
    ? (rawSort as PeopleSort)
    : "connected";
  const minSeries = [0, 1, 2, 3, 5].includes(rawMinSeries) ? rawMinSeries : defaultMinSeries;

  const withPhoto = first(sp.photo) === "yes";
  const result = await listPeople({
    q,
    gender: options.genders.includes(gender ?? "") ? gender : undefined,
    country: options.countries.includes(country ?? "") ? country : undefined,
    creditKind: role,
    seriesId: options.series.some((series) => series.id === seriesId)
      ? seriesId
      : undefined,
    minSeries,
    withPhoto,
    sort,
    page: 1,
    pageSize: 36,
  });

  return (
    <div className="space-y-6">
      <PeopleFilterBar options={options} />

      {result.items.length ? (
        <ProgressiveCatalogGrid
          key={JSON.stringify({ q, gender, country, seriesId, role, minSeries, withPhoto, sort })}
          kind="person"
          initialItems={result.items}
          initialHasMore={result.page < result.totalPages}
          params={{
            q,
            role: rawRole,
            gender,
            country,
            series: seriesId,
            minSeries: first(sp.minSeries),
            photo: first(sp.photo),
            sort: rawSort,
          }}
        />
      ) : (
        <EmptyState
          title="No people match those filters"
          description="Try broadening the search or clearing one of the advanced filters."
        />
      )}
    </div>
  );
}
