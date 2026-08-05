import type { Job } from "bullmq";
import type { Db } from "mongodb";

import {
  finishImportItem,
  incrementRun,
  isImportRunCancelled,
  markDiscoveryComplete,
  startImportItem,
  upsertImportItem,
} from "@/lib/ingestion/audit";
import { imageUrl, industryTags, publicId, slugify } from "@/lib/ingestion/catalog-utils";
import type {
  IngestionJobData,
  IngestionJobName,
  IngestionJobResult,
} from "@/lib/ingestion/contracts";
import { enqueueTrackedJob } from "@/lib/ingestion/enqueue";
import { claimSync, completeSync, failSync, isSyncDue } from "@/lib/ingestion/sync-state";
import { tmdbDailyExport, tmdbJson } from "@/lib/ingestion/tmdb-client";

type TmdbGenre = { id: number; name: string };
type TmdbCompany = { id: number; name: string; logo_path?: string | null; origin_country?: string };
type TmdbNetwork = TmdbCompany;
type TmdbSeasonSummary = { id: number; season_number: number; name?: string; episode_count?: number };

type TmdbSeries = {
  id: number; name: string; original_name?: string; overview?: string; tagline?: string;
  status?: string; type?: string; adult?: boolean; in_production?: boolean;
  first_air_date?: string; last_air_date?: string; number_of_seasons?: number; number_of_episodes?: number;
  episode_run_time?: number[]; genres?: TmdbGenre[]; original_language?: string;
  spoken_languages?: { iso_639_1?: string; english_name?: string }[]; origin_country?: string[];
  production_countries?: { iso_3166_1: string; name: string }[]; production_companies?: TmdbCompany[];
  networks?: TmdbNetwork[]; created_by?: { id: number; name: string; profile_path?: string | null }[];
  seasons?: TmdbSeasonSummary[]; poster_path?: string | null; backdrop_path?: string | null;
  vote_average?: number; vote_count?: number; popularity?: number; homepage?: string;
  external_ids?: Record<string, unknown>; content_ratings?: unknown; keywords?: { results?: unknown[] };
};

type TmdbSeason = {
  id: number; name?: string; overview?: string; season_number: number; air_date?: string;
  poster_path?: string | null; episodes?: TmdbEpisode[];
};
type TmdbEpisode = {
  id: number; episode_number: number; season_number: number; name?: string; overview?: string;
  air_date?: string; runtime?: number; still_path?: string | null; vote_average?: number; vote_count?: number;
};
type TmdbPersonSummary = {
  id: number; name: string; profile_path?: string | null; known_for_department?: string; gender?: number;
};
type TmdbAggregateCredits = {
  cast?: (TmdbPersonSummary & { order?: number; total_episode_count?: number; roles?: { credit_id?: string; character?: string; episode_count?: number }[] })[];
  crew?: (TmdbPersonSummary & { department?: string; total_episode_count?: number; jobs?: { credit_id?: string; job?: string; episode_count?: number }[] })[];
};
type TmdbMovieCredits = {
  cast?: (TmdbPersonSummary & { credit_id?: string; character?: string; order?: number })[];
  crew?: (TmdbPersonSummary & { credit_id?: string; department?: string; job?: string })[];
};
type TmdbMovie = {
  id: number; title: string; original_title?: string; overview?: string; tagline?: string; adult?: boolean;
  status?: string; release_date?: string; runtime?: number; genres?: TmdbGenre[]; original_language?: string;
  spoken_languages?: { iso_639_1?: string; english_name?: string }[];
  production_countries?: { iso_3166_1: string; name: string }[]; production_companies?: TmdbCompany[];
  poster_path?: string | null; backdrop_path?: string | null; vote_average?: number; vote_count?: number;
  popularity?: number; homepage?: string; external_ids?: Record<string, unknown>;
};
type TmdbPerson = TmdbPersonSummary & {
  biography?: string; birthday?: string; deathday?: string; place_of_birth?: string;
  popularity?: number; also_known_as?: string[]; adult?: boolean; homepage?: string;
  external_ids?: Record<string, unknown>;
};

