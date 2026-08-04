/**
 * The data layer for tvinfo.space — the ONLY module pages and components may
 * import data from.
 *
 * Current implementation reads JSON fixtures generated from the TVmaze API
 * (scripts/generate-fixtures.mjs). In the backend phase, these functions are
 * reimplemented over MongoDB with identical signatures; the `use cache` +
 * `cacheTag` calls below are already the caching contract that swap will keep,
 * so `revalidateTag("series")` etc. will invalidate exactly what you expect.
 */
import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { isDatabaseConfigured } from "@/lib/db";
import { legacyPublicId } from "@/lib/public-id";
import * as mongo from "./mongo";

import type {
  CastMember,
  CatalogClassificationOptions,
  PlatformContentGroup,
  ResolvedCuratedCollection,
  Credit,
  CrewMember,
  Episode,
  FilmographyEntry,
  Genre,
  ListPeopleParams,
  ListMoviesParams,
  ListSeriesParams,
  Movie,
  Paginated,
  Person,
  PersonListItem,
  PeopleFilterOptions,
  SearchResults,
  Season,
  Series,
  TrendingContentItem,
  UpcomingReleaseItem,
} from "./types";
import { filterPeople } from "./people-query";

import creditsJson from "./mock/fixtures/credits.json";
import episodesJson from "./mock/fixtures/episodes.json";
import peopleJson from "./mock/fixtures/people.json";
import seasonsJson from "./mock/fixtures/seasons.json";
import seriesJson from "./mock/fixtures/series.json";

const allSeries = (seriesJson as Series[]).map((series) => ({
  ...series,
  publicId: series.publicId ?? legacyPublicId("series", series.id),
}));
const allSeasons = seasonsJson as Season[];
const allEpisodes = episodesJson as Episode[];
const allPeople = (peopleJson as Person[]).map((person) => ({
  ...person,
  publicId: person.publicId ?? legacyPublicId("person", person.id),
}));
const allCredits = creditsJson as Credit[];
const allMovies: Movie[] = [];

const seriesBySlug = new Map(allSeries.map((s) => [s.slug, s]));
const seriesByPublicId = new Map(allSeries.map((s) => [s.publicId, s]));
const peopleBySlug = new Map(allPeople.map((p) => [p.slug, p]));
const peopleByPublicId = new Map(allPeople.map((p) => [p.publicId, p]));
const personById = new Map(allPeople.map((p) => [p.id, p]));
const moviesBySlug = new Map(allMovies.map((movie) => [movie.slug, movie]));
const moviesByPublicId = new Map(
  allMovies.map((movie) => [movie.publicId, movie]),
);

const byAirOrder = (a: Episode, b: Episode) =>
  a.seasonNumber - b.seasonNumber || a.number - b.number;

const CREW_JOB_ORDER = ["Creator", "Developer", "Showrunner", "Executive Producer"];

/* ---------- Genres ---------- */

function genreName(slug: string): string {
  return slug
    .split("-")
    .map((w) => w[0]?.toUpperCase() + w.slice(1))
    .join(" ");
}

export async function listGenres(): Promise<Genre[]> {
  "use cache";
  cacheLife("days");
  cacheTag("genres");
  if (isDatabaseConfigured()) return mongo.listGenres();
  const slugs = new Set([
    ...allSeries.flatMap((s) => s.genres),
    ...allMovies.flatMap((movie) => movie.genres),
  ]);
  return [...slugs]
    .sort()
    .map((slug) => ({ slug, name: genreName(slug) }));
}

export async function getGenre(slug: string): Promise<Genre | null> {
  const genres = await listGenres();
  return genres.find((g) => g.slug === slug) ?? null;
}

/* ---------- Series ---------- */

export async function getFeaturedSeries(): Promise<Series[]> {
  "use cache";
  cacheLife("days");
  cacheTag("series");
  if (isDatabaseConfigured()) return mongo.getFeaturedSeries();
  return allSeries
    .filter((s) => s.backdropUrl && s.rating)
    .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))
    .slice(0, 6);
}

