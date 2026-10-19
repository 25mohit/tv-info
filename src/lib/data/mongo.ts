import "server-only";

import type { Document, Filter, Sort } from "mongodb";

import { getDb } from "@/lib/db";
import type {
  CastMember,
  CatalogClassificationOptions,
  CuratedCollection,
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
  PlatformContentGroup,
  ResolvedCuratedCollection,
  SearchResults,
  Season,
  Series,
  TrendingContentItem,
  UpcomingReleaseItem,
} from "./types";
import { filterPeople } from "./people-query";

const clean = <T>(value: T & { _id?: unknown }): T => {
  const result = { ...value };
  delete result._id;
  return result;
};
const cleanMany = <T>(values: (T & { _id?: unknown })[]) => values.map(clean<T>);

export async function listGenres(): Promise<Genre[]> {
  const db = await getDb();
  const [seriesGenres, movieGenres] = await Promise.all([
    db.collection<Series>("series").distinct("genres"),
    db.collection<Movie>("movies").distinct("genres"),
  ]);
  const genres = [...new Set([...seriesGenres, ...movieGenres])];
  return genres.sort().map((slug) => ({
    slug,
    name: slug.split("-").map((word) => word[0]?.toUpperCase() + word.slice(1)).join(" "),
  }));
}

export async function getFeaturedSeries(): Promise<Series[]> {
  const db = await getDb();
  return cleanMany(
    await db.collection<Series>("series").find({ backdropUrl: { $exists: true }, rating: { $gt: 0 } }).sort({ rating: -1 }).limit(6).toArray(),
  );
}