const result = (message: string, counts?: Record<string, number>): IngestionJobResult => ({
  message,
  counts,
  completedAt: new Date().toISOString(),
});

export function jobKeyFor(name: IngestionJobName, data: IngestionJobData) {
  if (name === "tmdb-scheduled-daily") return `scheduled-daily:${data.requestedAt}`;
  if (name === "tmdb-discover-export") return `${data.entityType}:discovery`;
  if (name === "tmdb-daily-changes") return `${data.entityType}:daily-changes`;
  if (name === "tmdb-series") return `series:${data.tmdbId}`;
  if (name === "tmdb-season") return `series:${data.seriesTmdbId}:season:${data.seasonNumber}`;
  if (name === "tmdb-series-credits") return `series:${data.tmdbId}:credits`;
  if (name === "tmdb-movie") return `movie:${data.tmdbId}`;
  if (name === "tmdb-movie-credits") return `movie:${data.tmdbId}:credits`;
  if (name === "tmdb-person") return `person:${data.tmdbId}`;
  return `${name}:${data.requestedAt}`;
}

const context = (job: Job<IngestionJobData, IngestionJobResult, IngestionJobName>, db: Db) => ({
  db,
  runId: job.data.runId,
  jobId: String(job.id),
  entityType: job.data.entityType ?? job.name.replace("tmdb-", ""),
  tmdbId: job.data.tmdbId,
});

async function markSkipped(db: Db, runId: string, jobKey: string, entityType: string, tmdbId: number) {
  await upsertImportItem(db, { runId, jobKey, entityType, tmdbId, stage: "deduplication", status: "skipped" });
  await finishImportItem(db, runId, jobKey, { status: "skipped", operation: "skipped" });
}

export async function processDiscovery(
  job: Job<IngestionJobData, IngestionJobResult, IngestionJobName>, db: Db,
) {
  const runId = job.data.runId;
  const entityType = job.data.entityType;
  if (!runId || !entityType) throw new Error("Discovery requires runId and entityType.");
  const limit = Math.max(1, Math.min(job.data.maxItems ?? 100, 100_000));
  const candidates = await tmdbDailyExport(context(job, db), entityType, new Date(), limit);
  await incrementRun(db, runId, { discovered: candidates.length });
  let queued = 0, skipped = 0;
  for (const item of candidates) {
    const key = `${entityType}:${item.id}`;
    if (!(await isSyncDue(db, key, Boolean(job.data.force)))) {
      await markSkipped(db, runId, key, entityType, item.id);
      skipped += 1;
      continue;
    }
    const name = entityType === "series" ? "tmdb-series" : entityType === "movie" ? "tmdb-movie" : "tmdb-person";
    const queuedJob = await enqueueTrackedJob(db, name, {
      runId, tmdbId: item.id, entityType, force: job.data.force,
      requestedAt: new Date().toISOString(), source: job.data.source,
    }, { jobKey: key, entityType, tmdbId: item.id, stage: "details" });
    if (!queuedJob) break;
    queued += 1;
  }
  await markDiscoveryComplete(db, runId);
  return result(`Discovered ${candidates.length} ${entityType} records.`, { discovered: candidates.length, queued, skipped });
}

