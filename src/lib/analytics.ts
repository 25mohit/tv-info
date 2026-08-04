import "server-only";

import { getDb } from "@/lib/db";

export type EntityType = "series" | "person" | "movie";

export interface EngagementSummary {
  views: number;
  likes: number;
  liked: boolean;
}

export async function getEngagementSummary(
  entityType: EntityType,
  entityId: string,
  userId?: string,
): Promise<EngagementSummary> {
  const db = await getDb();
  const [views, likes, liked] = await Promise.all([
    db.collection("pageViews").countDocuments({ entityType, entityId }),
    db.collection("likes").countDocuments({ entityType, entityId }),
    userId
      ? db.collection("likes").countDocuments({ entityType, entityId, userId })
      : Promise.resolve(0),
  ]);
  return { views, likes, liked: liked > 0 };
}

export async function entityExists(
  entityType: EntityType,
  entityId: string,
  publicId: string,
) {
  const db = await getDb();
  const collection =
    entityType === "series"
      ? "series"
      : entityType === "person"
        ? "people"
        : "movies";
  return Boolean(
    await db.collection(collection).findOne(
      { id: entityId, publicId },
      { projection: { _id: 1 } },
    ),
  );
}
