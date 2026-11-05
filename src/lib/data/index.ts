/** The only catalog data seam used by pages and server components. */
import "server-only";
import { unstable_cache } from "next/cache";
import { connection } from "next/server";
import { backendFetch } from "@/lib/backend";
import type {
  CastMember, CatalogClassificationOptions, CrewMember, Episode, FilmographyEntry,
  Genre, ListMoviesParams, ListPeopleParams, ListSeriesParams, Movie, Paginated,
  Person, PersonListItem, PeopleFilterOptions, PlatformContentGroup,
  ListPlatformsParams, PlatformPageData, ScheduleEntry, StreamingPlatform,
  ResolvedCuratedCollection, SearchResults, Season, Series, TrendingContentItem,
  UpcomingReleaseItem,
} from "./types";

const PUBLIC_DATA_REVALIDATE_SECONDS = 60 * 60;
const SITEMAP_REVALIDATE_SECONDS = 24 * 60 * 60;
// Amplify generates every sitemap route during the production build. Allow a
// slower cold Funnel/database connection without relaxing the timeout used by
// normal page requests.
const SITEMAP_REQUEST_TIMEOUT_MS = 30_000;

// Keep both the XML route output and its cached data comfortably below
// Next.js' 2 MB cache-item ceiling.
export const SITEMAP_PAGE_SIZE = 12_000;
export const SITEMAP_KINDS = ["series", "seasons", "episodes", "people", "movies", "genres"] as const;
export type SitemapKind = typeof SITEMAP_KINDS[number];
export interface SitemapCounts extends Record<SitemapKind, number> { total: number }
export type SitemapEntry =
  | { kind: "series" | "people" | "movies"; slug: string; publicId: string }
  | { kind: "seasons"; slug: string; publicId: string; season: string }
  | { kind: "episodes"; slug: string; publicId: string; season: string; episode: string }
  | { kind: "genres"; slug: string };

async function requestRpc<T>(
  operation: string,
  args: unknown[] = [],
  options: { retries?: number; timeoutMs?: number } = {},
): Promise<T> {
  const response = await backendFetch("/api/data", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ operation, args }),
    operation,
    timeoutMs: options.timeoutMs,
    // Every /api/data operation is read-only. One bounded transport retry can
    // recover a brief Funnel connection reset without retrying mutations.
    retries: options.retries ?? 1,
  });
  if (!response.ok) throw new Error(`Backend data request ${operation} failed (${response.status})`);
  return (await response.json() as { data: T }).data;
}

const cachedPublicRpc = unstable_cache(
  async (operation: string, args: unknown[]) => requestRpc<unknown>(operation, args),
  ["tvinfo-public-data-v1"],
  { revalidate: PUBLIC_DATA_REVALIDATE_SECONDS },
);

async function publicRpc<T>(operation: string, args: unknown[] = []): Promise<T> {
  return await cachedPublicRpc(operation, args) as T;
}

async function safePublicRpc<T>(
  operation: string,
  fallback: T,
  args: unknown[] = [],
): Promise<T> {
  try {
    return await publicRpc<T>(operation, args);
  } catch (error) {
    // Public catalogue pages are statically generated and revalidated. A
    // temporary backend/tunnel outage must not abort the entire deployment;
    // return a correctly shaped empty result, as the Blogs frontend does.
    // Request-bound reads and mutations intentionally remain strict.
    console.warn(JSON.stringify({
      timestamp: new Date().toISOString(),
      event: "public_data_fallback",
      operation,
      errorCategory: error instanceof Error ? error.name : "unknown",
    }));
    return fallback;
  }
}

function emptyPage<T>(page = 1, pageSize = 36): Paginated<T> {
  return { items: [], total: 0, page, pageSize, totalPages: 0 };
}

const emptyClassification: CatalogClassificationOptions = {
  countries: [],
  languages: [],
  industries: [],
};

const emptyPeopleFilters: PeopleFilterOptions = {
  countries: [],
  genders: [],
  series: [],
};

async function requestBoundRpc<T>(operation: string, args: unknown[] = []): Promise<T> {
  await connection();
  return requestRpc<T>(operation, args);
}

const cachedSeriesCredits = unstable_cache(
  async (seriesId: string) => {
    const credits = await requestRpc<{ cast: CastMember[]; crew: CrewMember[] }>(
      "getSeriesCredits",
      [seriesId],
    );
    const castKeys = new Set<string>();
    const crewKeys = new Set<string>();

    return {
      // Upstream providers may return the same credit once per episode. Keep a
      // representative series-level credit so cached pages and RSC payloads do
      // not grow with the episode count.
      cast: credits.cast
        .filter((credit) => {
          const key = `${credit.personId}:${credit.characterName ?? ""}`;
          if (castKeys.has(key)) return false;
          castKeys.add(key);
          return true;
        })
        .slice(0, 36),
      crew: credits.crew
        .filter((credit) => {
          const key = `${credit.personId}:${credit.job ?? ""}`;
          if (crewKeys.has(key)) return false;
          crewKeys.add(key);
          return true;
        })
        .slice(0, 80),
    };
  },
  ["tvinfo-series-credits-v1"],
  { revalidate: PUBLIC_DATA_REVALIDATE_SECONDS },
);

