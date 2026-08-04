import "server-only";

import { ensureAppIndexes, getDb } from "@/lib/db";
import type { Movie, MovieStatus, Series, SeriesStatus } from "@/lib/data/types";
import { createPublicId, legacyPublicId } from "@/lib/public-id";

import creditsJson from "@/lib/data/mock/fixtures/credits.json";
import episodesJson from "@/lib/data/mock/fixtures/episodes.json";
import peopleJson from "@/lib/data/mock/fixtures/people.json";
import seasonsJson from "@/lib/data/mock/fixtures/seasons.json";
import seriesJson from "@/lib/data/mock/fixtures/series.json";

export async function seedCatalog() {
  const db = await getDb();
  const collections = [
    ["series", seriesJson],
    ["seasons", seasonsJson],
    ["episodes", episodesJson],
    ["people", peopleJson],
    ["credits", creditsJson],
  ] as const;

  const counts: Record<string, number> = {};
  for (const [name, documents] of collections) {
    if (documents.length) {
      await db.collection(name).bulkWrite(
        documents.map((document) => ({
          replaceOne: {
            filter: { id: document.id },
            replacement:
              name === "series" || name === "people"
                ? {
                    ...document,
                    publicId: legacyPublicId(
                      name === "series" ? "series" : "person",
                      document.id,
                    ),
                  }
                : document,
            upsert: true,
          },
        })),
      );
    }
    counts[name] = documents.length;
  }
  await ensureAppIndexes();
  return counts;
}

type TmdbSeries = {
  id: number;
  name: string;
  overview: string;
  status: string;
  first_air_date?: string;
  last_air_date?: string;
  episode_run_time?: number[];
  number_of_seasons: number;
  number_of_episodes: number;
  vote_average?: number;
  poster_path?: string;
  backdrop_path?: string;
  original_language?: string;
  homepage?: string;
  genres?: { name: string }[];
  networks?: { name: string }[];
  origin_country?: string[];
  production_countries?: { iso_3166_1: string; name: string }[];
  production_companies?: { name: string }[];
  spoken_languages?: { iso_639_1: string; english_name?: string; name?: string }[];
};

type TmdbMovie = {
  id: number; title: string; overview: string; status: string; release_date?: string;
  runtime?: number; vote_average?: number; poster_path?: string; backdrop_path?: string;
  original_language?: string; homepage?: string; genres?: { name: string }[];
  production_countries?: { iso_3166_1: string; name: string }[];
  production_companies?: { name: string }[];
  spoken_languages?: { iso_639_1: string; english_name?: string; name?: string }[];
};

const slugify = (value: string) =>
  value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

function mapStatus(status: string): SeriesStatus {
  if (status === "Ended" || status === "Canceled") return "ended";
  if (status === "In Production" || status === "Planned") return "upcoming";
  return "airing";
}

function deriveIndustryTags(kind: "series" | "movie", countries: string[], language?: string, genres: string[] = []) {
  const tags = new Set<string>();
  const has = (country: string) => countries.includes(country);
  if (has("US")) { tags.add("hollywood"); tags.add(kind === "series" ? "american-tv" : "american-cinema"); }
  if (has("GB")) tags.add(kind === "series" ? "british-tv" : "british-cinema");
  if (has("IN")) {
    tags.add(kind === "series" ? "indian-tv" : "indian-cinema");
    const indianLanguageTags: Record<string, string> = { hi: "bollywood", te: "tollywood", ta: "kollywood", ml: "mollywood", kn: "sandalwood" };
    if (language && indianLanguageTags[language]) tags.add(indianLanguageTags[language]);
  }
  if (has("KR")) tags.add(kind === "series" ? "k-drama" : "korean-cinema");
  if (has("JP")) { tags.add(kind === "series" ? "japanese-tv" : "japanese-cinema"); if (genres.includes("animation")) tags.add("anime"); }
  if (has("CN")) tags.add(kind === "series" ? "c-drama" : "chinese-cinema");
  if (has("TR")) tags.add("turkish-drama");
  if (has("ES")) tags.add(kind === "series" ? "spanish-tv" : "spanish-cinema");
  if (has("DE")) tags.add(kind === "series" ? "german-tv" : "german-cinema");
  if (has("FR")) tags.add(kind === "series" ? "french-tv" : "french-cinema");
  if (has("CA")) tags.add(kind === "series" ? "canadian-tv" : "canadian-cinema");
  return [...tags];
}

function tmdbRequest(path: string, token?: string, apiKey?: string) {
  const url = new URL(`https://api.themoviedb.org/3${path}`);
  if (apiKey && !token) url.searchParams.set("api_key", apiKey);
  return fetch(url, { headers: token ? { authorization: `Bearer ${token}` } : undefined, signal: AbortSignal.timeout(10_000) });
}

