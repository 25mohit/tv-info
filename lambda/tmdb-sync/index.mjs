import { MongoClient } from "mongodb";

const RETENTION_DAYS = 90;
const SEARCH_CACHE_HOURS = 24;
const TMDB_BASE_URL = "https://api.themoviedb.org/3";
let mongoPromise;
let indexesPromise;

function required(name) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required.`);
  return value;
}

function boundedInteger(name, fallback, minimum, maximum) {
  const value = Number(process.env[name] ?? fallback);
  return Number.isInteger(value) ? Math.min(maximum, Math.max(minimum, value)) : fallback;
}

async function database() {
  if (!mongoPromise) {
    const client = new MongoClient(required("MONGODB_URI"), {
      maxPoolSize: 2,
      minPoolSize: 0,
      serverSelectionTimeoutMS: 10_000,
      connectTimeoutMS: 10_000,
    });
    mongoPromise = client.connect().catch((error) => {
      mongoPromise = undefined;
      throw error;
    });
  }
  const client = await mongoPromise;
  return client.db(process.env.MONGODB_DB_NAME?.trim() || undefined);
}

async function ensureTtlIndex(db, collectionName) {
  const collection = db.collection(collectionName);
  try {
    await collection.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  } catch (error) {
    if (error?.code !== 85 && error?.codeName !== "IndexOptionsConflict") throw error;

    const existing = (await collection.indexes()).find(
      (index) => index.name === "expiresAt_1" && index.expireAfterSeconds !== 0,
    );
    if (!existing) throw error;

    // Older deployments created this as a normal, non-unique index. Replacing
    // it is safe: it is used only to expire audit logs, not to enforce data
    // integrity. MongoDB readWrite users can manage indexes without dbAdmin.
    await collection.dropIndex(existing.name);
    await collection.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  }
}

async function ensureIndexes(db) {
  indexesPromise ??= Promise.all([
    ensureTtlIndex(db, "tmdbApiRequests"),
    ensureTtlIndex(db, "tmdbSearchCache"),
  ])
    .then(() => Promise.all([
      db.collection("tmdbImportRuns").createIndex({ runId: 1 }, { unique: true }),
      db.collection("tmdbImportRuns").createIndex({ startedAt: -1 }),
      db.collection("tmdbImportItems").createIndex({ runId: 1, jobKey: 1 }, { unique: true }),
      db.collection("tmdbApiRequests").createIndex({ runId: 1, requestedAt: -1 }),
      db.collection("tmdbUsageDaily").createIndex({ day: 1 }, { unique: true }),
      db.collection("tmdbSearchCache").createIndex({ normalizedQuery: 1 }, { unique: true }),
      db.collection("tmdbSearchUsageDaily").createIndex({ day: 1 }, { unique: true }),
    ]))
    .catch((error) => {
      indexesPromise = undefined;
      throw error;
    });
  await indexesPromise;
}

const now = () => new Date();
const expiresAt = () => new Date(Date.now() + RETENTION_DAYS * 86_400_000);
const safeError = (error) => (error instanceof Error ? error.message : String(error)).replace(/[\r\n]+/g, " ").slice(0, 500);
const slugify = (value) => value.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || "untitled";
const image = (path, size) => path ? `https://image.tmdb.org/t/p/${size}${path}` : undefined;

function seriesStatus(value) {
  if (["Ended", "Canceled"].includes(value)) return "ended";
  if (["In Production", "Planned", "Pilot"].includes(value)) return "upcoming";
  return "airing";
}

function industryTags(kind, countries, language, genres) {
  const tags = new Set();
  const has = (country) => countries.includes(country);
  if (has("US")) { tags.add("hollywood"); tags.add(kind === "series" ? "american-tv" : "american-cinema"); }
  if (has("GB")) tags.add(kind === "series" ? "british-tv" : "british-cinema");
  if (has("IN")) {
    tags.add(kind === "series" ? "indian-tv" : "indian-cinema");
    const labels = { hi: "bollywood", te: "tollywood", ta: "kollywood", ml: "mollywood", kn: "sandalwood" };
    if (labels[language]) tags.add(labels[language]);
  }
  if (has("KR")) tags.add(kind === "series" ? "k-drama" : "korean-cinema");
  if (has("JP")) { tags.add(kind === "series" ? "japanese-tv" : "japanese-cinema"); if (genres.includes("animation")) tags.add("anime"); }
  return [...tags];
}