export async function getTrendingContent(limit: number): Promise<TrendingContentItem[]> {
  const db = await getDb();
  const start = new Date();
  start.setUTCDate(start.getUTCDate() - 6);
  const startDay = start.toISOString().slice(0, 10);
  const [viewRows, likeRows] = await Promise.all([
    db.collection("pageViews").aggregate<{ _id: { entityType: "series" | "movie" | "person"; entityId: string }; count: number }>([
      { $match: { day: { $gte: startDay } } },
      { $group: { _id: { entityType: "$entityType", entityId: "$entityId" }, count: { $sum: 1 } } },
    ]).toArray(),
    db.collection("likes").aggregate<{ _id: { entityType: "series" | "movie" | "person"; entityId: string }; count: number }>([
      { $match: { createdAt: { $gte: start } } },
      { $group: { _id: { entityType: "$entityType", entityId: "$entityId" }, count: { $sum: 1 } } },
    ]).toArray(),
  ]);
  const metrics = new Map<string, { views: number; likes: number }>();
  for (const row of viewRows) metrics.set(`${row._id.entityType}:${row._id.entityId}`, { views: row.count, likes: 0 });
  for (const row of likeRows) {
    const key = `${row._id.entityType}:${row._id.entityId}`;
    const current = metrics.get(key) ?? { views: 0, likes: 0 };
    current.likes = row.count;
    metrics.set(key, current);
  }
  const rankedKeys = [...metrics.entries()]
    .sort(([, a], [, b]) => (b.views + b.likes * 3) - (a.views + a.likes * 3))
    .slice(0, Math.max(limit, 30));
  const idsByType = { series: [] as string[], movie: [] as string[], person: [] as string[] };
  for (const [key] of rankedKeys) {
    const [type, id] = key.split(":", 2) as [keyof typeof idsByType, string];
    if (idsByType[type]) idsByType[type].push(id);
  }
  const [rankedSeries, rankedMovies, rankedPeople, fallbackSeries, fallbackMovies, fallbackPeople] = await Promise.all([
    db.collection<Series>("series").find({ id: { $in: idsByType.series } }).toArray(),
    db.collection<Movie>("movies").find({ id: { $in: idsByType.movie } }).toArray(),
    db.collection<Person>("people").find({ id: { $in: idsByType.person } }).toArray(),
    db.collection<Series>("series").find().sort({ rating: -1 }).limit(6).toArray(),
    db.collection<Movie>("movies").find().sort({ rating: -1, releaseDate: -1 }).limit(6).toArray(),
    db.collection<Person>("people").find({ photoUrl: { $exists: true } }).sort({ name: 1 }).limit(6).toArray(),
  ]);
  const display = new Map<string, TrendingContentItem>();
  const addSeries = (series: Series, fallback = false) => {
    const metric = metrics.get(`series:${series.id}`) ?? { views: 0, likes: 0 };
    display.set(`series:${series.id}`, { entityType: "series", id: series.id, publicId: series.publicId, slug: series.slug, title: series.title, imageUrl: series.posterUrl, subtitle: [series.firstAirDate?.slice(0, 4), series.network].filter(Boolean).join(" · "), ...metric, score: fallback ? series.rating ?? 0 : metric.views + metric.likes * 3 });
  };
  const addMovie = (movie: Movie, fallback = false) => {
    const metric = metrics.get(`movie:${movie.id}`) ?? { views: 0, likes: 0 };
    display.set(`movie:${movie.id}`, { entityType: "movie", id: movie.id, publicId: movie.publicId, slug: movie.slug, title: movie.title, imageUrl: movie.posterUrl, subtitle: [movie.releaseDate?.slice(0, 4), movie.studio].filter(Boolean).join(" · "), ...metric, score: fallback ? movie.rating ?? 0 : metric.views + metric.likes * 3 });
  };
  const addPerson = (person: Person) => {
    const metric = metrics.get(`person:${person.id}`) ?? { views: 0, likes: 0 };
    display.set(`person:${person.id}`, { entityType: "person", id: person.id, publicId: person.publicId, slug: person.slug, title: person.name, imageUrl: person.photoUrl, subtitle: person.country, ...metric, score: metric.views + metric.likes * 3 });
  };
  rankedSeries.forEach((item) => addSeries(clean(item)));
  rankedMovies.forEach((item) => addMovie(clean(item)));
  rankedPeople.forEach((item) => addPerson(clean(item)));
  const ranked = rankedKeys.flatMap(([key]) => display.get(key) ?? []);
  const seen = new Set(ranked.map((item) => `${item.entityType}:${item.id}`));
  const fallbacks: TrendingContentItem[] = [];
  for (const item of fallbackSeries) { const value = clean(item); addSeries(value, true); const result = display.get(`series:${value.id}`)!; if (!seen.has(`series:${value.id}`)) fallbacks.push(result); }
  for (const item of fallbackMovies) { const value = clean(item); addMovie(value, true); const result = display.get(`movie:${value.id}`)!; if (!seen.has(`movie:${value.id}`)) fallbacks.push(result); }
  for (const item of fallbackPeople) { const value = clean(item); addPerson(value); const result = display.get(`person:${value.id}`)!; if (!seen.has(`person:${value.id}`)) fallbacks.push(result); }
  return [...ranked, ...fallbacks].slice(0, limit);
}

async function engagementByType(entityType: "series" | "movie" | "person") {
  const db = await getDb();
  const [views, likes] = await Promise.all([
    db.collection("pageViews").aggregate<{ _id: string; count: number }>([
      { $match: { entityType } },
      { $group: { _id: "$entityId", count: { $sum: 1 } } },
    ]).toArray(),
    db.collection("likes").aggregate<{ _id: string; count: number }>([
      { $match: { entityType } },
      { $group: { _id: "$entityId", count: { $sum: 1 } } },
    ]).toArray(),
  ]);
  const result = new Map<string, { views: number; likes: number }>();
  for (const row of views) result.set(row._id, { views: row.count, likes: 0 });
  for (const row of likes) {
    const current = result.get(row._id) ?? { views: 0, likes: 0 };
    current.likes = row.count;
    result.set(row._id, current);
  }
  return result;
}