export async function getTrendingContent(
  limit = 18,
): Promise<TrendingContentItem[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("trending", "analytics");
  if (isDatabaseConfigured()) return mongo.getTrendingContent(limit);
  return [
    ...allSeries.slice(0, 6).map((series) => ({
      entityType: "series" as const,
      id: series.id,
      publicId: series.publicId,
      slug: series.slug,
      title: series.title,
      imageUrl: series.posterUrl,
      subtitle: series.network,
      views: 0,
      likes: 0,
      score: series.rating ?? 0,
    })),
    ...allPeople.slice(0, 6).map((person) => ({
      entityType: "person" as const,
      id: person.id,
      publicId: person.publicId,
      slug: person.slug,
      title: person.name,
      imageUrl: person.photoUrl,
      subtitle: person.country,
      views: 0,
      likes: 0,
      score: 0,
    })),
  ].slice(0, limit);
}

export async function getPopularMovies(limit = 12): Promise<TrendingContentItem[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("movies", "analytics");
  if (isDatabaseConfigured()) return mongo.getPopularMovies(limit);
  return allMovies.slice(0, limit).map((movie) => ({ entityType: "movie", id: movie.id, publicId: movie.publicId, slug: movie.slug, title: movie.title, imageUrl: movie.posterUrl, subtitle: movie.studio, views: 0, likes: 0, score: movie.rating ?? 0 }));
}

export async function getUpcomingReleases(limit = 12): Promise<UpcomingReleaseItem[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("series", "movies");
  if (isDatabaseConfigured()) return mongo.getUpcomingReleases(limit);
  const today = new Date().toISOString().slice(0, 10);
  return [
    ...allSeries.filter((item) => item.status === "upcoming" || (item.firstAirDate ?? "") >= today).map((item) => ({ entityType: "series" as const, id: item.id, publicId: item.publicId, slug: item.slug, title: item.title, imageUrl: item.posterUrl, subtitle: item.network, releaseDate: item.firstAirDate, views: 0, likes: 0, score: 0 })),
    ...allMovies.filter((item) => item.status === "upcoming" || (item.releaseDate ?? "") >= today).map((item) => ({ entityType: "movie" as const, id: item.id, publicId: item.publicId, slug: item.slug, title: item.title, imageUrl: item.posterUrl, subtitle: item.studio, releaseDate: item.releaseDate, views: 0, likes: 0, score: 0 })),
  ].sort((a, b) => (a.releaseDate ?? "9999").localeCompare(b.releaseDate ?? "9999")).slice(0, limit);
}

export async function getPopularPlatforms(limit = 8): Promise<PlatformContentGroup[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("series", "movies", "analytics");
  if (isDatabaseConfigured()) return mongo.getPopularPlatforms(limit);
  return [];
}

export async function getHomepageCollections(): Promise<ResolvedCuratedCollection[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("homepage-collections", "series", "movies", "people");
  if (isDatabaseConfigured()) return mongo.getHomepageCollections();
  return [];
}

export async function getRecentSeries(limit = 12): Promise<Series[]> {
  "use cache";
  cacheLife("days");
  cacheTag("series");
  if (isDatabaseConfigured()) return mongo.getRecentSeries(limit);
  return [...allSeries]
    .sort((a, b) => (b.firstAirDate ?? "").localeCompare(a.firstAirDate ?? ""))
    .slice(0, limit);
}

export async function listSeries(
  params: ListSeriesParams = {},
): Promise<Paginated<Series>> {
  "use cache";
  cacheLife("days");
  cacheTag("series");
  if (isDatabaseConfigured()) return mongo.listSeries(params);
  const { genre, status, originCountry, language, industry, sort = "popular", page = 1, pageSize = 18 } = params;

  let items = allSeries.filter(
    (s) =>
      (!genre || s.genres.includes(genre)) && (!status || s.status === status) &&
      (!originCountry || s.originCountries?.includes(originCountry)) &&
      (!language || s.language === language || s.spokenLanguages?.includes(language)) &&
      (!industry || s.industryTags?.includes(industry)),
  );

  switch (sort) {
    case "title":
      items = items.sort((a, b) => a.title.localeCompare(b.title));
      break;
    case "newest":
      items = items.sort((a, b) =>
        (b.firstAirDate ?? "").localeCompare(a.firstAirDate ?? ""),
      );
      break;
    case "rating":
    case "popular":
    default:
      items = items.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
      break;
  }

  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  return {
    items: items.slice((safePage - 1) * pageSize, safePage * pageSize),
    total,
    page: safePage,
    pageSize,
    totalPages,
  };
}

