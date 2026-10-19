import "server-only";

import { MongoClient, type Db } from "mongodb";

const DB_NAME = "tvinfo";

declare global {
  var __tvinfoMongoClientPromise: Promise<MongoClient> | undefined;
  var __tvinfoIndexesPromise: Promise<void> | undefined;
}

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.MONGODB_URI?.trim());
}

function createClient(): MongoClient {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) {
    throw new Error(
      "MONGODB_URI is not configured. Add it to .env.local to enable the backend.",
    );
  }

  return new MongoClient(uri, {
    appName: "tvinfo",
    // Keep the serverless connection footprint small. The client is reused for
    // warm SSR invocations through the global promise above.
    maxPoolSize: 5,
    minPoolSize: 0,
    serverSelectionTimeoutMS: 5_000,
  });
}

export function getMongoClient(): Promise<MongoClient> {
  if (!global.__tvinfoMongoClientPromise) {
    global.__tvinfoMongoClientPromise = createClient().connect().catch((error) => {
      // Do not permanently cache a rejected connection. Atlas allowlist,
      // DNS, VPN, and brief network failures should recover on the next
      // request without requiring the Next.js process to be restarted.
      global.__tvinfoMongoClientPromise = undefined;
      throw error;
    });
  }
  return global.__tvinfoMongoClientPromise;
}

export async function getDb(): Promise<Db> {
  const client = await getMongoClient();
  return client.db(process.env.MONGODB_DB_NAME?.trim() || DB_NAME);
}

async function ensureTtlIndex(db: Db, collectionName: string): Promise<void> {
  const collection = db.collection(collectionName);
  try {
    await collection.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  } catch (error) {
    const conflict = error as { code?: number; codeName?: string };
    if (conflict.code !== 85 && conflict.codeName !== "IndexOptionsConflict") throw error;

    const existing = (await collection.indexes()).find(
      (index) => index.name === "expiresAt_1" && index.expireAfterSeconds !== 0,
    );
    if (!existing?.name) throw error;

    // Legacy deployments used a normal, non-unique expiresAt index. It is
    // solely a log-retention index, so replace it with the intended TTL index.
    await collection.dropIndex(existing.name);
    await collection.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  }
}

