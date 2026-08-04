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

import type {
  CastMember,
  Credit,
  CrewMember,
  Episode,
  FilmographyEntry,
  Genre,
  ListSeriesParams,
  Paginated,
  Person,
  SearchResults,
  Season,
  Series,
} from "./types";

import creditsJson from "./mock/fixtures/credits.json";
import episodesJson from "./mock/fixtures/episodes.json";
import peopleJson from "./mock/fixtures/people.json";
import seasonsJson from "./mock/fixtures/seasons.json";
import seriesJson from "./mock/fixtures/series.json";

const allSeries = seriesJson as Series[];
const allSeasons = seasonsJson as Season[];
const allEpisodes = episodesJson as Episode[];
const allPeople = peopleJson as Person[];
const allCredits = creditsJson as Credit[];

const seriesBySlug = new Map(allSeries.map((s) => [s.slug, s]));
const peopleBySlug = new Map(allPeople.map((p) => [p.slug, p]));
const personById = new Map(allPeople.map((p) => [p.id, p]));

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
  const slugs = new Set(allSeries.flatMap((s) => s.genres));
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
  return allSeries
    .filter((s) => s.backdropUrl && s.rating)
    .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))
    .slice(0, 6);
}

export async function getRecentSeries(limit = 12): Promise<Series[]> {
  "use cache";
  cacheLife("days");
  cacheTag("series");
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
  const { genre, status, sort = "popular", page = 1, pageSize = 18 } = params;

  let items = allSeries.filter(
    (s) =>
      (!genre || s.genres.includes(genre)) && (!status || s.status === status),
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
  return seriesBySlug.get(slug) ?? null;
}

export async function getRelatedSeries(
  seriesId: string,
  limit = 6,
): Promise<Series[]> {
  "use cache";
  cacheLife("days");
  cacheTag("series");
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

/* ---------- Seasons & episodes ---------- */

export async function getSeasons(seriesId: string): Promise<Season[]> {
  "use cache";
  cacheLife("days");
  cacheTag(`series:${seriesId}`);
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

export async function getPersonBySlug(slug: string): Promise<Person | null> {
  "use cache";
  cacheLife("days");
  cacheTag("people", `person:${slug}`);
  return peopleBySlug.get(slug) ?? null;
}

export async function getFilmography(
  personId: string,
): Promise<FilmographyEntry[]> {
  "use cache";
  cacheLife("days");
  cacheTag(`person:${personId}`, "credits");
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

/* ---------- Search ---------- */

export async function searchAll(query: string): Promise<SearchResults> {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return { series: [], people: [] };
  return {
    series: allSeries
      .filter((s) => s.title.toLowerCase().includes(q))
      .slice(0, 8),
    people: allPeople
      .filter((p) => p.name.toLowerCase().includes(q))
      .slice(0, 8),
  };
}

/* ---------- Enumeration (generateStaticParams & sitemap) ---------- */

export async function getAllSeriesSlugs(): Promise<string[]> {
  return allSeries.map((s) => s.slug);
}

export async function getAllPersonSlugs(): Promise<string[]> {
  return allPeople.map((p) => p.slug);
}

export async function getAllSeasonParams(): Promise<
  { slug: string; season: string }[]
> {
  return allSeasons.map((s) => ({
    slug: s.seriesId,
    season: String(s.number),
  }));
}

export async function getAllEpisodeParams(): Promise<
  { slug: string; season: string; episode: string }[]
> {
  return allEpisodes.map((e) => ({
    slug: e.seriesId,
    season: String(e.seasonNumber),
    episode: String(e.number),
  }));
}
