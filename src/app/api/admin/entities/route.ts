import { revalidateTag } from "next/cache";
import { z } from "zod";

import { isAdminRequest } from "@/lib/admin-auth";
import { ensureAppIndexes, getDb } from "@/lib/db";
import { createPublicId } from "@/lib/public-id";
import type { CuratedCollection } from "@/lib/data/types";

const entityType = z.enum(["series", "person", "movie"]);
const optionalUrl = z.union([z.string().url(), z.literal("")]).optional();
const optionalDate = z.union([z.iso.date(), z.literal("")]).optional();
const base = {
  slug: z.string().trim().min(1).max(180),
};
const stringList = z.array(z.string().trim().min(1).max(160)).max(50).optional();
const seriesSchema = z.object({
  ...base,
  title: z.string().trim().min(1).max(240),
  overview: z.string().trim().min(1).max(10000),
  status: z.enum(["airing", "ended", "upcoming"]),
  firstAirDate: optionalDate,
  lastAirDate: optionalDate,
  network: z.string().trim().max(160).optional(),
  officialSite: optionalUrl,
  genres: z.array(z.string().trim().min(1).max(80)).max(30),
  posterUrl: optionalUrl,
  backdropUrl: optionalUrl,
  rating: z.number().min(0).max(10).optional(),
  runtimeMinutes: z.number().int().min(1).max(1000).optional(),
  seasonCount: z.number().int().min(0).max(1000),
  episodeCount: z.number().int().min(0).max(100000),
  language: z.string().trim().max(80).optional(),
  originCountries: stringList,
  productionCountries: stringList,
  productionCompanies: stringList,
  spokenLanguages: stringList,
  industryTags: stringList,
  tmdbId: z.number().int().positive().optional(),
});
const personSchema = z.object({
  ...base,
  name: z.string().trim().min(1).max(240),
  bio: z.string().trim().max(10000).optional(),
  birthDate: optionalDate,
  deathDate: optionalDate,
  country: z.string().trim().max(120).optional(),
  gender: z.string().trim().max(80).optional(),
  photoUrl: optionalUrl,
  tmdbId: z.number().int().positive().optional(),
});
const movieSchema = z.object({
  ...base,
  title: z.string().trim().min(1).max(240),
  overview: z.string().trim().min(1).max(10000),
  status: z.enum(["released", "upcoming"]),
  releaseDate: optionalDate,
  studio: z.string().trim().max(160).optional(),
  genres: z.array(z.string().trim().min(1).max(80)).max(30),
  posterUrl: optionalUrl,
  backdropUrl: optionalUrl,
  rating: z.number().min(0).max(10).optional(),
  runtimeMinutes: z.number().int().min(1).max(1000).optional(),
  language: z.string().trim().max(80).optional(),
  originCountries: stringList,
  productionCountries: stringList,
  productionCompanies: stringList,
  spokenLanguages: stringList,
  industryTags: stringList,
  tmdbId: z.number().int().positive().optional(),
});

const config = {
  series: { collection: "series", schema: seriesSchema, kind: "series" as const, label: "title" },
  person: { collection: "people", schema: personSchema, kind: "person" as const, label: "name" },
  movie: { collection: "movies", schema: movieSchema, kind: "movie" as const, label: "title" },
};

const unauthorized = () => Response.json({ error: "Forbidden" }, { status: 403 });
const cleanEmpty = (data: Record<string, unknown>) => Object.fromEntries(
  Object.entries(data).filter(([, value]) => value !== "" && value !== undefined),
);

function cacheTags(type: z.infer<typeof entityType>, id?: string) {
  revalidateTag(type === "person" ? "people" : `${type}s`, "max");
  if (id) revalidateTag(`${type}:${id}`, "max");
}

export async function GET(request: Request) {
  if (!(await isAdminRequest())) return unauthorized();
  const url = new URL(request.url);
  const parsedType = entityType.safeParse(url.searchParams.get("type"));
  if (!parsedType.success) return Response.json({ error: "Invalid entity type" }, { status: 400 });
  const q = (url.searchParams.get("q") ?? "").trim();
  const requestedPage = Number.parseInt(url.searchParams.get("page") ?? "1", 10);
  const requestedPageSize = Number.parseInt(url.searchParams.get("pageSize") ?? "20", 10);
  const requestedSort = url.searchParams.get("sort");
  const sort = ["record", "views", "likes"].includes(requestedSort ?? "")
    ? (requestedSort as "record" | "views" | "likes")
    : "record";
  const direction = url.searchParams.get("direction") === "desc" ? -1 : 1;
  const pageSize = Number.isFinite(requestedPageSize)
    ? Math.min(100, Math.max(10, requestedPageSize))
    : 20;
  const current = config[parsedType.data];
  const pattern = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const filter = q ? { [current.label]: { $regex: pattern, $options: "i" } } : {};
  const db = await getDb();
  const collection = db.collection(current.collection);
  const total = await collection.countDocuments(filter);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(
    Math.max(1, Number.isFinite(requestedPage) ? requestedPage : 1),
    totalPages,
  );
  const metricSort = sort === "views" ? "analytics.views" : "analytics.likes";
  const sortSpec = sort === "record"
    ? { [current.label]: direction }
    : { [metricSort]: direction, [current.label]: 1 };
  const items = await collection.aggregate([
    { $match: filter },
    {
      $lookup: {
        from: "pageViews",
        let: { catalogId: "$id" },
        pipeline: [
          { $match: { entityType: parsedType.data } },
          { $match: { $expr: { $eq: ["$entityId", "$$catalogId"] } } },
          { $count: "count" },
        ],
        as: "viewMetric",
      },
    },
    {
      $lookup: {
        from: "likes",
        let: { catalogId: "$id" },
        pipeline: [
          { $match: { entityType: parsedType.data } },
          { $match: { $expr: { $eq: ["$entityId", "$$catalogId"] } } },
          { $count: "count" },
        ],
        as: "likeMetric",
      },
    },
    {
      $set: {
        analytics: {
          views: { $ifNull: [{ $first: "$viewMetric.count" }, 0] },
          likes: { $ifNull: [{ $first: "$likeMetric.count" }, 0] },
        },
      },
    },
    { $sort: sortSpec },
    { $skip: (page - 1) * pageSize },
    { $limit: pageSize },
    { $unset: ["_id", "viewMetric", "likeMetric"] },
  ]).toArray();
  return Response.json({
    items,
    pagination: { page, pageSize, total, totalPages },
  });
}