export async function processDailyChanges(
  job: Job<IngestionJobData, IngestionJobResult, IngestionJobName>, db: Db,
) {
  const runId = job.data.runId;
  const entityType = job.data.entityType;
  if (!runId || !entityType) throw new Error("Daily changes require runId and entityType.");
  const pathType = entityType === "series" ? "tv" : entityType;
  const end = new Date();
  const start = new Date(end.getTime() - 24 * 60 * 60 * 1_000);
  const date = (value: Date) => value.toISOString().slice(0, 10);
  const maxPages = Math.max(1, Math.min(job.data.maxPages ?? 10, 500));
  const maxItems = Math.max(1, Math.min(
    job.data.maxItems ?? Number(process.env.TMDB_DAILY_MAX_ITEMS ?? 500),
    100_000,
  ));
  let page = 1, totalPages = 1, discovered = 0;
  do {
    if (await isImportRunCancelled(db, runId)) break;
    const payload = await tmdbJson<{ results?: { id: number; adult?: boolean }[]; total_pages?: number }>(
      context(job, db), `changes/${entityType}`, `/${pathType}/changes`,
      { start_date: date(start), end_date: date(end), page },
    );
    totalPages = Math.min(payload.total_pages ?? 1, maxPages);
    for (const item of payload.results ?? []) {
      if (discovered >= maxItems) break;
      if (item.adult) continue;
      const key = `${entityType}:${item.id}`;
      const name = entityType === "series" ? "tmdb-series" : entityType === "movie" ? "tmdb-movie" : "tmdb-person";
      const queuedJob = await enqueueTrackedJob(db, name, {
        runId, tmdbId: item.id, entityType, force: true,
        requestedAt: new Date().toISOString(), source: job.data.source,
      }, { jobKey: key, entityType, tmdbId: item.id, stage: "refresh" });
      if (!queuedJob) break;
      discovered += 1;
    }
    page += 1;
  } while (page <= totalPages && discovered < maxItems);
  await incrementRun(db, runId, { discovered });
  await markDiscoveryComplete(db, runId);
  return result(`Queued ${discovered} changed ${entityType} records.`, { discovered });
}

export async function processScheduledDaily(
  job: Job<IngestionJobData, IngestionJobResult, IngestionJobName>, db: Db,
) {
  const { createImportRun } = await import("@/lib/ingestion/audit");
  const entityTypes = [
    ...(job.data.includeSeries === false ? [] : ["series" as const]),
    ...(job.data.includeMovies === false ? [] : ["movie" as const]),
    ...(job.data.includePeople ? ["person" as const] : []),
  ];
  for (const entityType of entityTypes) {
    const run = await createImportRun(db, { type: "daily-changes", trigger: "schedule", entityType });
    await enqueueTrackedJob(db, "tmdb-daily-changes", {
      runId: run.runId, entityType, maxPages: job.data.maxPages ?? 20,
      maxItems: job.data.maxItems ?? Number(process.env.TMDB_DAILY_MAX_ITEMS ?? 500),
      source: "schedule", requestedAt: new Date().toISOString(),
    }, { jobKey: `${entityType}:daily-changes`, entityType, stage: "daily-changes" });
  }
  return result(`Created ${entityTypes.length} daily synchronization runs.`, { runs: entityTypes.length });
}