export async function getSeriesBySlug(slug: string): Promise<Series | null> {
  "use cache";
  cacheLife("days");
  cacheTag("series", `series:${slug}`);
  if (isDatabaseConfigured()) return mongo.getSeriesBySlug(slug);
  return seriesBySlug.get(slug) ?? null;
}

export async function getSeriesByPublicId(
  publicId: string,
): Promise<Series | null> {
  "use cache";
  cacheLife("days");
  cacheTag("series", `series:${publicId}`);
  if (isDatabaseConfigured()) return mongo.getSeriesByPublicId(publicId);
  return seriesByPublicId.get(publicId) ?? null;
}

export async function getRelatedSeries(
  seriesId: string,
  limit = 6,
): Promise<Series[]> {
  "use cache";
  cacheLife("days");
  cacheTag("series");
  if (isDatabaseConfigured()) return mongo.getRelatedSeries(seriesId, limit);
  const base = seriesBySlug.get(seriesId);
  if (!base) return [];
  return allSeries
    .filter((s) => s.id !== seriesId)
    .map((s) => ({
      series: s,
      overlap: s.genres.filter((g) => base.genres.includes(g)).length,
    }))
    .filter((x) => x.overlap > 0)
    .sort(
      (a, b) =>
        b.overlap - a.overlap ||
        (b.series.rating ?? 0) - (a.series.rating ?? 0),
    )
    .slice(0, limit)
    .map((x) => x.series);
}

/* ---------- Movies ---------- */

export async function listMovies(
  params: ListMoviesParams = {},
): Promise<Paginated<Movie>> {
  "use cache";
  cacheLife("days");
  cacheTag("movies");
  if (isDatabaseConfigured()) return mongo.listMovies(params);
  const { page = 1, pageSize = 18 } = params;
  const items = allMovies.filter((movie) =>
    (!params.originCountry || movie.originCountries?.includes(params.originCountry)) &&
    (!params.language || movie.language === params.language || movie.spokenLanguages?.includes(params.language)) &&
    (!params.industry || movie.industryTags?.includes(params.industry)),
  ).sort((a, b) =>
    (b.releaseDate ?? "").localeCompare(a.releaseDate ?? ""),
  );
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  return {
    items: items.slice((safePage - 1) * pageSize, safePage * pageSize),
    total,
    page: safePage,
    pageSize,
    totalPages,
  };
}

export async function getCatalogClassificationOptions(type: "series" | "movie"): Promise<CatalogClassificationOptions> {
  "use cache";
  cacheLife("days");
  cacheTag(type === "series" ? "series" : "movies");
  if (isDatabaseConfigured()) return mongo.getCatalogClassificationOptions(type);
  const items = type === "series" ? allSeries : allMovies;
  return {
    countries: [...new Set(items.flatMap((item) => item.originCountries ?? []))].sort(),
    languages: [...new Set(items.flatMap((item) => [item.language, ...(item.spokenLanguages ?? [])].filter(Boolean) as string[]))].sort(),
    industries: [...new Set(items.flatMap((item) => item.industryTags ?? []))].sort(),
  };
}

export async function getMovieBySlug(slug: string): Promise<Movie | null> {
  "use cache";
  cacheLife("days");
  cacheTag("movies", `movie:${slug}`);
  if (isDatabaseConfigured()) return mongo.getMovieBySlug(slug);
  return moviesBySlug.get(slug) ?? null;
}

export async function getMovieByPublicId(
  publicId: string,
): Promise<Movie | null> {
  "use cache";
  cacheLife("days");
  cacheTag("movies", `movie:${publicId}`);
  if (isDatabaseConfigured()) return mongo.getMovieByPublicId(publicId);
  return moviesByPublicId.get(publicId) ?? null;
}

/* ---------- Seasons & episodes ---------- */

export async function getSeasons(seriesId: string): Promise<Season[]> {
  "use cache";
  cacheLife("days");
  cacheTag(`series:${seriesId}`);
  if (isDatabaseConfigured()) return mongo.getSeasons(seriesId);
  return allSeasons
    .filter((s) => s.seriesId === seriesId)
    .sort((a, b) => a.number - b.number);
}

