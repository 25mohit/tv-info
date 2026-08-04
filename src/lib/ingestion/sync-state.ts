import type { Db } from "mongodb";

import type { TmdbImportState } from "@/lib/ingestion/models";

export async function isSyncDue(db: Db, key: string, force = false) {
  if (force) return true;
  const state = await db.collection<TmdbImportState>("tmdbImportState").findOne({ key });
  if (!state || state.status !== "complete") return true;
  return !state.nextRefreshAt || state.nextRefreshAt <= new Date();
}

export async function claimSync(db: Db, key: string, force = false) {
  const date = new Date();
  if (!(await isSyncDue(db, key, force))) return null;
  const token = crypto.randomUUID();
  const lockedUntil = new Date(date.getTime() + 15 * 60 * 1_000);
  try {
    const result = await db.collection<TmdbImportState>("tmdbImportState").findOneAndUpdate(
      {
        key,
        $or: [
          { lockedUntil: { $exists: false } },
          { lockedUntil: { $lte: date } },
        ],
      },
      {
        $setOnInsert: { key, createdAt: date },
        $set: {
          status: "processing",
          lockToken: token,
          lockedUntil,
          updatedAt: date,
        },
      },
      { upsert: true, returnDocument: "after" },
    );
    return result?.lockToken === token ? token : null;
  } catch (error) {
    if ((error as { code?: number }).code === 11000) return null;
    throw error;
  }
}

export async function completeSync(
  db: Db,
  key: string,
  token: string,
  input: {
    entityType: string;
    tmdbId?: number;
    localId?: string;
    publicId?: string;
    runId?: string;
    refreshAfterMs?: number;
    metadata?: Record<string, unknown>;
  },
) {
  const date = new Date();
  await db.collection<TmdbImportState>("tmdbImportState").updateOne(
    { key, lockToken: token },
    {
      $set: {
        status: "complete",
        entityType: input.entityType,
        tmdbId: input.tmdbId,
        localId: input.localId,
        publicId: input.publicId,
        lastSuccessfulRunId: input.runId,
        lastSyncedAt: date,
        nextRefreshAt: new Date(date.getTime() + (input.refreshAfterMs ?? 30 * 24 * 60 * 60 * 1_000)),
        metadata: input.metadata,
        updatedAt: date,
      },
      $unset: { lockToken: "", lockedUntil: "", lastError: "" },
    },
  );
}

export async function failSync(db: Db, key: string, token: string | null, error: unknown) {
  if (!token) return;
  await db.collection<TmdbImportState>("tmdbImportState").updateOne(
    { key, lockToken: token },
    {
      $set: {
        status: "failed",
        lastError: error instanceof Error ? error.message : "Unknown synchronization error",
        updatedAt: new Date(),
      },
      $unset: { lockToken: "", lockedUntil: "" },
    },
  );
}