export async function processSeries(
  job: Job<IngestionJobData, IngestionJobResult, IngestionJobName>, db: Db,
) {
  const tmdbId = job.data.tmdbId;
  const runId = job.data.runId;
  if (!tmdbId || !runId) throw new Error("Series job requires tmdbId and runId.");
  const key = `series:${tmdbId}`;
  const token = await claimSync(db, key, Boolean(job.data.force));
  if (!token) return result("Series is already complete or being processed.", { skipped: 1 });
  try {
    const item = await tmdbJson<TmdbSeries>(context(job, db), "tv/details", `/tv/${tmdbId}`, {
      append_to_response: "external_ids,content_ratings,keywords,images",
    });
    const existing = await db.collection("series").findOne({ tmdbId });
    const id = String(existing?.id ?? `tmdb-tv-${tmdbId}`);
    const stablePublicId = String(existing?.publicId ?? publicId("series"));
    const countries = item.origin_country ?? item.production_countries?.map((country) => country.iso_3166_1) ?? [];
    const genres = item.genres?.map((genre) => slugify(genre.name)) ?? [];
    const date = new Date();
    await db.collection("series").updateOne(
      { tmdbId },
      {
        $setOnInsert: { id, publicId: stablePublicId, createdAt: date },
        $set: {
          slug: slugify(item.name), title: item.name, originalTitle: item.original_name,
          overview: item.overview ?? "", tagline: item.tagline,
          status: ["Ended", "Canceled"].includes(item.status ?? "") ? "ended" : ["Planned", "In Production"].includes(item.status ?? "") ? "upcoming" : "airing",
          seriesType: item.type, adult: item.adult ?? false, inProduction: item.in_production,
          firstAirDate: item.first_air_date || undefined, lastAirDate: item.last_air_date || undefined,
          seasonCount: item.number_of_seasons ?? item.seasons?.length ?? 0, episodeCount: item.number_of_episodes ?? 0,
          runtimeMinutes: item.episode_run_time?.[0], episodeRuntimes: item.episode_run_time ?? [],
          genres, genreDetails: item.genres ?? [], originalLanguage: item.original_language, language: item.original_language,
          spokenLanguages: item.spoken_languages?.map((language) => language.iso_639_1).filter(Boolean),
          originCountries: countries, productionCountries: item.production_countries?.map((country) => country.iso_3166_1) ?? [],
          industryTags: industryTags("series", countries, item.original_language),
          networks: item.networks?.map((network) => ({ tmdbId: network.id, name: network.name, logoUrl: imageUrl(network.logo_path), originCountry: network.origin_country })) ?? [],
          network: item.networks?.[0]?.name,
          productionCompanyDetails: item.production_companies?.map((company) => ({ tmdbId: company.id, name: company.name, logoUrl: imageUrl(company.logo_path), originCountry: company.origin_country })) ?? [],
          productionCompanies: item.production_companies?.map((company) => company.name) ?? [], creators: item.created_by ?? [],
          posterUrl: imageUrl(item.poster_path, "w500"), backdropUrl: imageUrl(item.backdrop_path),
          tmdbRating: item.vote_average, rating: item.vote_average, tmdbVoteCount: item.vote_count, tmdbPopularity: item.popularity,
          officialSite: item.homepage || undefined, externalIds: item.external_ids ?? {}, contentRatings: item.content_ratings,
          keywords: item.keywords?.results ?? [], source: "tmdb", tmdbId, updatedAt: date,
        },
      },
      { upsert: true },
    );
    for (const season of item.seasons ?? []) {
      const seasonJob = await enqueueTrackedJob(db, "tmdb-season", {
        runId, tmdbId: season.id, seriesTmdbId: tmdbId, seasonNumber: season.season_number,
        force: job.data.force, requestedAt: new Date().toISOString(), source: job.data.source,
      }, { jobKey: `series:${tmdbId}:season:${season.season_number}`, entityType: "season", tmdbId: season.id, stage: "season-and-episodes", title: season.name });
      if (!seasonJob) break;
    }
    await enqueueTrackedJob(db, "tmdb-series-credits", {
      runId, tmdbId, entityType: "series", force: job.data.force,
      requestedAt: new Date().toISOString(), source: job.data.source,
    }, { jobKey: `series:${tmdbId}:credits`, entityType: "series-credits", tmdbId, stage: "credits" });
    await completeSync(db, key, token, {
      entityType: "series", tmdbId, localId: id, publicId: stablePublicId, runId,
      refreshAfterMs: item.in_production ? 7 * 24 * 60 * 60 * 1_000 : 90 * 24 * 60 * 60 * 1_000,
      metadata: { seasonCount: item.number_of_seasons ?? 0, episodeCount: item.number_of_episodes ?? 0 },
    });
    return result(`${existing ? "Updated" : "Created"} ${item.name}.`, { seasonsQueued: item.seasons?.length ?? 0, creditsQueued: 1, created: existing ? 0 : 1, updated: existing ? 1 : 0 });
  } catch (error) {
    await failSync(db, key, token, error);
    throw error;
  }
}

