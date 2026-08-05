import type { Db } from "mongodb";

import { incrementRun, isImportRunCancelled } from "@/lib/ingestion/audit";
import type { TmdbImportItem } from "@/lib/ingestion/models";
import type {
  FutureTmdbJobName,
  IngestionJobData,
} from "@/lib/ingestion/contracts";
import { getIngestionQueue, withQueueTimeout } from "@/lib/ingestion/queue";

export async function enqueueTrackedJob(
  db: Db,
  name: FutureTmdbJobName,
  data: IngestionJobData & { runId: string },
  input: {
    jobKey: string;
    entityType: string;
    stage: string;
    tmdbId?: number;
    title?: string;
  },
) {
  if (await isImportRunCancelled(db, data.runId)) return null;
  const jobId = `${input.jobKey.replaceAll(":", "-")}-${data.runId}`;
  const date = new Date();
  const item = await db.collection<TmdbImportItem>("tmdbImportItems").updateOne(
    { runId: data.runId, jobKey: input.jobKey },
    {
      $setOnInsert: {
        runId: data.runId,
        jobKey: input.jobKey,
        jobId,
        entityType: input.entityType,
        stage: input.stage,
        tmdbId: input.tmdbId,
        title: input.title,
        status: "queued",
        apiRequests: 0,
        attempts: 0,
        createdAt: date,
      },
      $set: { updatedAt: date },
    },
    { upsert: true },
  );
  if (await isImportRunCancelled(db, data.runId)) {
    await db.collection<TmdbImportItem>("tmdbImportItems").updateOne(
      { runId: data.runId, jobKey: input.jobKey, status: "queued" },
      {
        $set: {
          status: "cancelled",
          error: "Run was cancelled before this job could be queued.",
          finishedAt: new Date(),
          updatedAt: new Date(),
        },
      },
    );
    return null;
  }
  const job = await withQueueTimeout(() =>
    getIngestionQueue().add(name, data, { jobId }),
  );
  if (item.upsertedCount) await incrementRun(db, data.runId, { queued: 1 });
  return job;
}