export async function POST(request: Request) {
  if (!(await isAdminRequest())) return unauthorized();
  const body = await request.json().catch(() => null);
  const envelope = z.object({ entityType, data: z.record(z.string(), z.unknown()) }).safeParse(body);
  if (!envelope.success) return Response.json({ error: "Invalid entity" }, { status: 400 });
  const current = config[envelope.data.entityType];
  const parsed = current.schema.safeParse(envelope.data.data);
  if (!parsed.success) return Response.json({ error: "Please check the required fields.", details: parsed.error.flatten() }, { status: 400 });
  await ensureAppIndexes();
  const id = crypto.randomUUID();
  const document = { ...cleanEmpty(parsed.data), id, publicId: createPublicId(current.kind), createdAt: new Date(), updatedAt: new Date() };
  await (await getDb()).collection(current.collection).insertOne(document);
  cacheTags(envelope.data.entityType, id);
  return Response.json({ item: document }, { status: 201 });
}

export async function PATCH(request: Request) {
  if (!(await isAdminRequest())) return unauthorized();
  const body = await request.json().catch(() => null);
  const envelope = z.object({ entityType, id: z.string().min(1), data: z.record(z.string(), z.unknown()) }).safeParse(body);
  if (!envelope.success) return Response.json({ error: "Invalid entity" }, { status: 400 });
  const current = config[envelope.data.entityType];
  const parsed = current.schema.safeParse(envelope.data.data);
  if (!parsed.success) return Response.json({ error: "Please check the required fields.", details: parsed.error.flatten() }, { status: 400 });
  const unset = Object.fromEntries(
    Object.entries(parsed.data)
      .filter(([, value]) => value === "" || value === undefined)
      .map(([key]) => [key, ""]),
  );
  const result = await (await getDb()).collection(current.collection).findOneAndUpdate(
    { id: envelope.data.id },
    {
      $set: { ...cleanEmpty(parsed.data), updatedAt: new Date() },
      ...(Object.keys(unset).length ? { $unset: unset } : {}),
    },
    { returnDocument: "after", projection: { _id: 0 } },
  );
  if (!result) return Response.json({ error: "Entity not found" }, { status: 404 });
  cacheTags(envelope.data.entityType, envelope.data.id);
  return Response.json({ item: result });
}

export async function DELETE(request: Request) {
  if (!(await isAdminRequest())) return unauthorized();
  const parsed = z.object({ entityType, id: z.string().min(1) }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid entity" }, { status: 400 });
  const current = config[parsed.data.entityType];
  const db = await getDb();
  const result = await db.collection(current.collection).deleteOne({ id: parsed.data.id });
  if (!result.deletedCount) return Response.json({ error: "Entity not found" }, { status: 404 });
  if (parsed.data.entityType === "series") {
    await Promise.all([db.collection("seasons").deleteMany({ seriesId: parsed.data.id }), db.collection("episodes").deleteMany({ seriesId: parsed.data.id }), db.collection("credits").deleteMany({ seriesId: parsed.data.id })]);
  } else if (parsed.data.entityType === "movie") {
    await db.collection("credits").deleteMany({
      $or: [
        { movieId: parsed.data.id },
        { entityType: "movie", entityId: parsed.data.id },
      ],
    });
  } else if (parsed.data.entityType === "person") {
    await db.collection("credits").deleteMany({ personId: parsed.data.id });
  }
  await Promise.all([db.collection("pageViews").deleteMany({ entityType: parsed.data.entityType, entityId: parsed.data.id }), db.collection("likes").deleteMany({ entityType: parsed.data.entityType, entityId: parsed.data.id })]);
  await db.collection<CuratedCollection>("collections").updateMany({}, { $pull: { entityRefs: { entityType: parsed.data.entityType, entityId: parsed.data.id } } });
  revalidateTag("homepage-collections", "max");
  cacheTags(parsed.data.entityType, parsed.data.id);
  return Response.json({ ok: true });
}