export async function getPopularMovies(limit: number): Promise<TrendingContentItem[]> {
  const db = await getDb();
  const metrics = await engagementByType("movie");
  const movies = cleanMany(await db.collection<Movie>("movies").find().toArray());
  return movies.map((movie) => {
    const metric = metrics.get(movie.id) ?? { views: 0, likes: 0 };
    return { entityType: "movie" as const, id: movie.id, publicId: movie.publicId, slug: movie.slug, title: movie.title, imageUrl: movie.posterUrl, subtitle: [movie.releaseDate?.slice(0, 4), movie.studio].filter(Boolean).join(" · "), ...metric, score: metric.views + metric.likes * 3 + (movie.rating ?? 0) / 10 };
  }).sort((a, b) => b.score - a.score).slice(0, limit);
}

export async function getUpcomingReleases(limit: number): Promise<UpcomingReleaseItem[]> {
  const db = await getDb();
  const today = new Date().toISOString().slice(0, 10);
  const [series, movies] = await Promise.all([
    db.collection<Series>("series").find({ $or: [{ status: "upcoming" }, { firstAirDate: { $gte: today } }] }).sort({ firstAirDate: 1 }).limit(limit).toArray(),
    db.collection<Movie>("movies").find({ $or: [{ status: "upcoming" }, { releaseDate: { $gte: today } }] }).sort({ releaseDate: 1 }).limit(limit).toArray(),
  ]);
  return [
    ...cleanMany(series).map((item) => ({ entityType: "series" as const, id: item.id, publicId: item.publicId, slug: item.slug, title: item.title, imageUrl: item.posterUrl, subtitle: item.network, releaseDate: item.firstAirDate, views: 0, likes: 0, score: 0 })),
    ...cleanMany(movies).map((item) => ({ entityType: "movie" as const, id: item.id, publicId: item.publicId, slug: item.slug, title: item.title, imageUrl: item.posterUrl, subtitle: item.studio, releaseDate: item.releaseDate, views: 0, likes: 0, score: 0 })),
  ].sort((a, b) => (a.releaseDate ?? "9999").localeCompare(b.releaseDate ?? "9999")).slice(0, limit);
}

export async function getPopularPlatforms(limit: number): Promise<PlatformContentGroup[]> {
  const db = await getDb();
  const [series, movies, seriesMetrics, movieMetrics] = await Promise.all([
    db.collection<Series>("series").find({ network: { $type: "string", $ne: "" } }).toArray(),
    db.collection<Movie>("movies").find({ studio: { $type: "string", $ne: "" } }).toArray(),
    engagementByType("series"),
    engagementByType("movie"),
  ]);
  const groups = new Map<string, PlatformContentGroup>();
  const add = (name: string | null | undefined, item: TrendingContentItem) => {
    const normalizedName = typeof name === "string" ? name.trim() : "";
    if (!normalizedName) return;
    const key = normalizedName.toLowerCase();
    const group = groups.get(key) ?? { name: normalizedName, slug: key.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""), catalogCount: 0, views: 0, likes: 0, items: [] };
    group.catalogCount += 1; group.views += item.views; group.likes += item.likes; group.items.push(item); groups.set(key, group);
  };
  for (const raw of series) { const item = clean(raw); const metric = seriesMetrics.get(item.id) ?? { views: 0, likes: 0 }; add(item.network, { entityType: "series", id: item.id, publicId: item.publicId, slug: item.slug, title: item.title, imageUrl: item.posterUrl, subtitle: item.firstAirDate?.slice(0, 4), ...metric, score: metric.views + metric.likes * 3 + (item.rating ?? 0) / 10 }); }
  for (const raw of movies) { const item = clean(raw); const metric = movieMetrics.get(item.id) ?? { views: 0, likes: 0 }; add(item.studio, { entityType: "movie", id: item.id, publicId: item.publicId, slug: item.slug, title: item.title, imageUrl: item.posterUrl, subtitle: item.releaseDate?.slice(0, 4), ...metric, score: metric.views + metric.likes * 3 + (item.rating ?? 0) / 10 }); }
  return [...groups.values()].map((group) => ({ ...group, items: group.items.sort((a, b) => b.score - a.score).slice(0, 8) })).sort((a, b) => (b.views + b.likes * 3 + b.catalogCount) - (a.views + a.likes * 3 + a.catalogCount)).slice(0, limit);
}

