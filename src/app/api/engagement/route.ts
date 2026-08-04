import { headers } from "next/headers";
import { revalidateTag } from "next/cache";
import { z } from "zod";

import { entityExists, getEngagementSummary, type EntityType } from "@/lib/analytics";
import { getAuth } from "@/lib/auth";
import { ensureAppIndexes, getDb, isDatabaseConfigured } from "@/lib/db";

const entityTypeSchema = z.enum(["series", "person", "movie"]);

async function sessionUserId() {
  if (!isDatabaseConfigured()) return undefined;
  const session = await (await getAuth()).api.getSession({ headers: await headers() });
  return session?.user.id;
}

export async function GET(request: Request) {
  if (!isDatabaseConfigured()) return Response.json({ views: 0, likes: 0, liked: false });
  const url = new URL(request.url);
  const type = entityTypeSchema.safeParse(url.searchParams.get("type"));
  const entityId = url.searchParams.get("id");
  if (!type.success || !entityId) {
    return Response.json({ error: "Entity is required" }, { status: 400 });
  }
  return Response.json(
    await getEngagementSummary(type.data, entityId, await sessionUserId()),
  );
}

export async function POST(request: Request) {
  const userId = await sessionUserId();
  if (!userId) {
    return Response.json({ error: "Sign in to like this page." }, { status: 401 });
  }
  const parsed = z.object({
    entityType: entityTypeSchema,
    entityId: z.string().min(1).max(160),
    publicId: z.string().min(1).max(64),
  }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid like" }, { status: 400 });
  if (!(await entityExists(parsed.data.entityType, parsed.data.entityId, parsed.data.publicId))) {
    return Response.json({ error: "Entity not found" }, { status: 404 });
  }

  await ensureAppIndexes();
  const db = await getDb();
  const filter = { entityType: parsed.data.entityType, entityId: parsed.data.entityId, userId };
  const existing = await db.collection("likes").findOne(filter);
  if (existing) await db.collection("likes").deleteOne(filter);
  else await db.collection("likes").insertOne({ ...filter, createdAt: new Date() });
  revalidateTag("trending", "max");
  revalidateTag("analytics", "max");
  return Response.json(
    await getEngagementSummary(
      parsed.data.entityType as EntityType,
      parsed.data.entityId,
      userId,
    ),
  );
}
