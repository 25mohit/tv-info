import { MongoClient, type Db } from "mongodb";

let clientPromise: Promise<MongoClient> | undefined;

function getWorkerClient() {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) throw new Error("MONGODB_URI is not configured.");
  if (!clientPromise) {
    clientPromise = new MongoClient(uri, {
      appName: "tvinfo-ingestion-worker",
      maxPoolSize: 10,
      minPoolSize: 0,
      serverSelectionTimeoutMS: 5_000,
    }).connect();
  }
  return clientPromise;
}

export async function getWorkerDb(): Promise<Db> {
  const client = await getWorkerClient();
  return client.db(process.env.MONGODB_DB_NAME?.trim() || "tvinfo");
}

export async function ensureIngestionIndexes() {
  const db = await getWorkerDb();
  for (const name of ["series", "movies"]) {
    const collection = db.collection(name);
    const indexes = await collection.indexes().catch(() => []);
    const textIndex = indexes.find((index) =>
      Object.values(index.key ?? {}).includes("text"),
    );
    if (textIndex?.name && textIndex.language_override !== "textLanguage") {
      await collection.dropIndex(textIndex.name);
    }
  }
  const uniqueNumber = {
    unique: true,
    partialFilterExpression: { tmdbId: { $type: "number" } },
  } as const;
  await Promise.all([
    db.collection("series").createIndex(
      { title: "text", overview: "text" },
      { language_override: "textLanguage" },
    ),
    db.collection("movies").createIndex(
      { title: "text", overview: "text" },
      { language_override: "textLanguage" },
    ),
    db.collection("series").createIndex({ tmdbId: 1 }, uniqueNumber),
    db.collection("movies").createIndex({ tmdbId: 1 }, uniqueNumber),
    db.collection("people").createIndex({ tmdbId: 1 }, uniqueNumber),
    db.collection("seasons").createIndex({ tmdbId: 1 }, uniqueNumber),
    db.collection("episodes").createIndex({ tmdbId: 1 }, uniqueNumber),
    db.collection("seasons").createIndex(
      { seriesId: 1, number: 1 },
      { unique: true },
    ),
    db.collection("episodes").createIndex(
      { seriesId: 1, seasonNumber: 1, number: 1 },
      { unique: true },
    ),
    db.collection("credits").createIndex(
      { tmdbCreditId: 1 },
      {
        unique: true,
        partialFilterExpression: { tmdbCreditId: { $type: "string" } },
      },
    ),
    db.collection("credits").createIndex({ entityType: 1, entityId: 1, kind: 1 }),
    db.collection("credits").createIndex({ movieId: 1, kind: 1 }),
    db.collection("tmdbImportRuns").createIndex({ runId: 1 }, { unique: true }),
    db.collection("tmdbImportRuns").createIndex({ startedAt: -1 }),
    db.collection("tmdbImportItems").createIndex({ runId: 1, jobKey: 1 }, { unique: true }),
    db.collection("tmdbImportItems").createIndex({ runId: 1, status: 1, updatedAt: -1 }),
    db.collection("tmdbImportState").createIndex({ key: 1 }, { unique: true }),
    db.collection("tmdbImportState").createIndex({ entityType: 1, tmdbId: 1 }),
    db.collection("tmdbApiRequests").createIndex({ requestedAt: -1 }),
    db.collection("tmdbApiRequests").createIndex({ runId: 1, requestedAt: -1 }),
    db.collection("tmdbApiRequests").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db.collection("tmdbUsageDaily").createIndex({ day: 1 }, { unique: true }),
  ]);
}

export async function closeWorkerDb() {
  if (!clientPromise) return;
  const client = await clientPromise;
  await client.close();
  clientPromise = undefined;
}