export async function getHomepageCollections(): Promise<ResolvedCuratedCollection[]> {
  const db = await getDb();
  const collections = cleanMany(await db.collection<CuratedCollection>("collections").find({ enabled: true }).sort({ order: 1, title: 1 }).toArray());
  if (!collections.length) return [];
  const ids = { series: new Set<string>(), movie: new Set<string>(), person: new Set<string>() };
  for (const collection of collections) for (const ref of collection.entityRefs) ids[ref.entityType].add(ref.entityId);
  const [series, movies, people] = await Promise.all([
    db.collection<Series>("series").find({ id: { $in: [...ids.series] } }).toArray(),
    db.collection<Movie>("movies").find({ id: { $in: [...ids.movie] } }).toArray(),
    db.collection<Person>("people").find({ id: { $in: [...ids.person] } }).toArray(),
  ]);
  const items = new Map<string, TrendingContentItem>();
  for (const raw of series) { const item = clean(raw); items.set(`series:${item.id}`, { entityType: "series", id: item.id, publicId: item.publicId, slug: item.slug, title: item.title, imageUrl: item.posterUrl, subtitle: item.network, views: 0, likes: 0, score: item.rating ?? 0 }); }
  for (const raw of movies) { const item = clean(raw); items.set(`movie:${item.id}`, { entityType: "movie", id: item.id, publicId: item.publicId, slug: item.slug, title: item.title, imageUrl: item.posterUrl, subtitle: item.studio, views: 0, likes: 0, score: item.rating ?? 0 }); }
  for (const raw of people) { const item = clean(raw); items.set(`person:${item.id}`, { entityType: "person", id: item.id, publicId: item.publicId, slug: item.slug, title: item.name, imageUrl: item.photoUrl, subtitle: item.country, views: 0, likes: 0, score: 0 }); }
  return collections.map(({ entityRefs, ...collection }) => ({ ...collection, items: entityRefs.flatMap((ref) => items.get(`${ref.entityType}:${ref.entityId}`) ?? []) })).filter((collection) => collection.items.length);
}

export async function getRecentSeries(limit: number): Promise<Series[]> {
  const db = await getDb();
  return cleanMany(await db.collection<Series>("series").find().sort({ firstAirDate: -1 }).limit(limit).toArray());
}

export async function listSeries(params: ListSeriesParams): Promise<Paginated<Series>> {
  const db = await getDb();
  const { genre, status, originCountry, language, industry, sort = "popular", page = 1, pageSize = 18 } = params;
  const filter: Filter<Series> = {};
  if (genre) filter.genres = genre;
  if (status) filter.status = status;
  if (originCountry) filter.originCountries = originCountry;
  if (industry) filter.industryTags = industry;
  if (language) filter.$or = [{ language }, { spokenLanguages: language }];
  const sortSpec: Sort = sort === "title" ? { title: 1 } : sort === "newest" ? { firstAirDate: -1 } : { rating: -1 };
  const collection = db.collection<Series>("series");
  const total = await collection.countDocuments(filter);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const items = cleanMany(
    await collection.find(filter).sort(sortSpec).skip((safePage - 1) * pageSize).limit(pageSize).toArray(),
  );
  return { items, total, page: safePage, pageSize, totalPages };
}

export async function getSeriesBySlug(slug: string): Promise<Series | null> {
  const db = await getDb();
  const value = await db.collection<Series>("series").findOne({ slug });
  return value ? clean(value) : null;
}

export async function getSeriesByPublicId(
  publicId: string,
): Promise<Series | null> {
  const db = await getDb();
  const value = await db.collection<Series>("series").findOne({ publicId });
  return value ? clean(value) : null;
}

export async function getRelatedSeries(seriesId: string, limit: number): Promise<Series[]> {
  const db = await getDb();
  const base = await db.collection<Series>("series").findOne({ id: seriesId });
  if (!base) return [];
  return cleanMany(
    await db.collection<Series>("series").find({ id: { $ne: seriesId }, genres: { $in: base.genres } }).sort({ rating: -1 }).limit(limit).toArray(),
  );
}