export async function getSeasonWithEpisodes(
  seriesSlug: string,
  seasonNumber: number,
): Promise<{ season: Season; episodes: Episode[] } | null> {
  "use cache";
  cacheLife("days");
  cacheTag(`series:${seriesSlug}`);
  if (isDatabaseConfigured())
    return mongo.getSeasonWithEpisodes(seriesSlug, seasonNumber);
  const season = allSeasons.find(
    (s) => s.seriesId === seriesSlug && s.number === seasonNumber,
  );
  if (!season) return null;
  const episodes = allEpisodes
    .filter(
      (e) => e.seriesId === seriesSlug && e.seasonNumber === seasonNumber,
    )
    .sort((a, b) => a.number - b.number);
  return { season, episodes };
}

export async function getEpisode(
  seriesSlug: string,
  seasonNumber: number,
  episodeNumber: number,
): Promise<{ episode: Episode; prev: Episode | null; next: Episode | null } | null> {
  "use cache";
  cacheLife("days");
  cacheTag(`series:${seriesSlug}`);
  if (isDatabaseConfigured())
    return mongo.getEpisode(seriesSlug, seasonNumber, episodeNumber);
  const ordered = allEpisodes
    .filter((e) => e.seriesId === seriesSlug)
    .sort(byAirOrder);
  const idx = ordered.findIndex(
    (e) => e.seasonNumber === seasonNumber && e.number === episodeNumber,
  );
  if (idx === -1) return null;
  return {
    episode: ordered[idx],
    prev: ordered[idx - 1] ?? null,
    next: ordered[idx + 1] ?? null,
  };
}

/* ---------- Credits (the person ↔ series mapping) ---------- */

export async function getSeriesCredits(
  seriesId: string,
): Promise<{ cast: CastMember[]; crew: CrewMember[] }> {
  "use cache";
  cacheLife("days");
  cacheTag(`series:${seriesId}`, "credits");
  if (isDatabaseConfigured()) return mongo.getSeriesCredits(seriesId);
  const forSeries = allCredits.filter((c) => c.seriesId === seriesId);
  const withPerson = <T extends Credit>(c: T) => ({
    ...c,
    person: personById.get(c.personId)!,
  });
  const cast = forSeries
    .filter((c) => c.kind === "cast")
    .sort((a, b) => (a.billingOrder ?? 99) - (b.billingOrder ?? 99))
    .map(withPerson);
  const crew = forSeries
    .filter((c) => c.kind === "crew")
    .sort(
      (a, b) =>
        CREW_JOB_ORDER.indexOf(a.job ?? "") - CREW_JOB_ORDER.indexOf(b.job ?? ""),
    )
    .map(withPerson);
  return { cast, crew };
}

/* ---------- People ---------- */

export async function listPeople(
  params: ListPeopleParams = {},
): Promise<Paginated<PersonListItem>> {
  "use cache";
  cacheLife("days");
  cacheTag("people", "credits");
  if (isDatabaseConfigured()) return mongo.listPeople(params);
  return filterPeople(allPeople, allCredits, params);
}

export async function getPeopleFilterOptions(): Promise<PeopleFilterOptions> {
  "use cache";
  cacheLife("days");
  cacheTag("people", "series");
  if (isDatabaseConfigured()) return mongo.getPeopleFilterOptions();
  return {
    countries: [...new Set(allPeople.flatMap((person) => person.country ?? []))].sort(),
    genders: [...new Set(allPeople.flatMap((person) => person.gender ?? []))].sort(),
    series: allSeries
      .map(({ id, title }) => ({ id, title }))
      .sort((a, b) => a.title.localeCompare(b.title)),
  };
}

export async function getPersonBySlug(slug: string): Promise<Person | null> {
  "use cache";
  cacheLife("days");
  cacheTag("people", `person:${slug}`);
  if (isDatabaseConfigured()) return mongo.getPersonBySlug(slug);
  return peopleBySlug.get(slug) ?? null;
}

export async function getPersonByPublicId(
  publicId: string,
): Promise<Person | null> {
  "use cache";
  cacheLife("days");
  cacheTag("people", `person:${publicId}`);
  if (isDatabaseConfigured()) return mongo.getPersonByPublicId(publicId);
  return peopleByPublicId.get(publicId) ?? null;
}

