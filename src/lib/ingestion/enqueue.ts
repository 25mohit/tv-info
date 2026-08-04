import type { Db } from "mongodb";

import { incrementRun } from "@/lib/ingestion/audit";
import type { TmdbImportItem } from "@/lib/ingestion/models";
import type {
  FutureTmdbJobName,
  IngestionJobData,
} from "@/lib/ingestion/contracts";
import { getIngestionQueue } from "@/lib/ingestion/queue";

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
  const job = await getIngestionQueue().add(name, data, { jobId });
  if (item.upsertedCount) await incrementRun(db, data.runId, { queued: 1 });
  return job;
}