export async function listMovies(
  params: ListMoviesParams = {},
): Promise<Paginated<Movie>> {
  const db = await getDb();
  const filter: Filter<Movie> = {};
  if (params.originCountry) filter.originCountries = params.originCountry;
  if (params.industry) filter.industryTags = params.industry;
  if (params.language) filter.$or = [{ language: params.language }, { spokenLanguages: params.language }];
  const { page = 1, pageSize = 18 } = params;
  const collection = db.collection<Movie>("movies");
  const total = await collection.countDocuments(filter);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const items = cleanMany(
    await collection
      .find(filter)
      .sort({ releaseDate: -1, title: 1 })
      .skip((safePage - 1) * pageSize)
      .limit(pageSize)
      .toArray(),
  );
  return { items, total, page: safePage, pageSize, totalPages };
}

export async function getCatalogClassificationOptions(type: "series" | "movie"): Promise<CatalogClassificationOptions> {
  const db = await getDb();
  const collection = db.collection(type === "series" ? "series" : "movies");
  const [countries, originalLanguages, spokenLanguages, industries] = await Promise.all([
    collection.distinct("originCountries"), collection.distinct("language"), collection.distinct("spokenLanguages"), collection.distinct("industryTags"),
  ]);
  return { countries: countries.filter(Boolean).sort(), languages: [...new Set([...originalLanguages, ...spokenLanguages].filter(Boolean))].sort(), industries: industries.filter(Boolean).sort() } as CatalogClassificationOptions;
}

export async function getMovieBySlug(slug: string): Promise<Movie | null> {
  const db = await getDb();
  const value = await db.collection<Movie>("movies").findOne({ slug });
  return value ? clean(value) : null;
}

export async function getMovieByPublicId(publicId: string): Promise<Movie | null> {
  const db = await getDb();
  const value = await db.collection<Movie>("movies").findOne({ publicId });
  return value ? clean(value) : null;
}

export async function getSeasons(seriesId: string): Promise<Season[]> {
  const db = await getDb();
  return cleanMany(await db.collection<Season>("seasons").find({ seriesId }).sort({ number: 1 }).toArray());
}

export async function getSeasonWithEpisodes(seriesId: string, seasonNumber: number) {
  const db = await getDb();
  const season = await db.collection<Season>("seasons").findOne({ seriesId, number: seasonNumber });
  if (!season) return null;
  const episodes = await db.collection<Episode>("episodes").find({ seriesId, seasonNumber }).sort({ number: 1 }).toArray();
  return { season: clean(season), episodes: cleanMany(episodes) };
}

export async function getEpisode(seriesId: string, seasonNumber: number, episodeNumber: number) {
  const db = await getDb();
  const ordered = cleanMany(await db.collection<Episode>("episodes").find({ seriesId }).sort({ seasonNumber: 1, number: 1 }).toArray());
  const index = ordered.findIndex((episode) => episode.seasonNumber === seasonNumber && episode.number === episodeNumber);
  if (index < 0) return null;
  return { episode: ordered[index], prev: ordered[index - 1] ?? null, next: ordered[index + 1] ?? null };
}

export async function getSeriesCredits(seriesId: string): Promise<{ cast: CastMember[]; crew: CrewMember[] }> {
  const db = await getDb();
  const credits = cleanMany(await db.collection<Credit>("credits").find({ seriesId }).toArray());
  const personIds = [...new Set(credits.map((credit) => credit.personId))];
  const people = cleanMany(await db.collection<Person>("people").find({ id: { $in: personIds } }).toArray());
  const byId = new Map(people.map((person) => [person.id, person]));
  const joined = credits.flatMap((credit) => {
    const person = byId.get(credit.personId);
    return person ? [{ ...credit, person }] : [];
  });
  return {
    cast: joined.filter((credit) => credit.kind === "cast").sort((a, b) => (a.billingOrder ?? 99) - (b.billingOrder ?? 99)),
    crew: joined.filter((credit) => credit.kind === "crew"),
  };
}