export async function processSeason(
  job: Job<IngestionJobData, IngestionJobResult, IngestionJobName>, db: Db,
) {
  const { seriesTmdbId, seasonNumber, runId } = job.data;
  if (!seriesTmdbId || seasonNumber === undefined || !runId) throw new Error("Season job is incomplete.");
  const key = `series:${seriesTmdbId}:season:${seasonNumber}`;
  const token = await claimSync(db, key, Boolean(job.data.force));
  if (!token) return result("Season is already complete or processing.", { skipped: 1 });
  try {
    const item = await tmdbJson<TmdbSeason>(context(job, db), "tv/season-details", `/tv/${seriesTmdbId}/season/${seasonNumber}`);
    const series = await db.collection("series").findOne({ tmdbId: seriesTmdbId });
    if (!series) throw new Error(`Parent series ${seriesTmdbId} was not found.`);
    const seriesId = String(series.id);
    const date = new Date();
    await db.collection("seasons").updateOne(
      { seriesId, number: item.season_number },
      {
        $setOnInsert: { id: `tmdb-season-${item.id}`, createdAt: date },
        $set: { tmdbId: item.id, seriesId, number: item.season_number, title: item.name, overview: item.overview, airDate: item.air_date || undefined, posterUrl: imageUrl(item.poster_path, "w500"), episodeCount: item.episodes?.length ?? 0, source: "tmdb", updatedAt: date },
      },
      { upsert: true },
    );
    if (item.episodes?.length) {
      await db.collection("episodes").bulkWrite(item.episodes.map((episode) => ({
        updateOne: {
          filter: { seriesId, seasonNumber: episode.season_number, number: episode.episode_number },
          update: {
            $setOnInsert: { id: `tmdb-episode-${episode.id}`, createdAt: date },
            $set: { tmdbId: episode.id, seriesId, seasonNumber: episode.season_number, number: episode.episode_number, title: episode.name ?? `Episode ${episode.episode_number}`, overview: episode.overview, airDate: episode.air_date || undefined, runtimeMinutes: episode.runtime, stillUrl: imageUrl(episode.still_path, "w780"), tmdbRating: episode.vote_average, rating: episode.vote_average, tmdbVoteCount: episode.vote_count, source: "tmdb", updatedAt: date },
          },
          upsert: true,
        },
      })));
    }
    await completeSync(db, key, token, { entityType: "season", tmdbId: item.id, localId: `tmdb-season-${item.id}`, runId, metadata: { seriesTmdbId, seasonNumber, episodeCount: item.episodes?.length ?? 0 } });
    return result(`Saved season ${seasonNumber} and ${item.episodes?.length ?? 0} episodes.`, { seasons: 1, episodes: item.episodes?.length ?? 0 });
  } catch (error) { await failSync(db, key, token, error); throw error; }
}

async function upsertPeopleSummaries(db: Db, people: TmdbPersonSummary[]) {
  const unique = [...new Map(people.map((person) => [person.id, person])).values()];
  if (!unique.length) return;
  const date = new Date();
  await db.collection("people").bulkWrite(unique.map((person) => ({
    updateOne: {
      filter: { tmdbId: person.id },
      update: {
        $setOnInsert: { id: `tmdb-person-${person.id}`, publicId: publicId("person"), createdAt: date },
        $set: { slug: slugify(person.name), name: person.name, photoUrl: imageUrl(person.profile_path, "w500"), knownForDepartment: person.known_for_department, genderCode: person.gender, tmdbId: person.id, source: "tmdb", updatedAt: date },
      },
      upsert: true,
    },
  })));
}