async function incrementRun(db, runId, increments) {
  await db.collection("tmdbImportRuns").updateOne(
    { runId },
    {
      $inc: Object.fromEntries(Object.entries(increments).map(([key, value]) => [`counters.${key}`, value])),
      $set: { updatedAt: now(), status: "running" },
    },
  );
}

async function recordRequest(db, { runId, jobId, entityType, tmdbId, endpoint, status, successful, rateLimited, attempt, durationMs, responseBytes, error, trackRun = true }) {
  const requestedAt = now();
  const day = requestedAt.toISOString().slice(0, 10);
  await Promise.all([
    db.collection("tmdbApiRequests").insertOne({
      requestId: `request_${crypto.randomUUID()}`,
      runId, jobId, entityType, tmdbId, endpoint, status, successful, rateLimited,
      attempt, durationMs, responseBytes, requestedAt, error, expiresAt: expiresAt(),
    }),
    db.collection("tmdbUsageDaily").updateOne(
      { day },
      {
        $setOnInsert: { day, createdAt: requestedAt },
        $set: { updatedAt: requestedAt },
        $inc: { requests: 1, successful: successful ? 1 : 0, failed: successful ? 0 : 1, rateLimited: rateLimited ? 1 : 0, bytes: responseBytes, durationMs },
      },
      { upsert: true },
    ),
    trackRun ? incrementRun(db, runId, { apiRequests: 1 }) : Promise.resolve(),
    jobId ? db.collection("tmdbImportItems").updateOne({ runId, jobId }, { $inc: { apiRequests: 1 }, $set: { updatedAt: requestedAt } }) : Promise.resolve(),
  ]);
}

async function tmdbJson(db, context, path, query = {}) {
  const token = process.env.TMDB_API_TOKEN?.trim();
  const apiKey = process.env.TMDB_API_KEY?.trim();
  if (!token && !apiKey) throw new Error("TMDB_API_TOKEN or TMDB_API_KEY is required.");
  const url = new URL(`${TMDB_BASE_URL}${path}`);
  for (const [key, value] of Object.entries(query)) url.searchParams.set(key, String(value));
  if (!token && apiKey) url.searchParams.set("api_key", apiKey);
  const requestsPerSecond = boundedInteger("TMDB_REQUESTS_PER_SECOND", 4, 1, 10);
  await new Promise((resolve) => setTimeout(resolve, Math.ceil(1000 / requestsPerSecond)));

  let lastError;
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const started = Date.now();
    let response;
    let bytes = 0;
    try {
      response = await fetch(url, {
        headers: { accept: "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
        signal: AbortSignal.timeout(15_000),
      });
      const body = await response.text();
      bytes = Buffer.byteLength(body);
      const successful = response.ok;
      await recordRequest(db, {
        ...context, endpoint: path, status: response.status, successful,
        rateLimited: response.status === 429, attempt, durationMs: Date.now() - started, responseBytes: bytes,
        error: successful ? undefined : `TMDB returned ${response.status}`,
      });
      if (successful) return JSON.parse(body);
      lastError = new Error(`TMDB ${path} returned ${response.status}.`);
      if (response.status !== 429 && response.status < 500) break;
    } catch (error) {
      lastError = error;
      await recordRequest(db, {
        ...context, endpoint: path, status: response?.status ?? 0, successful: false,
        rateLimited: response?.status === 429, attempt, durationMs: Date.now() - started,
        responseBytes: bytes, error: safeError(error),
      });
    }
    await new Promise((resolve) => setTimeout(resolve, 500 * attempt));
  }
  throw lastError ?? new Error(`TMDB ${path} failed.`);
}