export async function getPersonBySlug(slug: string): Promise<Person | null> {
  const db = await getDb();
  const value = await db.collection<Person>("people").findOne({ slug });
  return value ? clean(value) : null;
}

export async function getPersonByPublicId(
  publicId: string,
): Promise<Person | null> {
  const db = await getDb();
  const value = await db.collection<Person>("people").findOne({ publicId });
  return value ? clean(value) : null;
}

export async function listPeople(
  params: ListPeopleParams,
): Promise<Paginated<PersonListItem>> {
  const db = await getDb();
  const [people, credits] = await Promise.all([
    db.collection<Person>("people").find().toArray(),
    db.collection<Credit>("credits").find().toArray(),
  ]);
  return filterPeople(cleanMany(people), cleanMany(credits), params);
}

export async function getPeopleFilterOptions(): Promise<PeopleFilterOptions> {
  const db = await getDb();
  const [countries, genders, series] = await Promise.all([
    db.collection<Person>("people").distinct("country"),
    db.collection<Person>("people").distinct("gender"),
    db
      .collection<Series>("series")
      .find({}, { projection: { _id: 0, id: 1, title: 1 } })
      .sort({ title: 1 })
      .toArray(),
  ]);
  return {
    countries: countries.filter((value): value is string => Boolean(value)).sort(),
    genders: genders.filter((value): value is string => Boolean(value)).sort(),
    series: series.map(({ id, title }) => ({ id, title })),
  };
}

export async function getFilmography(personId: string): Promise<FilmographyEntry[]> {
  const db = await getDb();
  const credits = cleanMany(await db.collection<Credit>("credits").find({ personId }).toArray());
  const series = cleanMany(await db.collection<Series>("series").find({ id: { $in: credits.map((credit) => credit.seriesId) } }).toArray());
  const byId = new Map(series.map((item) => [item.id, item]));
  return credits.flatMap((credit) => {
    const item = byId.get(credit.seriesId);
    return item ? [{ ...credit, series: item }] : [];
  }).sort((a, b) => (b.series.firstAirDate ?? "").localeCompare(a.series.firstAirDate ?? ""));
}

export async function getNotablePeople(limit: number) {
  const db = await getDb();
  const rows = await db.collection<Credit>("credits").aggregate<{ _id: string; seriesCount: number }>([
    { $group: { _id: "$personId", shows: { $addToSet: "$seriesId" } } },
    { $project: { seriesCount: { $size: "$shows" } } },
    { $sort: { seriesCount: -1 } },
    { $limit: limit * 2 },
  ]).toArray();
  const people = cleanMany(await db.collection<Person>("people").find({ id: { $in: rows.map((row) => row._id) }, photoUrl: { $exists: true } }).toArray());
  const byId = new Map(people.map((person) => [person.id, person]));
  return rows.flatMap((row) => {
    const person = byId.get(row._id);
    return person ? [{ person, seriesCount: row.seriesCount }] : [];
  }).slice(0, limit);
}

export async function getTopEpisodes(seriesId: string, limit: number): Promise<Episode[]> {
  const db = await getDb();
  return cleanMany(await db.collection<Episode>("episodes").find({ seriesId, rating: { $gt: 0 } }).sort({ rating: -1 }).limit(limit).toArray());
}

export async function getFrequentCollaborators(personId: string, limit: number) {
  const db = await getDb();
  const ownCredits = await db.collection<Credit>("credits").find({ personId }).toArray();
  const seriesIds = [...new Set(ownCredits.map((credit) => credit.seriesId))];
  const peers = await db.collection<Credit>("credits").find({ personId: { $ne: personId }, seriesId: { $in: seriesIds } }).toArray();
  const shared = new Map<string, Set<string>>();
  for (const peer of peers) {
    if (!shared.has(peer.personId)) shared.set(peer.personId, new Set());
    shared.get(peer.personId)!.add(peer.seriesId);
  }
  const people = cleanMany(await db.collection<Person>("people").find({ id: { $in: [...shared.keys()] } }).toArray());
  const series = cleanMany(await db.collection<Series>("series").find({ id: { $in: seriesIds } }).toArray());
  const bySeries = new Map(series.map((item) => [item.id, item]));
  return people.map((person) => ({ person, sharedSeries: [...(shared.get(person.id) ?? [])].flatMap((id) => bySeries.get(id) ?? []) }))
    .sort((a, b) => b.sharedSeries.length - a.sharedSeries.length).slice(0, limit);
}