export async function processSeriesCredits(
  job: Job<IngestionJobData, IngestionJobResult, IngestionJobName>, db: Db,
) {
  const tmdbId = job.data.tmdbId, runId = job.data.runId;
  if (!tmdbId || !runId) throw new Error("Series credits require tmdbId and runId.");
  const key = `series:${tmdbId}:credits`, token = await claimSync(db, key, Boolean(job.data.force));
  if (!token) return result("Series credits are already complete or processing.", { skipped: 1 });
  try {
    const payload = await tmdbJson<TmdbAggregateCredits>(context(job, db), "tv/aggregate-credits", `/tv/${tmdbId}/aggregate_credits`);
    const series = await db.collection("series").findOne({ tmdbId });
    if (!series) throw new Error(`Series ${tmdbId} was not found.`);
    const people = [...(payload.cast ?? []), ...(payload.crew ?? [])];
    await upsertPeopleSummaries(db, people);
    const credits: Record<string, unknown>[] = [];
    for (const person of payload.cast ?? []) for (const [index, role] of (person.roles ?? [{ character: undefined, episode_count: person.total_episode_count }]).entries()) {
      const creditId = role.credit_id ?? `tv-${tmdbId}-${person.id}-cast-${index}`;
      credits.push({ id: `tmdb-credit-${creditId}`, tmdbCreditId: creditId, entityType: "series", entityId: series.id, seriesId: series.id, personId: `tmdb-person-${person.id}`, kind: "cast", characterName: role.character, billingOrder: person.order, episodeCount: role.episode_count ?? person.total_episode_count, department: "Acting", source: "tmdb", updatedAt: new Date() });
    }
    for (const person of payload.crew ?? []) for (const [index, role] of (person.jobs ?? [{ job: undefined, episode_count: person.total_episode_count }]).entries()) {
      const creditId = role.credit_id ?? `tv-${tmdbId}-${person.id}-crew-${index}`;
      credits.push({ id: `tmdb-credit-${creditId}`, tmdbCreditId: creditId, entityType: "series", entityId: series.id, seriesId: series.id, personId: `tmdb-person-${person.id}`, kind: "crew", department: person.department, job: role.job, episodeCount: role.episode_count ?? person.total_episode_count, source: "tmdb", updatedAt: new Date() });
    }
    if (credits.length) await db.collection("credits").bulkWrite(credits.map((credit) => ({ updateOne: { filter: { tmdbCreditId: credit.tmdbCreditId }, update: { $set: credit, $setOnInsert: { createdAt: new Date() } }, upsert: true } })));
    const ids = credits.map((credit) => credit.tmdbCreditId);
    await db.collection("credits").deleteMany({ entityType: "series", entityId: series.id, source: "tmdb", tmdbCreditId: { $nin: ids } });
    for (const person of people) {
      const personJob = await enqueueTrackedJob(db, "tmdb-person", {
        runId, tmdbId: person.id, entityType: "person", requestedAt: new Date().toISOString(), source: job.data.source,
      }, { jobKey: `person:${person.id}`, entityType: "person", tmdbId: person.id, stage: "details", title: person.name });
      if (!personJob) break;
    }
    await completeSync(db, key, token, { entityType: "series-credits", tmdbId, localId: String(series.id), runId, metadata: { credits: credits.length, people: people.length } });
    return result(`Saved ${credits.length} series credits.`, { credits: credits.length, people: people.length });
  } catch (error) { await failSync(db, key, token, error); throw error; }
}

export async function processMovie(
  job: Job<IngestionJobData, IngestionJobResult, IngestionJobName>, db: Db,
) {
  const tmdbId = job.data.tmdbId, runId = job.data.runId;
  if (!tmdbId || !runId) throw new Error("Movie job requires tmdbId and runId.");
  const key = `movie:${tmdbId}`, token = await claimSync(db, key, Boolean(job.data.force));
  if (!token) return result("Movie is already complete or processing.", { skipped: 1 });
  try {
    const item = await tmdbJson<TmdbMovie>(context(job, db), "movie/details", `/movie/${tmdbId}`, { append_to_response: "external_ids,release_dates,keywords,images" });
    const existing = await db.collection("movies").findOne({ tmdbId });
    const id = String(existing?.id ?? `tmdb-movie-${tmdbId}`), stablePublicId = String(existing?.publicId ?? publicId("movie"));
    const countries = item.production_countries?.map((country) => country.iso_3166_1) ?? [];
    const date = new Date();
    await db.collection("movies").updateOne({ tmdbId }, {
      $setOnInsert: { id, publicId: stablePublicId, createdAt: date },
      $set: { slug: slugify(item.title), title: item.title, originalTitle: item.original_title, overview: item.overview ?? "", tagline: item.tagline, adult: item.adult ?? false, status: ["Planned", "In Production", "Post Production"].includes(item.status ?? "") ? "upcoming" : "released", releaseDate: item.release_date || undefined, runtimeMinutes: item.runtime, genres: item.genres?.map((genre) => slugify(genre.name)) ?? [], genreDetails: item.genres ?? [], originalLanguage: item.original_language, language: item.original_language, spokenLanguages: item.spoken_languages?.map((language) => language.iso_639_1).filter(Boolean), originCountries: countries, productionCountries: countries, industryTags: industryTags("movie", countries, item.original_language), productionCompanyDetails: item.production_companies?.map((company) => ({ tmdbId: company.id, name: company.name, logoUrl: imageUrl(company.logo_path), originCountry: company.origin_country })) ?? [], productionCompanies: item.production_companies?.map((company) => company.name) ?? [], studio: item.production_companies?.[0]?.name, posterUrl: imageUrl(item.poster_path, "w500"), backdropUrl: imageUrl(item.backdrop_path), tmdbRating: item.vote_average, rating: item.vote_average, tmdbVoteCount: item.vote_count, tmdbPopularity: item.popularity, homepageUrl: item.homepage || undefined, externalIds: item.external_ids ?? {}, source: "tmdb", tmdbId, updatedAt: date },
    }, { upsert: true });
    await enqueueTrackedJob(db, "tmdb-movie-credits", { runId, tmdbId, entityType: "movie", force: job.data.force, requestedAt: new Date().toISOString(), source: job.data.source }, { jobKey: `movie:${tmdbId}:credits`, entityType: "movie-credits", tmdbId, stage: "credits" });
    await completeSync(db, key, token, { entityType: "movie", tmdbId, localId: id, publicId: stablePublicId, runId, refreshAfterMs: item.status === "Released" ? 90 * 24 * 60 * 60 * 1_000 : 7 * 24 * 60 * 60 * 1_000 });
    return result(`${existing ? "Updated" : "Created"} ${item.title}.`, { created: existing ? 0 : 1, updated: existing ? 1 : 0, creditsQueued: 1 });
  } catch (error) { await failSync(db, key, token, error); throw error; }
}