async function acquireDailyLock(db, day, invocationId) {
  const key = `tmdb-daily:${day}`;
  const date = now();
  try {
    const result = await db.collection("automationLocks").findOneAndUpdate(
      {
        _id: key,
        $or: [
          { status: { $in: ["failed"] } },
          { lockedUntil: { $lte: date } },
        ],
      },
      {
        $set: { status: "running", invocationId, startedAt: date, updatedAt: date, lockedUntil: new Date(date.getTime() + 10 * 60_000) },
        $unset: { error: "", finishedAt: "" },
      },
      { upsert: true, returnDocument: "after" },
    );
    return result ? key : null;
  } catch (error) {
    if (error?.code === 11000) return null;
    throw error;
  }
}

async function discover(db, runId, limit) {
  const end = new Date();
  const start = new Date(end.getTime() - 86_400_000);
  const dates = { start_date: start.toISOString().slice(0, 10), end_date: end.toISOString().slice(0, 10), page: 1 };
  const each = Math.max(1, Math.ceil(limit / 2));
  const [series, movies] = await Promise.all([
    tmdbJson(db, { runId, entityType: "series" }, "/tv/changes", dates),
    tmdbJson(db, { runId, entityType: "movie" }, "/movie/changes", dates),
  ]);
  const items = [
    ...(series.results ?? []).slice(0, each).map(({ id }) => ({ entityType: "series", tmdbId: id })),
    ...(movies.results ?? []).slice(0, each).map(({ id }) => ({ entityType: "movie", tmdbId: id })),
  ].slice(0, limit);
  await incrementRun(db, runId, { discovered: items.length, queued: items.length });
  return items;
}

async function saveEntity(db, entityType, item) {
  const collection = entityType === "series" ? "series" : "movies";
  const existing = await db.collection(collection).findOne({ tmdbId: item.id });
  if (item.adult === true) return { operation: "skipped", title: item.name ?? item.title, reason: "adult-content" };
  const genres = (item.genres ?? []).map((genre) => slugify(genre.name));
  const countries = (item.origin_country?.length ? item.origin_country : item.production_countries?.map((country) => country.iso_3166_1)) ?? existing?.originCountries ?? [];
  const common = {
    id: existing?.id ?? `tmdb-${entityType === "series" ? "tv" : "movie"}-${item.id}`,
    publicId: existing?.publicId ?? `${entityType === "series" ? "ser" : "mov"}_${crypto.randomUUID().replaceAll("-", "").slice(0, 11)}`,
    slug: slugify(item.name ?? item.title),
    title: item.name ?? item.title,
    overview: item.overview ?? "",
    genres,
    posterUrl: image(item.poster_path, "w500"),
    backdropUrl: image(item.backdrop_path, "original"),
    rating: item.vote_average,
    runtimeMinutes: entityType === "series" ? item.episode_run_time?.[0] : item.runtime,
    language: item.original_language,
    originCountries: countries,
    productionCountries: item.production_countries?.map((country) => country.iso_3166_1) ?? [],
    productionCompanies: item.production_companies?.map((company) => company.name) ?? [],
    spokenLanguages: item.spoken_languages?.map((language) => language.iso_639_1 || language.english_name || language.name).filter(Boolean) ?? [],
    industryTags: [...new Set([...(existing?.industryTags ?? []), ...industryTags(entityType, countries, item.original_language, genres)])],
    tmdbId: item.id,
    source: "tmdb-lambda",
    updatedAt: now(),
  };
  const document = entityType === "series"
    ? { ...common, status: seriesStatus(item.status), firstAirDate: item.first_air_date || undefined, lastAirDate: item.last_air_date || undefined, network: item.networks?.[0]?.name, officialSite: item.homepage || undefined, seasonCount: item.number_of_seasons ?? 0, episodeCount: item.number_of_episodes ?? 0 }
    : { ...common, status: ["Planned", "In Production", "Post Production"].includes(item.status) ? "upcoming" : "released", releaseDate: item.release_date || undefined, studio: item.production_companies?.[0]?.name };
  await db.collection(collection).updateOne(
    { tmdbId: item.id },
    { $set: document, $setOnInsert: { createdAt: now() } },
    { upsert: true },
  );
  return { operation: existing ? "updated" : "created", title: document.title, document };
}

function personGender(value) {
  if (value === 1) return "Female";
  if (value === 2) return "Male";
  if (value === 3) return "Non-binary";
  return undefined;
}