export async function getFilmography(
  personId: string,
): Promise<FilmographyEntry[]> {
  "use cache";
  cacheLife("days");
  cacheTag(`person:${personId}`, "credits");
  if (isDatabaseConfigured()) return mongo.getFilmography(personId);
  return allCredits
    .filter((c) => c.personId === personId)
    .map((c) => ({ ...c, series: seriesBySlug.get(c.seriesId)! }))
    .sort((a, b) =>
      (b.series.firstAirDate ?? "").localeCompare(a.series.firstAirDate ?? ""),
    );
}

/**
 * People ranked by how many distinct series they're credited in — puts the
 * cross-series mapping (the product's core claim) front and center.
 */
export async function getNotablePeople(
  limit = 12,
): Promise<{ person: Person; seriesCount: number }[]> {
  "use cache";
  cacheLife("days");
  cacheTag("people", "credits");
  if (isDatabaseConfigured()) return mongo.getNotablePeople(limit);
  const seriesCount = new Map<string, Set<string>>();
  for (const c of allCredits) {
    if (!seriesCount.has(c.personId)) seriesCount.set(c.personId, new Set());
    seriesCount.get(c.personId)!.add(c.seriesId);
  }
  return [...allPeople]
    .filter((p) => p.photoUrl)
    .sort(
      (a, b) =>
        (seriesCount.get(b.id)?.size ?? 0) - (seriesCount.get(a.id)?.size ?? 0) ||
        a.name.localeCompare(b.name),
    )
    .slice(0, limit)
    .map((person) => ({
      person,
      seriesCount: seriesCount.get(person.id)?.size ?? 0,
    }));
}

/** Highest-rated episodes of a series — a detail layer most sites bury. */
export async function getTopEpisodes(
  seriesId: string,
  limit = 5,
): Promise<Episode[]> {
  "use cache";
  cacheLife("days");
  cacheTag(`series:${seriesId}`);
  if (isDatabaseConfigured()) return mongo.getTopEpisodes(seriesId, limit);
  return allEpisodes
    .filter((e) => e.seriesId === seriesId && e.rating)
    .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))
    .slice(0, limit);
}

/**
 * People who share series credits with this person, ranked by how many
 * series they've worked on together — computed from the credits join.
 */
export async function getFrequentCollaborators(
  personId: string,
  limit = 6,
): Promise<{ person: Person; sharedSeries: Series[] }[]> {
  "use cache";
  cacheLife("days");
  cacheTag("credits", "people");
  if (isDatabaseConfigured())
    return mongo.getFrequentCollaborators(personId, limit);
  const ownSeries = new Set(
    allCredits.filter((c) => c.personId === personId).map((c) => c.seriesId),
  );
  const shared = new Map<string, Set<string>>();
  for (const c of allCredits) {
    if (c.personId === personId || !ownSeries.has(c.seriesId)) continue;
    if (!shared.has(c.personId)) shared.set(c.personId, new Set());
    shared.get(c.personId)!.add(c.seriesId);
  }
  return [...shared.entries()]
    .map(([pid, seriesIds]) => ({
      person: personById.get(pid)!,
      sharedSeries: [...seriesIds]
        .map((id) => seriesBySlug.get(id)!)
        .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0)),
    }))
    .sort(
      (a, b) =>
        b.sharedSeries.length - a.sharedSeries.length ||
        (b.person.photoUrl ? 1 : 0) - (a.person.photoUrl ? 1 : 0) ||
        a.person.name.localeCompare(b.person.name),
    )
    .slice(0, limit);
}

/* ---------- Catalog stats ---------- */

export async function getStats(): Promise<{
  series: number;
  seasons: number;
  episodes: number;
  people: number;
  credits: number;
}> {
  "use cache";
  cacheLife("days");
  cacheTag("series", "people", "credits");
  if (isDatabaseConfigured()) return mongo.getStats();
  return {
    series: allSeries.length,
    seasons: allSeasons.length,
    episodes: allEpisodes.length,
    people: allPeople.length,
    credits: allCredits.length,
  };
}

/* ---------- Search ---------- */