export async function getStats() {
  const db = await getDb();
  const [series, seasons, episodes, people, credits] = await Promise.all([
    db.collection("series").countDocuments(), db.collection("seasons").countDocuments(),
    db.collection("episodes").countDocuments(), db.collection("people").countDocuments(), db.collection("credits").countDocuments(),
  ]);
  return { series, seasons, episodes, people, credits };
}

const SEARCH_INDEX = "tvinfo_search";

type SearchCollectionConfig = {
  collection: "series" | "movies" | "people";
  primaryPath: "title" | "name";
  textPaths: string[];
  ratingPath?: string;
};

function normalizedSearchQuery(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function escapedRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function fuzzyTokenPattern(token: string) {
  return token.split("").map(escapedRegex).join(".{0,2}");
}

async function fallbackAggregation<T extends Document>(config: SearchCollectionConfig, query: string) {
  const db = await getDb();
  const normalized = normalizedSearchQuery(query);
  const tokens = normalized.split(" ").filter((token) => token.length >= 2).slice(0, 6);
  const exact = normalized
    .split(" ")
    .map((token) => token.split("").map(escapedRegex).join("[\\s'’&-]*"))
    .join("[\\s'’&-]*");
  const fuzzy = tokens.map(fuzzyTokenPattern).join(".*");
  const fields = [config.primaryPath, ...config.textPaths];
  const match = fields.flatMap((field) => [
    { [field]: { $regex: exact, $options: "i" } },
    ...(field === config.primaryPath && fuzzy ? [{ [field]: { $regex: fuzzy, $options: "i" } }] : []),
  ]);
  const scoreBranches = fields.map((field, index) => ({
    case: {
      $regexMatch: {
        input: { $convert: { input: `$${field}`, to: "string", onError: "", onNull: "" } },
        regex: exact,
        options: "i",
      },
    },
    then: field === config.primaryPath ? 80 : Math.max(10, 35 - index * 5),
  }));
  return db.collection<T>(config.collection).aggregate<T>([
    { $match: { $or: match } },
    { $addFields: { _searchScore: { $switch: { branches: scoreBranches, default: 5 } } } },
    { $sort: { _searchScore: -1, ...(config.ratingPath ? { [config.ratingPath]: -1 } : { [config.primaryPath]: 1 }) } },
    { $limit: 8 },
    { $unset: "_searchScore" },
  ]).toArray();
}

async function atlasSearch<T extends Document>(config: SearchCollectionConfig, query: string) {
  const db = await getDb();
  try {
    return await db.collection<T>(config.collection).aggregate<T>([
      {
        $search: {
          index: SEARCH_INDEX,
          compound: {
            should: [
              {
                phrase: {
                  query,
                  path: config.primaryPath,
                  slop: 2,
                  score: { boost: { value: 18 } },
                },
              },
              {
                autocomplete: {
                  query,
                  path: config.primaryPath,
                  fuzzy: { maxEdits: 1, prefixLength: 1, maxExpansions: 64 },
                  score: { boost: { value: 12 } },
                },
              },
              {
                text: {
                  query,
                  path: [config.primaryPath, ...config.textPaths],
                  fuzzy: { maxEdits: 1, prefixLength: 1, maxExpansions: 64 },
                  score: { boost: { value: 4 } },
                },
              },
            ],
            minimumShouldMatch: 1,
          },
        },
      },
      { $addFields: { _searchScore: { $meta: "searchScore" } } },
      { $sort: { _searchScore: -1, ...(config.ratingPath ? { [config.ratingPath]: -1 } : {}) } },
      { $limit: 8 },
      { $unset: "_searchScore" },
    ]).toArray();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!/\$search|search index|mongot|index.*not found/i.test(message)) throw error;
    return fallbackAggregation<T>(config, query);
  }
}