async function createAppIndexes(): Promise<void> {
  const db = await getDb();
  for (const name of ["series", "people", "movies"]) {
    const collection = db.collection(name);
    const indexes = await collection.indexes().catch(() => []);
    const slugIndex = indexes.find((index) => index.name === "slug_1");
    if (slugIndex?.unique) await collection.dropIndex("slug_1");
    if (name !== "people") {
      const textIndex = indexes.find((index) =>
        Object.values(index.key ?? {}).includes("text"),
      );
      if (textIndex?.name && textIndex.language_override !== "textLanguage") {
        await collection.dropIndex(textIndex.name);
      }
    }
  }
  await ensureTtlIndex(db, "tmdbApiRequests");
  await ensureTtlIndex(db, "emailMessages");
  await Promise.all([
    db.collection("series").createIndex({ id: 1 }, { unique: true }),
    db.collection("series").createIndex({ publicId: 1 }, { unique: true }),
    db.collection("series").createIndex({ slug: 1 }),
    db.collection("series").createIndex(
      { title: "text", overview: "text" },
      { language_override: "textLanguage" },
    ),
    db.collection("series").createIndex({ originCountries: 1 }),
    db.collection("series").createIndex({ industryTags: 1 }),
    db.collection("series").createIndex({ language: 1 }),
    db.collection("series").createIndex(
      { tmdbId: 1 },
      { unique: true, partialFilterExpression: { tmdbId: { $type: "number" } } },
    ),
    db.collection("seasons").createIndex(
      { seriesId: 1, number: 1 },
      { unique: true },
    ),
    db.collection("seasons").createIndex(
      { tmdbId: 1 },
      { unique: true, partialFilterExpression: { tmdbId: { $type: "number" } } },
    ),
    db.collection("episodes").createIndex(
      { seriesId: 1, seasonNumber: 1, number: 1 },
      { unique: true },
    ),
    db.collection("episodes").createIndex(
      { tmdbId: 1 },
      { unique: true, partialFilterExpression: { tmdbId: { $type: "number" } } },
    ),
    db.collection("people").createIndex({ id: 1 }, { unique: true }),
    db.collection("people").createIndex({ publicId: 1 }, { unique: true }),
    db.collection("people").createIndex({ slug: 1 }),
    db.collection("people").createIndex({ name: "text" }),
    db.collection("people").createIndex(
      { tmdbId: 1 },
      { unique: true, partialFilterExpression: { tmdbId: { $type: "number" } } },
    ),
    db.collection("movies").createIndex({ id: 1 }, { unique: true }),
    db.collection("movies").createIndex({ publicId: 1 }, { unique: true }),
    db.collection("movies").createIndex({ slug: 1 }),
    db.collection("movies").createIndex(
      { title: "text", overview: "text" },
      { language_override: "textLanguage" },
    ),
    db.collection("movies").createIndex({ originCountries: 1 }),
    db.collection("movies").createIndex({ industryTags: 1 }),
    db.collection("movies").createIndex({ language: 1 }),
    db.collection("movies").createIndex(
      { tmdbId: 1 },
      { unique: true, partialFilterExpression: { tmdbId: { $type: "number" } } },
    ),
    db.collection("credits").createIndex({ id: 1 }, { unique: true }),
    db.collection("credits").createIndex({ seriesId: 1, kind: 1 }),
    db.collection("credits").createIndex({ personId: 1 }),
    db.collection("credits").createIndex(
      { tmdbCreditId: 1 },
      {
        unique: true,
        partialFilterExpression: { tmdbCreditId: { $type: "string" } },
      },
    ),
    db.collection("credits").createIndex({ entityType: 1, entityId: 1, kind: 1 }),
    db.collection("credits").createIndex({ movieId: 1, kind: 1 }),
    db.collection("watchlist").createIndex(
      { userId: 1, seriesId: 1 },
      { unique: true },
    ),
    db.collection("pageViews").createIndex(
      { entityType: 1, entityId: 1, viewerKey: 1, day: 1 },
      { unique: true },
    ),
    db.collection("pageViews").createIndex({ viewedAt: -1 }),
    db.collection("pageViews").createIndex({ ipAddress: 1, viewedAt: -1 }),
    db.collection("pageViews").createIndex({ entityType: 1, day: 1 }),
    db.collection("likes").createIndex(
      { entityType: 1, entityId: 1, userId: 1 },
      { unique: true },
    ),
    db.collection("likes").createIndex({ createdAt: -1 }),
    db.collection("collections").createIndex({ id: 1 }, { unique: true }),
    db.collection("collections").createIndex({ slug: 1 }, { unique: true }),
    db.collection("collections").createIndex({ enabled: 1, order: 1 }),
    db.collection("tmdbImportRuns").createIndex({ runId: 1 }, { unique: true }),
    db.collection("tmdbImportRuns").createIndex({ startedAt: -1 }),
    db.collection("tmdbImportItems").createIndex({ runId: 1, jobKey: 1 }, { unique: true }),
    db.collection("tmdbImportItems").createIndex({ runId: 1, status: 1, updatedAt: -1 }),
    db.collection("tmdbImportState").createIndex({ key: 1 }, { unique: true }),
    db.collection("tmdbImportState").createIndex({ entityType: 1, tmdbId: 1 }),
    db.collection("tmdbApiRequests").createIndex({ requestedAt: -1 }),
    db.collection("tmdbApiRequests").createIndex({ runId: 1, requestedAt: -1 }),
    db.collection("tmdbUsageDaily").createIndex({ day: 1 }, { unique: true }),
    db.collection("emailMessages").createIndex({ emailId: 1 }, { unique: true }),
    db.collection("emailMessages").createIndex(
      { providerMessageId: 1 },
      { unique: true, partialFilterExpression: { providerMessageId: { $type: "string" } } },
    ),
    db.collection("emailMessages").createIndex({ createdAt: -1 }),
    db.collection("emailMessages").createIndex({ status: 1, createdAt: -1 }),
    db.collection("emailMessages").createIndex({ type: 1, createdAt: -1 }),
  ]);
}

export async function ensureAppIndexes(): Promise<void> {
  if (!global.__tvinfoIndexesPromise) {
    global.__tvinfoIndexesPromise = createAppIndexes().catch((error) => {
      global.__tvinfoIndexesPromise = undefined;
      throw error;
    });
  }
  return global.__tvinfoIndexesPromise;
}
