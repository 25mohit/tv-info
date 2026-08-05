import type { Db } from "mongodb";

import { cancelImportRun } from "@/lib/ingestion/audit";
import { getIngestionQueue } from "@/lib/ingestion/queue";
import type { TmdbImportItem } from "@/lib/ingestion/models";

const REMOVAL_BATCH_SIZE = 100;

export async function removeCancelledRunJobs(db: Db, runId: string) {
  await cancelImportRun(db, runId);
  const queue = getIngestionQueue();
  const cursor = db.collection<TmdbImportItem>("tmdbImportItems").find(
    {
      runId,
      jobId: { $type: "string" },
      status: { $ne: "completed" },
    },
    { projection: { _id: 0, jobId: 1 } },
  ).batchSize(500);

  let removed = 0;
  let lockedOrMissing = 0;
  let batch: string[] = [];

  const removeBatch = async () => {
    const results = await Promise.all(batch.map((jobId) => queue.remove(jobId)));
    removed += results.filter(Boolean).length;
    lockedOrMissing += results.filter((value) => !value).length;
    batch = [];
  };

  for await (const item of cursor) {
    if (!item.jobId) continue;
    batch.push(item.jobId);
    if (batch.length >= REMOVAL_BATCH_SIZE) await removeBatch();
  }
  if (batch.length) await removeBatch();

  await db.collection<TmdbImportItem>("tmdbImportItems").updateMany(
    { runId, status: { $in: ["queued", "processing", "failed", "skipped"] } },
    {
      $set: {
        status: "cancelled",
        error: "Cancelled by an administrator.",
        finishedAt: new Date(),
        updatedAt: new Date(),
      },
    },
  );

  return { removed, lockedOrMissing };
}