async function savePerson(db, item) {
  const existing = await db.collection("people").findOne({ tmdbId: item.id });
  if (item.adult === true) return { operation: "skipped", reason: "adult-content" };
  const document = {
    id: existing?.id ?? `tmdb-person-${item.id}`,
    publicId: existing?.publicId ?? `per_${crypto.randomUUID().replaceAll("-", "").slice(0, 11)}`,
    slug: slugify(item.name),
    name: item.name,
    bio: item.biography || undefined,
    birthDate: item.birthday || undefined,
    deathDate: item.deathday || undefined,
    country: item.place_of_birth?.split(",").at(-1)?.trim() || undefined,
    gender: personGender(item.gender),
    photoUrl: image(item.profile_path, "w500"),
    tmdbId: item.id,
    source: "tmdb-search",
    updatedAt: now(),
  };
  await db.collection("people").updateOne(
    { tmdbId: item.id },
    { $set: document, $setOnInsert: { createdAt: now() } },
    { upsert: true },
  );
  return { operation: existing ? "updated" : "created", document };
}

function normalizeSearchQuery(value) {
  return String(value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ")
    .slice(0, 100);
}

async function searchTmdbAndImport(db, query) {
  const normalizedQuery = normalizeSearchQuery(query);
  const empty = { series: [], people: [], movies: [] };
  if (normalizedQuery.length < 3) return { query: normalizedQuery, results: empty, source: "invalid" };

  const cached = await db.collection("tmdbSearchCache").findOne({
    normalizedQuery,
    expiresAt: { $gt: now() },
  });
  if (cached?.results) return { query: normalizedQuery, results: cached.results, source: "cache" };

  const day = now().toISOString().slice(0, 10);
  const maxQueries = boundedInteger("TMDB_SEARCH_DAILY_MAX_QUERIES", 50, 1, 200);
  const usage = await db.collection("tmdbSearchUsageDaily").findOneAndUpdate(
    { day },
    {
      $setOnInsert: { day, createdAt: now() },
      $set: { updatedAt: now() },
      $inc: { queries: 1 },
    },
    { upsert: true, returnDocument: "after" },
  );
  if ((usage?.queries ?? 0) > maxQueries) {
    return { query: normalizedQuery, results: empty, source: "daily-limit" };
  }

  const runId = `search_${crypto.randomUUID()}`;
  const response = await tmdbJson(
    db,
    { runId, trackRun: false },
    "/search/multi",
    { query: normalizedQuery, include_adult: "false", language: "en-US", page: 1 },
  );
  const candidates = (response.results ?? [])
    .filter((item) => ["tv", "movie", "person"].includes(item.media_type) && item.adult !== true)
    .slice(0, 6);
  const results = { series: [], people: [], movies: [] };

  for (const candidate of candidates) {
    try {
      if (candidate.media_type === "tv") {
        const details = await tmdbJson(db, { runId, entityType: "series", tmdbId: candidate.id, trackRun: false }, `/tv/${candidate.id}`);
        const saved = await saveEntity(db, "series", details);
        if (saved.document) results.series.push(saved.document);
      } else if (candidate.media_type === "movie") {
        const details = await tmdbJson(db, { runId, entityType: "movie", tmdbId: candidate.id, trackRun: false }, `/movie/${candidate.id}`);
        const saved = await saveEntity(db, "movie", details);
        if (saved.document) results.movies.push(saved.document);
      } else {
        const details = await tmdbJson(db, { runId, entityType: "person", tmdbId: candidate.id, trackRun: false }, `/person/${candidate.id}`);
        const saved = await savePerson(db, details);
        if (saved.document) results.people.push(saved.document);
      }
    } catch (error) {
      console.error("TMDB search import failed", candidate.media_type, candidate.id, safeError(error));
    }
  }

  const expiresAt = new Date(Date.now() + SEARCH_CACHE_HOURS * 60 * 60_000);
  await db.collection("tmdbSearchCache").updateOne(
    { normalizedQuery },
    {
      $set: { normalizedQuery, results, updatedAt: now(), expiresAt },
      $setOnInsert: { createdAt: now() },
    },
    { upsert: true },
  );
  return { query: normalizedQuery, results, source: "tmdb" };
}

async function processItem(db, runId, descriptor) {
  const { entityType, tmdbId } = descriptor;
  const jobId = `job_${crypto.randomUUID()}`;
  const jobKey = `${entityType}:${tmdbId}`;
  const startedAt = now();
  await db.collection("tmdbImportItems").updateOne(
    { runId, jobKey },
    {
      $setOnInsert: { createdAt: startedAt, apiRequests: 0 },
      $set: { runId, jobId, jobKey, entityType, tmdbId, status: "processing", stage: "fetch-details", startedAt, updatedAt: startedAt },
      $inc: { attempts: 1 },
    },
    { upsert: true },
  );
  try {
    const data = await tmdbJson(db, { runId, jobId, entityType, tmdbId }, entityType === "series" ? `/tv/${tmdbId}` : `/movie/${tmdbId}`);
    const result = await saveEntity(db, entityType, data);
    const finishedAt = now();
    await db.collection("tmdbImportItems").updateOne(
      { runId, jobKey },
      { $set: { status: result.operation === "skipped" ? "skipped" : "completed", operation: result.operation, title: result.title, stage: "finished", fetched: { details: 1 }, finishedAt, updatedAt: finishedAt, durationMs: finishedAt.getTime() - startedAt.getTime(), ...(result.reason ? { error: result.reason } : {}) } },
    );
    await incrementRun(db, runId, { [result.operation]: 1, [result.operation === "skipped" ? "skipped" : "completed"]: 1 });
  } catch (error) {
    const finishedAt = now();
    await db.collection("tmdbImportItems").updateOne(
      { runId, jobKey },
      { $set: { status: "failed", stage: "failed", error: safeError(error), finishedAt, updatedAt: finishedAt, durationMs: finishedAt.getTime() - startedAt.getTime() } },
    );
    await incrementRun(db, runId, { failed: 1 });
  }
}

export async function handler(event, context) {
  const db = await database();
  await ensureIndexes(db);
  if (event?.action === "search") return searchTmdbAndImport(db, event.query);
  const day = now().toISOString().slice(0, 10);
  const lockId = await acquireDailyLock(db, day, context?.awsRequestId ?? crypto.randomUUID());
  if (!lockId) return { skipped: true, reason: "Daily sync already ran or is currently running." };

  const runId = `run_${crypto.randomUUID()}`;
  const startedAt = now();
  const maxItems = boundedInteger("TMDB_DAILY_MAX_ITEMS", 10, 1, 50);
  await db.collection("tmdbImportRuns").insertOne({
    runId, type: "daily-changes", status: "running", trigger: "schedule",
    filters: { maxItems, event: event?.["detail-type"] ?? "scheduled" },
    counters: { discovered: 0, queued: 0, created: 0, updated: 0, skipped: 0, completed: 0, failed: 0, apiRequests: 0 },
    discoveryComplete: false, startedAt, updatedAt: startedAt,
  });

  try {
    const items = await discover(db, runId, maxItems);
    await db.collection("tmdbImportRuns").updateOne({ runId }, { $set: { discoveryComplete: true, updatedAt: now() } });
    for (const item of items) await processItem(db, runId, item);
    const run = await db.collection("tmdbImportRuns").findOne({ runId });
    const finishedAt = now();
    const status = (run?.counters?.failed ?? 0) > 0 ? "completed-with-errors" : "completed";
    await Promise.all([
      db.collection("tmdbImportRuns").updateOne({ runId }, { $set: { status, finishedAt, updatedAt: finishedAt } }),
      db.collection("automationLocks").updateOne({ _id: lockId }, { $set: { status: "completed", runId, summary: run?.counters, finishedAt, updatedAt: finishedAt }, $unset: { lockedUntil: "" } }),
    ]);
    return { runId, status, counters: run?.counters };
  } catch (error) {
    const finishedAt = now();
    const message = safeError(error);
    await Promise.all([
      db.collection("tmdbImportRuns").updateOne({ runId }, { $set: { status: "failed", error: message, finishedAt, updatedAt: finishedAt } }),
      db.collection("automationLocks").updateOne({ _id: lockId }, { $set: { status: "failed", runId, error: message, finishedAt, updatedAt: finishedAt }, $unset: { lockedUntil: "" } }),
    ]);
    throw error;
  }
}
