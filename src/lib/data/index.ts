/** The only catalog data seam used by pages and server components. */
import "server-only";
import { unstable_cache } from "next/cache";
import { connection } from "next/server";
import { backendFetch } from "@/lib/backend";
import type {
  CastMember, CatalogClassificationOptions, CrewMember, Episode, FilmographyEntry,
  Genre, ListMoviesParams, ListPeopleParams, ListSeriesParams, Movie, Paginated,
  Person, PersonListItem, PeopleFilterOptions, PlatformContentGroup,
  ResolvedCuratedCollection, SearchResults, Season, Series, TrendingContentItem,
  UpcomingReleaseItem,
} from "./types";

const PUBLIC_DATA_REVALIDATE_SECONDS = 60 * 60;

async function requestRpc<T>(operation: string, args: unknown[] = []): Promise<T> {
  const response = await backendFetch("/api/data", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ operation, args }) });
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

export const listGenres = () => publicRpc<Genre[]>("listGenres");
export async function getGenre(slug: string): Promise<Genre | null> { return (await listGenres()).find((genre) => genre.slug === slug) ?? null; }
export const getFeaturedSeries = () => publicRpc<Series[]>("getFeaturedSeries");
export const getTrendingContent = (limit = 18) => publicRpc<TrendingContentItem[]>("getTrendingContent", [limit]);
export const getPopularMovies = (limit = 12) => publicRpc<TrendingContentItem[]>("getPopularMovies", [limit]);
export const getUpcomingReleases = (limit = 12) => publicRpc<UpcomingReleaseItem[]>("getUpcomingReleases", [limit]);
export const getPopularPlatforms = (limit = 8) => publicRpc<PlatformContentGroup[]>("getPopularPlatforms", [limit]);
export const getHomepageCollections = () => publicRpc<ResolvedCuratedCollection[]>("getHomepageCollections");
export const getRecentSeries = (limit = 12) => publicRpc<Series[]>("getRecentSeries", [limit]);
export const listSeries = (params: ListSeriesParams = {}) => publicRpc<Paginated<Series>>("listSeries", [params]);
export const getSeriesBySlug = (slug: string) => publicRpc<Series | null>("getSeriesBySlug", [slug]);
export const getSeriesByPublicId = (publicId: string) => publicRpc<Series | null>("getSeriesByPublicId", [publicId]);
export const getRelatedSeries = (seriesId: string, limit = 6) => publicRpc<Series[]>("getRelatedSeries", [seriesId, limit]);
export const listMovies = (params: ListMoviesParams = {}) => publicRpc<Paginated<Movie>>("listMovies", [params]);
export const getCatalogClassificationOptions = (type: "series" | "movie") => publicRpc<CatalogClassificationOptions>("getCatalogClassificationOptions", [type]);
export const getMovieBySlug = (slug: string) => publicRpc<Movie | null>("getMovieBySlug", [slug]);
export const getMovieByPublicId = (publicId: string) => publicRpc<Movie | null>("getMovieByPublicId", [publicId]);
export const getSeasons = (seriesId: string) => publicRpc<Season[]>("getSeasons", [seriesId]);
export const getSeasonWithEpisodes = (seriesId: string, seasonNumber: number) => publicRpc<{ season: Season; episodes: Episode[] } | null>("getSeasonWithEpisodes", [seriesId, seasonNumber]);
export const getEpisode = (seriesId: string, seasonNumber: number, episodeNumber: number) => publicRpc<{ episode: Episode; prev: Episode | null; next: Episode | null } | null>("getEpisode", [seriesId, seasonNumber, episodeNumber]);
export const getSeriesCredits = (seriesId: string) => cachedSeriesCredits(seriesId);
export const listPeople = (params: ListPeopleParams = {}) => params.q
  ? requestBoundRpc<Paginated<PersonListItem>>("listPeople", [params])
  : publicRpc<Paginated<PersonListItem>>("listPeople", [params]);
export const getPeopleFilterOptions = () => publicRpc<PeopleFilterOptions>("getPeopleFilterOptions");
export const getPersonBySlug = (slug: string) => publicRpc<Person | null>("getPersonBySlug", [slug]);
export const getPersonByPublicId = (publicId: string) => publicRpc<Person | null>("getPersonByPublicId", [publicId]);
export const getFilmography = (personId: string) => publicRpc<FilmographyEntry[]>("getFilmography", [personId]);
export const getNotablePeople = (limit = 12) => publicRpc<{ person: Person; seriesCount: number }[]>("getNotablePeople", [limit]);
export const getTopEpisodes = (seriesId: string, limit = 5) => publicRpc<Episode[]>("getTopEpisodes", [seriesId, limit]);
export const getFrequentCollaborators = (personId: string, limit = 6) => publicRpc<{ person: Person; sharedSeries: Series[] }[]>("getFrequentCollaborators", [personId, limit]);
export const getStats = () => publicRpc<{ series: number; seasons: number; episodes: number; people: number; credits: number }>("getStats");
export const searchAll = (query: string) => requestBoundRpc<SearchResults>("searchAll", [query]);

async function enumerate<T>(operation: string, fallback: T): Promise<T> { try { return await publicRpc<T>(operation); } catch { return fallback; } }
export const getAllGenreSlugs = async () => (await enumerate<Genre[]>("listGenres", [])).map((genre) => genre.slug);
export const getAllSeriesSlugs = () => enumerate<string[]>("getAllSeriesSlugs", []);
export const getAllSeriesParams = () => enumerate<{ slug: string; publicId: string }[]>("getAllSeriesParams", []);
export const getAllPersonSlugs = () => enumerate<string[]>("getAllPersonSlugs", []);
export const getAllPersonParams = () => enumerate<{ slug: string; publicId: string }[]>("getAllPersonParams", []);
export const getAllMovieParams = () => enumerate<{ slug: string; publicId: string }[]>("getAllMovieParams", []);
export const getAllSeasonParams = () => enumerate<{ slug: string; publicId: string; season: string }[]>("getAllSeasonParams", []);
export const getAllEpisodeParams = () => enumerate<{ slug: string; publicId: string; season: string; episode: string }[]>("getAllEpisodeParams", []);