export type GenreCatalog = "series" | "movie" | "all";
export const listGenres = (entityType: GenreCatalog = "all") =>
  safePublicRpc<Genre[]>("listGenres", [], [entityType]);
export async function getGenre(slug: string, entityType: GenreCatalog = "all"): Promise<Genre | null> {
  return (await listGenres(entityType)).find((genre) => genre.slug === slug) ?? null;
}
export const getFeaturedSeries = () => safePublicRpc<Series[]>("getFeaturedSeries", []);
export const getTrendingContent = (limit = 18) => safePublicRpc<TrendingContentItem[]>("getTrendingContent", [], [limit]);
export const getPopularMovies = (limit = 12) => safePublicRpc<TrendingContentItem[]>("getPopularMovies", [], [limit]);
export const getUpcomingReleases = (limit = 12) => safePublicRpc<UpcomingReleaseItem[]>("getUpcomingReleases", [], [limit]);
export const getPopularPlatforms = (limit = 8) => safePublicRpc<PlatformContentGroup[]>("getPopularPlatforms", [], [limit]);
export const getAiringTonight = (limit = 12) => safePublicRpc<ScheduleEntry[]>("getAiringTonight", [], [limit]);
export const getUpcomingSeasonPremieres = (limit = 12) => safePublicRpc<ScheduleEntry[]>("getUpcomingSeasonPremieres", [], [limit]);
export const listPlatforms = (params: ListPlatformsParams = {}) => safePublicRpc<Paginated<StreamingPlatform>>(
  "listPlatforms", emptyPage(params.page, params.pageSize), [params],
);
export const getPlatformCountries = () => safePublicRpc<{ code: string; name: string }[]>("getPlatformCountries", []);
export const getPlatformPage = (slug: string) => safePublicRpc<PlatformPageData | null>("getPlatformPage", null, [slug]);
export const getHomepageCollections = () => safePublicRpc<ResolvedCuratedCollection[]>("getHomepageCollections", []);
export const getRecentSeries = (limit = 12) => safePublicRpc<Series[]>("getRecentSeries", [], [limit]);
export const listSeries = (params: ListSeriesParams = {}) => safePublicRpc<Paginated<Series>>(
  "listSeries",
  emptyPage(params.page, params.pageSize),
  [params],
);
export const getSeriesBySlug = (slug: string) => safePublicRpc<Series | null>("getSeriesBySlug", null, [slug]);
export const getSeriesByPublicId = (publicId: string) => safePublicRpc<Series | null>("getSeriesByPublicId", null, [publicId]);
export const getRelatedSeries = (seriesId: string, limit = 6) => safePublicRpc<Series[]>("getRelatedSeries", [], [seriesId, limit]);
export const listMovies = (params: ListMoviesParams = {}) => safePublicRpc<Paginated<Movie>>(
  "listMovies",
  emptyPage(params.page, params.pageSize),
  [params],
);
export const getCatalogClassificationOptions = (type: "series" | "movie") => safePublicRpc<CatalogClassificationOptions>(
  "getCatalogClassificationOptions",
  emptyClassification,
  [type],
);
export const getMovieBySlug = (slug: string) => safePublicRpc<Movie | null>("getMovieBySlug", null, [slug]);
export const getMovieByPublicId = (publicId: string) => safePublicRpc<Movie | null>("getMovieByPublicId", null, [publicId]);
export const getSeasons = (seriesId: string) => safePublicRpc<Season[]>("getSeasons", [], [seriesId]);
export const getSeasonWithEpisodes = (seriesId: string, seasonNumber: number) => safePublicRpc<{ season: Season; episodes: Episode[] } | null>("getSeasonWithEpisodes", null, [seriesId, seasonNumber]);
export const getEpisode = (seriesId: string, seasonNumber: number, episodeNumber: number) => safePublicRpc<{ episode: Episode; prev: Episode | null; next: Episode | null } | null>("getEpisode", null, [seriesId, seasonNumber, episodeNumber]);
export async function getSeriesCredits(seriesId: string) {
  try {
    return await cachedSeriesCredits(seriesId);
  } catch (error) {
    console.warn(JSON.stringify({
      timestamp: new Date().toISOString(),
      event: "public_data_fallback",
      operation: "getSeriesCredits",
      errorCategory: error instanceof Error ? error.name : "unknown",
    }));
    return { cast: [], crew: [] };
  }
}
export const getMovieCredits = (movieId: string) => safePublicRpc<{
  cast: CastMember[];
  crew: CrewMember[];
}>("getMovieCredits", { cast: [], crew: [] }, [movieId]);
export const listPeople = (params: ListPeopleParams = {}) => params.q
  ? requestBoundRpc<Paginated<PersonListItem>>("listPeople", [params])
  : safePublicRpc<Paginated<PersonListItem>>(
      "listPeople",
      emptyPage(params.page, params.pageSize),
      [params],
    );
