import { headers } from "next/headers";
import { z } from "zod";

import { getAuth } from "@/lib/auth";
import { getDb, isDatabaseConfigured } from "@/lib/db";

const watchStatus = z.enum(["watching", "planned", "completed"]);
const entrySchema = z.object({
  seriesId: z.string().min(1).max(120),
  slug: z.string().min(1).max(160),
  publicId: z.string().min(1).max(64).optional(),
  title: z.string().min(1).max(240),
  posterUrl: z.string().url().optional(),
  status: watchStatus.default("planned"),
  addedAt: z.number().int().positive().optional(),
});

async function userId(): Promise<string | null> {
  if (!isDatabaseConfigured()) return null;
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: await headers() });
  return session?.user.id ?? null;
}

const unauthorized = () =>
  Response.json({ error: "Sign in to sync your watchlist." }, { status: 401 });

export async function GET() {
  const id = await userId();
  if (!id) return unauthorized();
  const db = await getDb();
  const entries = await db
    .collection("watchlist")
    .find({ userId: id }, { projection: { _id: 0, userId: 0, updatedAt: 0 } })
    .sort({ addedAt: -1 })
    .toArray();
  return Response.json({ entries });
}

export async function POST(request: Request) {
  const id = await userId();
  if (!id) return unauthorized();
  const body = await request.json().catch(() => null);
  const parsed = z
    .union([entrySchema, z.object({ entries: z.array(entrySchema).max(500) })])
    .safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: "Invalid watchlist entry", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const entries = "entries" in parsed.data ? parsed.data.entries : [parsed.data];
  const db = await getDb();
  const now = new Date();
  if (entries.length) {
    await db.collection("watchlist").bulkWrite(
      entries.map((entry) => {
        const { addedAt, ...entryData } = entry;
        return {
          updateOne: {
            filter: { userId: id, seriesId: entry.seriesId },
            update: {
              $set: { ...entryData, userId: id, updatedAt: now },
              $setOnInsert: { addedAt: addedAt ?? Date.now() },
            },
            upsert: true,
          },
        };
      }),
    );
  }
  return Response.json({ ok: true }, { status: 201 });
}

export async function PATCH(request: Request) {
  const id = await userId();
  if (!id) return unauthorized();
  const parsed = z
    .object({ seriesId: z.string().min(1), status: watchStatus })
    .safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Invalid status update" }, { status: 400 });
  }
  const db = await getDb();
  const result = await db.collection("watchlist").updateOne(
    { userId: id, seriesId: parsed.data.seriesId },
    { $set: { status: parsed.data.status, updatedAt: new Date() } },
  );
  return result.matchedCount
    ? Response.json({ ok: true })
    : Response.json({ error: "Entry not found" }, { status: 404 });
}

export async function DELETE(request: Request) {
  const id = await userId();
  if (!id) return unauthorized();
  const url = new URL(request.url);
  const seriesId = url.searchParams.get("seriesId");
  if (!seriesId) {
    return Response.json({ error: "seriesId is required" }, { status: 400 });
  }
  const db = await getDb();
  await db.collection("watchlist").deleteOne({ userId: id, seriesId });
  return Response.json({ ok: true });
}
