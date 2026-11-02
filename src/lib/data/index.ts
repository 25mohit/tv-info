/** The only catalog data seam used by pages and server components. */
import "server-only";
import { connection } from "next/server";
import { backendFetch } from "@/lib/backend";
import type {
  CastMember, CatalogClassificationOptions, CrewMember, Episode, FilmographyEntry,
  Genre, ListMoviesParams, ListPeopleParams, ListSeriesParams, Movie, Paginated,
  Person, PersonListItem, PeopleFilterOptions, PlatformContentGroup,
  ResolvedCuratedCollection, SearchResults, Season, Series, TrendingContentItem,
  UpcomingReleaseItem,
} from "./types";

async function rpc<T>(operation: string, args: unknown[] = [], requestBound = true): Promise<T> {
  if (requestBound) await connection();
  const response = await backendFetch("/api/data", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ operation, args }) });
  if (!response.ok) throw new Error(`Backend data request ${operation} failed (${response.status})`);
  return (await response.json() as { data: T }).data;
}

export const listGenres = () => rpc<Genre[]>("listGenres");
export async function getGenre(slug: string): Promise<Genre | null> { return (await listGenres()).find((genre) => genre.slug === slug) ?? null; }
export const getFeaturedSeries = () => rpc<Series[]>("getFeaturedSeries");
export const getTrendingContent = (limit = 18) => rpc<TrendingContentItem[]>("getTrendingContent", [limit]);
export const getPopularMovies = (limit = 12) => rpc<TrendingContentItem[]>("getPopularMovies", [limit]);
export const getUpcomingReleases = (limit = 12) => rpc<UpcomingReleaseItem[]>("getUpcomingReleases", [limit]);
export const getPopularPlatforms = (limit = 8) => rpc<PlatformContentGroup[]>("getPopularPlatforms", [limit]);
export const getHomepageCollections = () => rpc<ResolvedCuratedCollection[]>("getHomepageCollections");
export const getRecentSeries = (limit = 12) => rpc<Series[]>("getRecentSeries", [limit]);
export const listSeries = (params: ListSeriesParams = {}) => rpc<Paginated<Series>>("listSeries", [params]);
export const getSeriesBySlug = (slug: string) => rpc<Series | null>("getSeriesBySlug", [slug]);
export const getSeriesByPublicId = (publicId: string) => rpc<Series | null>("getSeriesByPublicId", [publicId]);
export const getRelatedSeries = (seriesId: string, limit = 6) => rpc<Series[]>("getRelatedSeries", [seriesId, limit]);
export const listMovies = (params: ListMoviesParams = {}) => rpc<Paginated<Movie>>("listMovies", [params]);
export const getCatalogClassificationOptions = (type: "series" | "movie") => rpc<CatalogClassificationOptions>("getCatalogClassificationOptions", [type]);
export const getMovieBySlug = (slug: string) => rpc<Movie | null>("getMovieBySlug", [slug]);
export const getMovieByPublicId = (publicId: string) => rpc<Movie | null>("getMovieByPublicId", [publicId]);
export const getSeasons = (seriesId: string) => rpc<Season[]>("getSeasons", [seriesId]);
export const getSeasonWithEpisodes = (seriesId: string, seasonNumber: number) => rpc<{ season: Season; episodes: Episode[] } | null>("getSeasonWithEpisodes", [seriesId, seasonNumber]);
export const getEpisode = (seriesId: string, seasonNumber: number, episodeNumber: number) => rpc<{ episode: Episode; prev: Episode | null; next: Episode | null } | null>("getEpisode", [seriesId, seasonNumber, episodeNumber]);
export const getSeriesCredits = (seriesId: string) => rpc<{ cast: CastMember[]; crew: CrewMember[] }>("getSeriesCredits", [seriesId]);
export const listPeople = (params: ListPeopleParams = {}) => rpc<Paginated<PersonListItem>>("listPeople", [params]);
export const getPeopleFilterOptions = () => rpc<PeopleFilterOptions>("getPeopleFilterOptions");
export const getPersonBySlug = (slug: string) => rpc<Person | null>("getPersonBySlug", [slug]);
export const getPersonByPublicId = (publicId: string) => rpc<Person | null>("getPersonByPublicId", [publicId]);
export const getFilmography = (personId: string) => rpc<FilmographyEntry[]>("getFilmography", [personId]);
export const getNotablePeople = (limit = 12) => rpc<{ person: Person; seriesCount: number }[]>("getNotablePeople", [limit]);
export const getTopEpisodes = (seriesId: string, limit = 5) => rpc<Episode[]>("getTopEpisodes", [seriesId, limit]);
export const getFrequentCollaborators = (personId: string, limit = 6) => rpc<{ person: Person; sharedSeries: Series[] }[]>("getFrequentCollaborators", [personId, limit]);
export const getStats = () => rpc<{ series: number; seasons: number; episodes: number; people: number; credits: number }>("getStats");
export const searchAll = (query: string) => rpc<SearchResults>("searchAll", [query]);

async function enumerate<T>(operation: string, fallback: T): Promise<T> { try { return await rpc<T>(operation, [], false); } catch { return fallback; } }
export const getAllGenreSlugs = async () => (await enumerate<Genre[]>("listGenres", [])).map((genre) => genre.slug);
export const getAllSeriesSlugs = () => enumerate<string[]>("getAllSeriesSlugs", []);
export const getAllSeriesParams = () => enumerate<{ slug: string; publicId: string }[]>("getAllSeriesParams", []);
export const getAllPersonSlugs = () => enumerate<string[]>("getAllPersonSlugs", []);
export const getAllPersonParams = () => enumerate<{ slug: string; publicId: string }[]>("getAllPersonParams", []);
export const getAllMovieParams = () => enumerate<{ slug: string; publicId: string }[]>("getAllMovieParams", []);
export const getAllSeasonParams = () => enumerate<{ slug: string; publicId: string; season: string }[]>("getAllSeasonParams", []);
export const getAllEpisodeParams = () => enumerate<{ slug: string; publicId: string; season: string; episode: string }[]>("getAllEpisodeParams", []);