export async function syncTmdbCatalog() {
  const db = await getDb();
  const token = process.env.TMDB_API_TOKEN;
  const apiKey = process.env.TMDB_API_KEY;
  if (!token && !apiKey) throw new Error("TMDB_API_TOKEN or TMDB_API_KEY is required.");

  const configuredSeriesIds = (process.env.TMDB_SERIES_IDS ?? "")
    .split(",")
    .map((id) => Number(id.trim()))
    .filter(Number.isInteger);
  const storedSeriesIds = await db
    .collection<Series>("series")
    .distinct("tmdbId", { tmdbId: { $exists: true } });
  const seriesIds = [...new Set([...configuredSeriesIds, ...storedSeriesIds])];
  const configuredMovieIds = (process.env.TMDB_MOVIE_IDS ?? "").split(",").map((id) => Number(id.trim())).filter(Number.isInteger);
  const storedMovieIds = await db.collection<Movie>("movies").distinct("tmdbId", { tmdbId: { $exists: true } });
  const movieIds = [...new Set([...configuredMovieIds, ...storedMovieIds])];
  if (!seriesIds.length && !movieIds.length) throw new Error("Add TMDB_SERIES_IDS, TMDB_MOVIE_IDS, or tmdbId values to catalog records first.");

  let syncedSeries = 0;
  for (const id of seriesIds) {
    const response = await tmdbRequest(`/tv/${id}`, token, apiKey);
    if (!response.ok) continue;
    const item = (await response.json()) as TmdbSeries;
    const slug = slugify(item.name);
    const existing = await db.collection<Series>("series").findOne({ tmdbId: id });
    const genres = item.genres?.map((genre) => slugify(genre.name)) ?? [];
    const originCountries = item.origin_country ?? item.production_countries?.map((country) => country.iso_3166_1) ?? existing?.originCountries ?? [];
    const series: Series = {
      id: existing?.id ?? `tmdb-tv-${item.id}`,
      publicId: existing?.publicId ?? createPublicId("series"),
      slug,
      title: item.name,
      overview: item.overview,
      status: mapStatus(item.status),
      firstAirDate: item.first_air_date || undefined,
      lastAirDate: item.last_air_date || undefined,
      network: item.networks?.[0]?.name,
      officialSite: item.homepage || undefined,
      genres,
      posterUrl: item.poster_path
        ? `https://image.tmdb.org/t/p/w500${item.poster_path}`
        : undefined,
      backdropUrl: item.backdrop_path
        ? `https://image.tmdb.org/t/p/original${item.backdrop_path}`
        : undefined,
      rating: item.vote_average,
      runtimeMinutes: item.episode_run_time?.[0],
      seasonCount: item.number_of_seasons,
      episodeCount: item.number_of_episodes,
      language: item.original_language,
      originCountries,
      productionCountries: item.production_countries?.map((country) => country.iso_3166_1) ?? existing?.productionCountries,
      productionCompanies: item.production_companies?.map((company) => company.name) ?? existing?.productionCompanies,
      spokenLanguages: item.spoken_languages?.map((language) => language.iso_639_1 || language.english_name || language.name).filter(Boolean) as string[] | undefined,
      industryTags: [...new Set([...(existing?.industryTags ?? []), ...deriveIndustryTags("series", originCountries, item.original_language, genres)])],
      tmdbId: item.id,
    };
    await db
      .collection<Series>("series")
      .replaceOne({ tmdbId: id }, series, { upsert: true });
    syncedSeries += 1;
  }
  let syncedMovies = 0;
  for (const id of movieIds) {
    const response = await tmdbRequest(`/movie/${id}`, token, apiKey);
    if (!response.ok) continue;
    const item = (await response.json()) as TmdbMovie;
    const existing = await db.collection<Movie>("movies").findOne({ tmdbId: id });
    const genres = item.genres?.map((genre) => slugify(genre.name)) ?? [];
    const originCountries = item.production_countries?.map((country) => country.iso_3166_1) ?? existing?.originCountries ?? [];
    const movie: Movie = {
      id: existing?.id ?? `tmdb-movie-${item.id}`, publicId: existing?.publicId ?? createPublicId("movie"), slug: slugify(item.title), title: item.title,
      overview: item.overview, status: (item.status === "Planned" || item.status === "In Production" || item.status === "Post Production") ? "upcoming" : "released" as MovieStatus,
      releaseDate: item.release_date || undefined, studio: item.production_companies?.[0]?.name, genres,
      posterUrl: item.poster_path ? `https://image.tmdb.org/t/p/w500${item.poster_path}` : undefined,
      backdropUrl: item.backdrop_path ? `https://image.tmdb.org/t/p/original${item.backdrop_path}` : undefined,
      rating: item.vote_average, runtimeMinutes: item.runtime, language: item.original_language, originCountries,
      productionCountries: item.production_countries?.map((country) => country.iso_3166_1) ?? existing?.productionCountries,
      productionCompanies: item.production_companies?.map((company) => company.name) ?? existing?.productionCompanies,
      spokenLanguages: item.spoken_languages?.map((language) => language.iso_639_1 || language.english_name || language.name).filter(Boolean) as string[] | undefined,
      industryTags: [...new Set([...(existing?.industryTags ?? []), ...deriveIndustryTags("movie", originCountries, item.original_language, genres)])], tmdbId: item.id,
    };
    await db.collection<Movie>("movies").replaceOne({ tmdbId: id }, movie, { upsert: true });
    syncedMovies += 1;
  }
  await ensureAppIndexes();
  return { requested: seriesIds.length + movieIds.length, synced: syncedSeries + syncedMovies, series: syncedSeries, movies: syncedMovies };
}
