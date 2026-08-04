import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createHash, randomBytes } from "node:crypto";

import { MongoClient } from "mongodb";

const uri = process.env.MONGODB_URI?.trim();
if (!uri) throw new Error("MONGODB_URI is required.");

const fixtureDirectory = new URL(
  "../src/lib/data/mock/fixtures/",
  import.meta.url,
);
const collectionNames = [
  "series",
  "seasons",
  "episodes",
  "people",
  "credits",
];

function legacyPublicId(kind, internalId) {
  const prefix = kind === "series" ? "ser" : "prs";
  const digest = createHash("sha256")
    .update(`tvinfo:${kind}:${internalId}`)
    .digest("base64url")
    .slice(0, 11);
  return `${prefix}_${digest}`;
}

const client = new MongoClient(uri, {
  appName: "tvinfo-seed",
  serverSelectionTimeoutMS: 10_000,
});

try {
  await client.connect();
  const db = client.db(process.env.MONGODB_DB_NAME?.trim() || "tvinfo");

  for (const name of collectionNames) {
    const path = fileURLToPath(new URL(`${name}.json`, fixtureDirectory));
    const rawDocuments = JSON.parse(await readFile(path, "utf8"));
    const documents = rawDocuments.map((document) =>
      name === "series" || name === "people"
        ? {
            ...document,
            publicId:
              document.publicId ??
              legacyPublicId(name === "series" ? "series" : "person", document.id),
          }
        : document,
    );
    if (documents.length) {
      await db.collection(name).bulkWrite(
        documents.map((document) => ({
          replaceOne: {
            filter: { id: document.id },
            replacement: document,
            upsert: true,
          },
        })),
      );
    }
    console.log(`${name}: ${documents.length}`);
  }

  for (const [collectionName, kind, prefix] of [
    ["series", "series", "ser"],
    ["people", "person", "prs"],
  ]) {
    const missing = await db
      .collection(collectionName)
      .find({ $or: [{ publicId: { $exists: false } }, { publicId: "" }] })
      .project({ _id: 1 })
      .toArray();
    for (const document of missing) {
      await db.collection(collectionName).updateOne(
        { _id: document._id },
        { $set: { publicId: `${prefix}_${randomBytes(8).toString("base64url")}` } },
      );
    }
    console.log(`${kind} public IDs migrated: ${missing.length}`);
  }

  const germanSeries = new Set(["dark"]);
  await Promise.all(
    (await db.collection("series").find({ slug: { $in: ["breaking-bad","better-call-saul","game-of-thrones","house-of-the-dragon","stranger-things","the-office","parks-and-recreation","the-mandalorian","the-last-of-us","severance","the-bear","dark","succession","true-detective"] } }, { projection: { _id: 0, id: 1, slug: 1 } }).toArray()).map((series) => {
      const isGerman = germanSeries.has(series.slug);
      return db.collection("series").updateOne({ id: series.id }, { $set: { originCountries: [isGerman ? "DE" : "US"], productionCountries: [isGerman ? "DE" : "US"], spokenLanguages: [isGerman ? "de" : "en"], industryTags: [isGerman ? "german-tv" : "hollywood", ...(isGerman ? [] : ["american-tv"])] } });
    }),
  );

  for (const collectionName of ["series", "people", "movies"]) {
    const slugIndex = (await db.collection(collectionName).indexes().catch(() => [])).find(
      (index) => index.name === "slug_1",
    );
    if (slugIndex?.unique) {
      await db.collection(collectionName).dropIndex("slug_1");
    }
  }

  await Promise.all([
    db.collection("series").createIndex({ id: 1 }, { unique: true }),
    db.collection("series").createIndex({ publicId: 1 }, { unique: true }),
    db.collection("series").createIndex({ slug: 1 }),
    db.collection("series").createIndex({ originCountries: 1 }),
    db.collection("series").createIndex({ industryTags: 1 }),
    db.collection("series").createIndex({ language: 1 }),
    db.collection("seasons").createIndex(
      { seriesId: 1, number: 1 },
      { unique: true },
    ),
    db.collection("episodes").createIndex(
      { seriesId: 1, seasonNumber: 1, number: 1 },
      { unique: true },
    ),
    db.collection("people").createIndex({ id: 1 }, { unique: true }),
    db.collection("people").createIndex({ publicId: 1 }, { unique: true }),
    db.collection("people").createIndex({ slug: 1 }),
    db.collection("movies").createIndex({ id: 1 }, { unique: true }),
    db.collection("movies").createIndex({ publicId: 1 }, { unique: true }),
    db.collection("movies").createIndex({ slug: 1 }),
    db.collection("movies").createIndex({ originCountries: 1 }),
    db.collection("movies").createIndex({ industryTags: 1 }),
    db.collection("movies").createIndex({ language: 1 }),
    db.collection("credits").createIndex({ id: 1 }, { unique: true }),
    db.collection("credits").createIndex({ seriesId: 1, kind: 1 }),
    db.collection("credits").createIndex({ personId: 1 }),
    db.collection("pageViews").createIndex(
      { entityType: 1, entityId: 1, viewerKey: 1, day: 1 },
      { unique: true },
    ),
    db.collection("pageViews").createIndex({ viewedAt: -1 }),
    db.collection("pageViews").createIndex({ ipAddress: 1, viewedAt: -1 }),
    db.collection("likes").createIndex(
      { entityType: 1, entityId: 1, userId: 1 },
      { unique: true },
    ),
    db.collection("collections").createIndex({ id: 1 }, { unique: true }),
    db.collection("collections").createIndex({ slug: 1 }, { unique: true }),
    db.collection("collections").createIndex({ enabled: 1, order: 1 }),
  ]);
} finally {
  await client.close();
}
