import { revalidateTag } from "next/cache";
import { z } from "zod";

import { isAdminRequest } from "@/lib/admin-auth";
import { ensureAppIndexes, getDb } from "@/lib/db";
import type { CuratedCollection, TrendingContentItem } from "@/lib/data/types";

const refSchema = z.object({ entityType: z.enum(["series", "movie", "person"]), entityId: z.string().min(1) });
const dataSchema = z.object({ slug: z.string().trim().min(1).max(180).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/), title: z.string().trim().min(1).max(160), description: z.string().trim().max(500).optional(), enabled: z.boolean(), order: z.number().int().min(0).max(10000), entityRefs: z.array(refSchema).max(40) });
const unauthorized = () => Response.json({ error: "Forbidden" }, { status: 403 });

async function payload() {
  const db = await getDb();
  const [collections, series, movies, people] = await Promise.all([
    db.collection<CuratedCollection>("collections").find({}, { projection: { _id: 0 } }).sort({ order: 1, title: 1 }).toArray(),
    db.collection("series").find({}, { projection: { _id: 0, id: 1, publicId: 1, slug: 1, title: 1, posterUrl: 1, network: 1 } }).sort({ title: 1 }).limit(500).toArray(),
    db.collection("movies").find({}, { projection: { _id: 0, id: 1, publicId: 1, slug: 1, title: 1, posterUrl: 1, studio: 1 } }).sort({ title: 1 }).limit(500).toArray(),
    db.collection("people").find({}, { projection: { _id: 0, id: 1, publicId: 1, slug: 1, name: 1, photoUrl: 1, country: 1 } }).sort({ name: 1 }).limit(500).toArray(),
  ]);
  const options: TrendingContentItem[] = [
    ...series.map((item) => ({ entityType: "series" as const, id: String(item.id), publicId: String(item.publicId), slug: String(item.slug), title: String(item.title), imageUrl: item.posterUrl as string | undefined, subtitle: item.network as string | undefined, views: 0, likes: 0, score: 0 })),
    ...movies.map((item) => ({ entityType: "movie" as const, id: String(item.id), publicId: String(item.publicId), slug: String(item.slug), title: String(item.title), imageUrl: item.posterUrl as string | undefined, subtitle: item.studio as string | undefined, views: 0, likes: 0, score: 0 })),
    ...people.map((item) => ({ entityType: "person" as const, id: String(item.id), publicId: String(item.publicId), slug: String(item.slug), title: String(item.name), imageUrl: item.photoUrl as string | undefined, subtitle: item.country as string | undefined, views: 0, likes: 0, score: 0 })),
  ];
  return { collections, options };
}

export async function GET() { if (!(await isAdminRequest())) return unauthorized(); return Response.json(await payload()); }

export async function POST(request: Request) {
  if (!(await isAdminRequest())) return unauthorized();
  const parsed = dataSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Please check the collection details." }, { status: 400 });
  await ensureAppIndexes();
  const now = new Date();
  const document: CuratedCollection = { ...parsed.data, description: parsed.data.description || undefined, id: crypto.randomUUID(), createdAt: now, updatedAt: now };
  try { await (await getDb()).collection<CuratedCollection>("collections").insertOne(document); } catch (error) { if ((error as { code?: number }).code === 11000) return Response.json({ error: "That collection URL is already in use." }, { status: 409 }); throw error; }
  revalidateTag("homepage-collections", "max");
  return Response.json({ item: document }, { status: 201 });
}

export async function PATCH(request: Request) {
  if (!(await isAdminRequest())) return unauthorized();
  const parsed = z.object({ id: z.string().min(1), data: dataSchema }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Please check the collection details." }, { status: 400 });
  try {
    const item = await (await getDb()).collection<CuratedCollection>("collections").findOneAndUpdate({ id: parsed.data.id }, { $set: { ...parsed.data.data, description: parsed.data.data.description || undefined, updatedAt: new Date() } }, { returnDocument: "after", projection: { _id: 0 } });
    if (!item) return Response.json({ error: "Collection not found" }, { status: 404 });
    revalidateTag("homepage-collections", "max"); return Response.json({ item });
  } catch (error) { if ((error as { code?: number }).code === 11000) return Response.json({ error: "That collection URL is already in use." }, { status: 409 }); throw error; }
}

export async function DELETE(request: Request) {
  if (!(await isAdminRequest())) return unauthorized();
  const parsed = z.object({ id: z.string().min(1) }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid collection" }, { status: 400 });
  const result = await (await getDb()).collection("collections").deleteOne({ id: parsed.data.id });
  if (!result.deletedCount) return Response.json({ error: "Collection not found" }, { status: 404 });
  revalidateTag("homepage-collections", "max"); return Response.json({ ok: true });
}