export async function processMovieCredits(
  job: Job<IngestionJobData, IngestionJobResult, IngestionJobName>, db: Db,
) {
  const tmdbId = job.data.tmdbId, runId = job.data.runId;
  if (!tmdbId || !runId) throw new Error("Movie credits require tmdbId and runId.");
  const key = `movie:${tmdbId}:credits`, token = await claimSync(db, key, Boolean(job.data.force));
  if (!token) return result("Movie credits are already complete or processing.", { skipped: 1 });
  try {
    const payload = await tmdbJson<TmdbMovieCredits>(context(job, db), "movie/credits", `/movie/${tmdbId}/credits`);
    const movie = await db.collection("movies").findOne({ tmdbId });
    if (!movie) throw new Error(`Movie ${tmdbId} was not found.`);
    const people = [...(payload.cast ?? []), ...(payload.crew ?? [])];
    await upsertPeopleSummaries(db, people);
    const credits: Record<string, unknown>[] = [];
    for (const person of payload.cast ?? []) { const creditId = person.credit_id ?? `movie-${tmdbId}-${person.id}-cast`; credits.push({ id: `tmdb-credit-${creditId}`, tmdbCreditId: creditId, entityType: "movie", entityId: movie.id, movieId: movie.id, personId: `tmdb-person-${person.id}`, kind: "cast", characterName: person.character, billingOrder: person.order, department: "Acting", source: "tmdb", updatedAt: new Date() }); }
    for (const person of payload.crew ?? []) { const creditId = person.credit_id ?? `movie-${tmdbId}-${person.id}-${slugify(person.job ?? "crew")}`; credits.push({ id: `tmdb-credit-${creditId}`, tmdbCreditId: creditId, entityType: "movie", entityId: movie.id, movieId: movie.id, personId: `tmdb-person-${person.id}`, kind: "crew", department: person.department, job: person.job, source: "tmdb", updatedAt: new Date() }); }
    if (credits.length) await db.collection("credits").bulkWrite(credits.map((credit) => ({ updateOne: { filter: { tmdbCreditId: credit.tmdbCreditId }, update: { $set: credit, $setOnInsert: { createdAt: new Date() } }, upsert: true } })));
    const ids = credits.map((credit) => credit.tmdbCreditId);
    await db.collection("credits").deleteMany({ entityType: "movie", entityId: movie.id, source: "tmdb", tmdbCreditId: { $nin: ids } });
    for (const person of people) {
      const personJob = await enqueueTrackedJob(db, "tmdb-person", { runId, tmdbId: person.id, entityType: "person", requestedAt: new Date().toISOString(), source: job.data.source }, { jobKey: `person:${person.id}`, entityType: "person", tmdbId: person.id, stage: "details", title: person.name });
      if (!personJob) break;
    }
    await completeSync(db, key, token, { entityType: "movie-credits", tmdbId, localId: String(movie.id), runId, metadata: { credits: credits.length, people: people.length } });
    return result(`Saved ${credits.length} movie credits.`, { credits: credits.length, people: people.length });
  } catch (error) { await failSync(db, key, token, error); throw error; }
}