export const getPeopleFilterOptions = () => safePublicRpc<PeopleFilterOptions>("getPeopleFilterOptions", emptyPeopleFilters);
export const getPersonBySlug = (slug: string) => safePublicRpc<Person | null>("getPersonBySlug", null, [slug]);
export const getPersonByPublicId = (publicId: string) => safePublicRpc<Person | null>("getPersonByPublicId", null, [publicId]);
export const getFilmography = (personId: string) => safePublicRpc<FilmographyEntry[]>("getFilmography", [], [personId]);
export const getNotablePeople = (limit = 12) => safePublicRpc<{ person: Person; seriesCount: number }[]>("getNotablePeople", [], [limit]);
export const getTopEpisodes = (seriesId: string, limit = 5) => safePublicRpc<Episode[]>("getTopEpisodes", [], [seriesId, limit]);
export const getFrequentCollaborators = (personId: string, limit = 6) => safePublicRpc<{ person: Person; sharedSeries: Series[] }[]>("getFrequentCollaborators", [], [personId, limit]);
export const getStats = () => safePublicRpc<{ series: number; seasons: number; episodes: number; people: number; credits: number }>(
  "getStats",
  { series: 0, seasons: 0, episodes: 0, people: 0, credits: 0 },
);
export const searchAll = (query: string, limit?: number) =>
  requestBoundRpc<SearchResults>("searchAll", limit === undefined ? [query] : [query, limit]);

const cachedSitemapCounts = unstable_cache(
  () => requestRpc<SitemapCounts>(
    "getSitemapCounts",
    [],
    { retries: 3, timeoutMs: SITEMAP_REQUEST_TIMEOUT_MS },
  ),
  ["tvinfo-sitemap-counts-v3"],
  { revalidate: SITEMAP_REVALIDATE_SECONDS },
);
const cachedSitemapPage = unstable_cache(
  (kind: SitemapKind, page: number) => requestRpc<SitemapEntry[]>(
    "getSitemapPage", [kind, page * SITEMAP_PAGE_SIZE, SITEMAP_PAGE_SIZE],
    { retries: 3, timeoutMs: SITEMAP_REQUEST_TIMEOUT_MS },
  ),
  ["tvinfo-sitemap-page-v3"],
  { revalidate: SITEMAP_REVALIDATE_SECONDS },
);

/** Sitemap failures stay failures: caching an empty fallback would remove
 * catalogue URLs from search engines for an entire revalidation window. */
export const getSitemapCounts = () => cachedSitemapCounts();
export const getSitemapPage = (kind: SitemapKind, page: number) => cachedSitemapPage(kind, page);
export async function getSitemapShardIds() {
  const counts = await getSitemapCounts();
  return [
    { id: "static" },
    ...SITEMAP_KINDS.flatMap((kind) => Array.from(
      { length: Math.ceil(counts[kind] / SITEMAP_PAGE_SIZE) },
      (_, page) => ({ id: `${kind}-${page}` }),
    )),
  ];
}

async function enumerate<T>(operation: string, fallback: T, args: unknown[] = []): Promise<T> { try { return await publicRpc<T>(operation, args); } catch { return fallback; } }
export const getAllGenreSlugs = async () => (await enumerate<Genre[]>("listGenres", [], ["series"])).map((genre) => genre.slug);
export const getAllSeriesSlugs = () => enumerate<string[]>("getAllSeriesSlugs", []);
export const getAllSeriesParams = () => enumerate<{ slug: string; publicId: string }[]>("getAllSeriesParams", []);
export const getAllPersonSlugs = () => enumerate<string[]>("getAllPersonSlugs", []);
export const getAllPersonParams = () => enumerate<{ slug: string; publicId: string }[]>("getAllPersonParams", []);
export const getAllMovieParams = () => enumerate<{ slug: string; publicId: string }[]>("getAllMovieParams", []);
export const getAllSeasonParams = () => enumerate<{ slug: string; publicId: string; season: string }[]>("getAllSeasonParams", []);
export const getAllEpisodeParams = () => enumerate<{ slug: string; publicId: string; season: string; episode: string }[]>("getAllEpisodeParams", []);