export async function searchAll(query: string): Promise<SearchResults> {
  const rawQuery = query.trim().slice(0, 100);
  const normalized = normalizedSearchQuery(query);
  if (normalized.length < 2) return { series: [], people: [], movies: [] };
  const atlasQuery = rawQuery || normalized;
  const [series, people, movies] = await Promise.all([
    atlasSearch<Series>({
      collection: "series",
      primaryPath: "title",
      textPaths: ["overview", "network", "genres", "industryTags"],
      ratingPath: "rating",
    }, atlasQuery),
    atlasSearch<Person>({
      collection: "people",
      primaryPath: "name",
      textPaths: ["bio", "country"],
    }, atlasQuery),
    atlasSearch<Movie>({
      collection: "movies",
      primaryPath: "title",
      textPaths: ["overview", "studio", "genres", "industryTags"],
      ratingPath: "rating",
    }, atlasQuery),
  ]);
  return { series: cleanMany(series), people: cleanMany(people), movies: cleanMany(movies) };
}

export async function getAllSeriesSlugs() {
  const db = await getDb();
  const docs = await db
    .collection<Series>("series")
    .find({}, { projection: { _id: 0, slug: 1 } })
    .limit(20)
    .toArray();
  return docs.map((d) => d.slug);
}
export async function getAllSeriesParams() {
  const db = await getDb();
  return db
    .collection<Series>("series")
    .find({}, { projection: { _id: 0, slug: 1, publicId: 1 } })
    .limit(20)
    .toArray();
}
export async function getAllPersonSlugs() {
  const db = await getDb();
  const docs = await db
    .collection<Person>("people")
    .find({}, { projection: { _id: 0, slug: 1 } })
    .limit(20)
    .toArray();
  return docs.map((d) => d.slug);
}
export async function getAllPersonParams() {
  const db = await getDb();
  return db
    .collection<Person>("people")
    .find({}, { projection: { _id: 0, slug: 1, publicId: 1 } })
    .limit(20)
    .toArray();
}
export async function getAllMovieParams() {
  const db = await getDb();
  return db
    .collection<Movie>("movies")
    .find({}, { projection: { _id: 0, slug: 1, publicId: 1 } })
    .limit(20)
    .toArray();
}
export async function getAllSeasonParams() {
  const db = await getDb();
  const [seasons, series] = await Promise.all([
    db
      .collection<Season>("seasons")
      .find({}, { projection: { _id: 0, seriesId: 1, number: 1 } })
      .limit(20)
      .toArray(),
    db
      .collection<Series>("series")
      .find({}, { projection: { _id: 0, id: 1, slug: 1, publicId: 1 } })
      .limit(20)
      .toArray(),
  ]);
  const byId = new Map(series.map((item) => [item.id, item]));
  return seasons.flatMap((item) => {
    const parent = byId.get(item.seriesId);
    return parent
      ? [{ slug: parent.slug, publicId: parent.publicId, season: String(item.number) }]
      : [];
  });
}
export async function getAllEpisodeParams() {
  const db = await getDb();
  const [episodes, series] = await Promise.all([
    db
      .collection<Episode>("episodes")
      .find({}, { projection: { _id: 0, seriesId: 1, seasonNumber: 1, number: 1 } })
      .limit(20)
      .toArray(),
    db
      .collection<Series>("series")
      .find({}, { projection: { _id: 0, id: 1, slug: 1, publicId: 1 } })
      .limit(20)
      .toArray(),
  ]);
  const byId = new Map(series.map((item) => [item.id, item]));
  return episodes.flatMap((item) => {
    const parent = byId.get(item.seriesId);
    return parent
      ? [
          {
            slug: parent.slug,
            publicId: parent.publicId,
            season: String(item.seasonNumber),
            episode: String(item.number),
          },
        ]
      : [];
  });
}