export async function searchAll(query: string): Promise<SearchResults> {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return { series: [], people: [], movies: [] };
  if (isDatabaseConfigured()) return mongo.searchAll(q);
  const score = (values: (string | undefined)[]) => {
    const normalized = values.filter(Boolean).join(" ").toLowerCase();
    if (values[0]?.toLowerCase() === q) return 100;
    if (values[0]?.toLowerCase().startsWith(q)) return 50;
    return normalized.includes(q) ? 10 : 0;
  };
  const movies = allMovies
    .map((movie) => ({
      movie,
      score: score([movie.title, movie.overview, movie.studio, ...movie.genres]),
    }))
    .filter((result) => result.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 8)
    .map((result) => result.movie);
  return {
    series: allSeries
      .map((series) => ({
        series,
        score: score([
          series.title,
          series.overview,
          series.network,
          ...series.genres,
        ]),
      }))
      .filter((result) => result.score > 0)
      .sort(
        (a, b) =>
          b.score - a.score ||
          (b.series.rating ?? 0) - (a.series.rating ?? 0),
      )
      .slice(0, 8)
      .map((result) => result.series),
    people: allPeople
      .map((person) => ({
        person,
        score: score([person.name, person.country, person.gender]),
      }))
      .filter((result) => result.score > 0)
      .sort(
        (a, b) =>
          b.score - a.score || a.person.name.localeCompare(b.person.name),
      )
      .slice(0, 8)
      .map((result) => result.person),
    movies,
  };
}

/* ---------- Enumeration (generateStaticParams & sitemap) ---------- */

export async function getAllSeriesSlugs(): Promise<string[]> {
  const slugs = isDatabaseConfigured()
    ? await mongo.getAllSeriesSlugs()
    : allSeries.map((s) => s.slug);
  return slugs.length ? slugs : ["catalog-sample"];
}

export async function getAllSeriesParams(): Promise<
  { slug: string; publicId: string }[]
> {
  const params = isDatabaseConfigured()
    ? await mongo.getAllSeriesParams()
    : allSeries.map(({ slug, publicId }) => ({ slug, publicId }));
  return params.length
    ? params
    : [{ slug: "catalog-sample", publicId: "ser_catalogsample" }];
}

export async function getAllPersonSlugs(): Promise<string[]> {
  const slugs = isDatabaseConfigured()
    ? await mongo.getAllPersonSlugs()
    : allPeople.map((p) => p.slug);
  return slugs.length ? slugs : ["catalog-sample"];
}

export async function getAllPersonParams(): Promise<
  { slug: string; publicId: string }[]
> {
  const params = isDatabaseConfigured()
    ? await mongo.getAllPersonParams()
    : allPeople.map(({ slug, publicId }) => ({ slug, publicId }));
  return params.length
    ? params
    : [{ slug: "catalog-sample", publicId: "per_catalogsample" }];
}

export async function getAllMovieParams(): Promise<
  { slug: string; publicId: string }[]
> {
  const params = isDatabaseConfigured()
    ? await mongo.getAllMovieParams()
    : allMovies.map(({ slug, publicId }) => ({ slug, publicId }));
  return params.length
    ? params
    : [{ slug: "catalog-sample", publicId: "mov_catalogsample" }];
}

export async function getAllSeasonParams(): Promise<
  { slug: string; publicId: string; season: string }[]
> {
  const params = isDatabaseConfigured()
    ? await mongo.getAllSeasonParams()
    : allSeasons.map((s) => ({
        slug: s.seriesId,
        publicId: seriesBySlug.get(s.seriesId)?.publicId ?? "",
        season: String(s.number),
      }));
  return params.length
    ? params
    : [
        {
          slug: "catalog-sample",
          publicId: "ser_catalogsample",
          season: "1",
        },
      ];
}

export async function getAllEpisodeParams(): Promise<
  { slug: string; publicId: string; season: string; episode: string }[]
> {
  const params = isDatabaseConfigured()
    ? await mongo.getAllEpisodeParams()
    : allEpisodes.map((e) => ({
        slug: e.seriesId,
        publicId: seriesBySlug.get(e.seriesId)?.publicId ?? "",
        season: String(e.seasonNumber),
        episode: String(e.number),
      }));
  return params.length
    ? params
    : [
        {
          slug: "catalog-sample",
          publicId: "ser_catalogsample",
          season: "1",
          episode: "1",
        },
      ];
}
