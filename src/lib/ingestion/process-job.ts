import type { Job } from "bullmq";

import {
  type IngestionJobData,
  type IngestionJobName,
  type IngestionJobResult,
} from "@/lib/ingestion/contracts";
import { isTmdbIngestionEnabled } from "@/lib/ingestion/redis";
import { removeCancelledRunJobs } from "@/lib/ingestion/cancellation";
import { ensureIngestionIndexes, getWorkerDb } from "@/lib/ingestion/worker-db";
import {
  processDailyChanges,
  processDiscovery,
  processMovie,
  processMovieCredits,
  processPerson,
  processSeason,
  processScheduledDaily,
  processSeries,
  processSeriesCredits,
  runTrackedProcessor,
} from "@/lib/ingestion/processors";

const CATALOG_COLLECTIONS = [
  "series",
  "seasons",
  "episodes",
  "movies",
  "people",
  "credits",
] as const;

export async function processIngestionJob(
  job: Job<IngestionJobData, IngestionJobResult, IngestionJobName>,
): Promise<IngestionJobResult> {
  await job.updateProgress(10);

  if (job.name === "system-healthcheck") {
    const db = await getWorkerDb();
    await db.command({ ping: 1 });
    await job.updateProgress(100);
    return {
      message: "Redis worker and MongoDB connection are healthy.",
      completedAt: new Date().toISOString(),
    };
  }

  if (job.name === "catalog-reconcile") {
    await ensureIngestionIndexes();
    const db = await getWorkerDb();
    const counts = Object.fromEntries(
      await Promise.all(
        CATALOG_COLLECTIONS.map(async (name) => [
          name,
          await db.collection(name).countDocuments(),
        ]),
      ),
    );
    await job.updateProgress(100);
    return {
      message: "Catalog indexes and collection counts were reconciled.",
      completedAt: new Date().toISOString(),
      counts,
    };
  }

  if (job.name === "cancel-import-run") {
    if (!job.data.runId) throw new Error("Cancellation requires a run ID.");
    const db = await getWorkerDb();
    const counts = await removeCancelledRunJobs(db, job.data.runId);
    await job.updateProgress(100);
    return {
      message: `Cancelled ${job.data.runId} and removed ${counts.removed} queued jobs.`,
      completedAt: new Date().toISOString(),
      counts,
    };
  }

  if (job.name.startsWith("tmdb-") && !isTmdbIngestionEnabled()) {
    throw new Error("TMDB ingestion is disabled. No external API request was made.");
  }

  const db = await getWorkerDb();
  if (job.name === "tmdb-scheduled-daily") return processScheduledDaily(job, db);
  if (job.name === "tmdb-discover-export") return runTrackedProcessor(job, db, () => processDiscovery(job, db));
  if (job.name === "tmdb-daily-changes") return runTrackedProcessor(job, db, () => processDailyChanges(job, db));
  if (job.name === "tmdb-series") return runTrackedProcessor(job, db, () => processSeries(job, db));
  if (job.name === "tmdb-season") return runTrackedProcessor(job, db, () => processSeason(job, db));
  if (job.name === "tmdb-series-credits") return runTrackedProcessor(job, db, () => processSeriesCredits(job, db));
  if (job.name === "tmdb-movie") return runTrackedProcessor(job, db, () => processMovie(job, db));
  if (job.name === "tmdb-movie-credits") return runTrackedProcessor(job, db, () => processMovieCredits(job, db));
  if (job.name === "tmdb-person") return runTrackedProcessor(job, db, () => processPerson(job, db));

  throw new Error(`Unsupported ingestion job: ${job.name}`);
}
