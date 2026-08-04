import { createHash } from "node:crypto";
import { isIP } from "node:net";
import { revalidateTag } from "next/cache";
import { z } from "zod";

import { entityExists } from "@/lib/analytics";
import { ensureAppIndexes, getDb, isDatabaseConfigured } from "@/lib/db";

const payloadSchema = z.object({
  entityType: z.enum(["series", "person", "movie"]),
  entityId: z.string().min(1).max(160),
  publicId: z.string().min(1).max(64),
  viewerId: z.string().min(16).max(100),
  path: z.string().startsWith("/").max(500),
});

function clientIp(request: Request): string | null {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0];
  const candidate =
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("true-client-ip") ??
    request.headers.get("x-real-ip") ??
    forwarded;
  if (!candidate) return null;
  const normalized = candidate.trim().replace(/^::ffff:/, "");
  return isIP(normalized) ? normalized : null;
}

export async function POST(request: Request) {
  if (!isDatabaseConfigured()) return Response.json({ recorded: false });
  const parsed = payloadSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Invalid analytics event" }, { status: 400 });
  }
  const { entityType, entityId, publicId, viewerId, path } = parsed.data;
  if (!(await entityExists(entityType, entityId, publicId))) {
    return Response.json({ error: "Entity not found" }, { status: 404 });
  }

  await ensureAppIndexes();
  const day = new Date().toISOString().slice(0, 10);
  const viewerKey = createHash("sha256")
    .update(`tvinfo:${viewerId}`)
    .digest("hex")
    .slice(0, 24);
  const ipAddress = clientIp(request);
  const result = await (await getDb()).collection("pageViews").updateOne(
    { entityType, entityId, viewerKey, day },
    {
      $set: { publicId, path, ipAddress, lastViewedAt: new Date() },
      $setOnInsert: { entityType, entityId, viewerKey, day, viewedAt: new Date() },
    },
    { upsert: true },
  );
  if (result.upsertedCount > 0) {
    revalidateTag("trending", "max");
    revalidateTag("analytics", "max");
  }
  return Response.json(
    { recorded: result.upsertedCount > 0 },
    { status: result.upsertedCount > 0 ? 201 : 200 },
  );
}