export async function processPerson(
  job: Job<IngestionJobData, IngestionJobResult, IngestionJobName>, db: Db,
) {
  const tmdbId = job.data.tmdbId, runId = job.data.runId;
  if (!tmdbId || !runId) throw new Error("Person job requires tmdbId and runId.");
  const key = `person:${tmdbId}`, token = await claimSync(db, key, Boolean(job.data.force));
  if (!token) return result("Person is already complete or processing.", { skipped: 1 });
  try {
    const item = await tmdbJson<TmdbPerson>(context(job, db), "person/details", `/person/${tmdbId}`, { append_to_response: "external_ids,images" });
    const existing = await db.collection("people").findOne({ tmdbId });
    const id = String(existing?.id ?? `tmdb-person-${tmdbId}`), stablePublicId = String(existing?.publicId ?? publicId("person"));
    const date = new Date();
    await db.collection("people").updateOne({ tmdbId }, {
      $setOnInsert: { id, publicId: stablePublicId, createdAt: date },
      $set: { slug: slugify(item.name), name: item.name, bio: item.biography, birthDate: item.birthday || undefined, deathDate: item.deathday || undefined, birthplace: item.place_of_birth, genderCode: item.gender, knownForDepartment: item.known_for_department, photoUrl: imageUrl(item.profile_path, "w500"), tmdbPopularity: item.popularity, alsoKnownAs: item.also_known_as ?? [], adult: item.adult ?? false, homepageUrl: item.homepage || undefined, externalIds: item.external_ids ?? {}, source: "tmdb", tmdbId, updatedAt: date },
    }, { upsert: true });
    await completeSync(db, key, token, { entityType: "person", tmdbId, localId: id, publicId: stablePublicId, runId, refreshAfterMs: 180 * 24 * 60 * 60 * 1_000 });
    return result(`${existing ? "Updated" : "Created"} ${item.name}.`, { created: existing ? 0 : 1, updated: existing ? 1 : 0 });
  } catch (error) { await failSync(db, key, token, error); throw error; }
}

export async function runTrackedProcessor(
  job: Job<IngestionJobData, IngestionJobResult, IngestionJobName>,
  db: Db,
  processor: () => Promise<IngestionJobResult>,
) {
  const jobKey = jobKeyFor(job.name, job.data);
  if (await isImportRunCancelled(db, job.data.runId)) {
    if (job.data.runId) {
      await db.collection("tmdbImportItems").updateOne(
        { runId: job.data.runId, jobKey },
        {
          $set: {
            status: "cancelled",
            error: "Run was cancelled before this job started.",
            finishedAt: new Date(),
            updatedAt: new Date(),
          },
        },
      );
    }
    return result("Import run is cancelled; no external request was made.", { cancelled: 1 });
  }
  await startImportItem(db, job.data.runId, jobKey);
  try {
    const output = await processor();
    const operation = output.counts?.created ? "created" : output.counts?.updated ? "updated" : output.counts?.skipped ? "skipped" : undefined;
    await finishImportItem(db, job.data.runId, jobKey, { status: output.counts?.skipped ? "skipped" : "completed", operation, fetched: output.counts });
    return output;
  } catch (error) {
    await finishImportItem(db, job.data.runId, jobKey, { status: "failed", error: error instanceof Error ? error.message : "Unknown ingestion error" });
    throw error;
  }
}
