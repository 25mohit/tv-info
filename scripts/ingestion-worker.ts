import { Worker } from "bullmq";

import {
  INGESTION_QUEUE_NAME,
  type IngestionJobData,
  type IngestionJobName,
  type IngestionJobResult,
} from "../src/lib/ingestion/contracts";
import { processIngestionJob } from "../src/lib/ingestion/process-job";
import { createWorkerRedis } from "../src/lib/ingestion/redis";
import { isTmdbIngestionEnabled } from "../src/lib/ingestion/redis";
import { closeWorkerDb } from "../src/lib/ingestion/worker-db";

const concurrency = Math.max(
  1,
  Number(process.env.INGESTION_WORKER_CONCURRENCY ?? 3) || 3,
);
const connection = createWorkerRedis();
const worker = new Worker<
  IngestionJobData,
  IngestionJobResult,
  IngestionJobName
>(INGESTION_QUEUE_NAME, processIngestionJob, {
  connection,
  concurrency,
});

worker.on("ready", () => {
  console.log(
    `[ingestion-worker] ready (queue=${INGESTION_QUEUE_NAME}, concurrency=${concurrency}, tmdb=${isTmdbIngestionEnabled() ? "enabled" : "disabled"})`,
  );
});
worker.on("completed", (job) => {
  console.log(`[ingestion-worker] completed ${job.name} (${job.id})`);
});
worker.on("failed", (job, error) => {
  console.error(
    `[ingestion-worker] failed ${job?.name ?? "unknown"} (${job?.id ?? "unknown"}): ${error.message}`,
  );
});
worker.on("error", (error) => {
  console.error(`[ingestion-worker] error: ${error.message}`);
});

let shuttingDown = false;

async function shutdown(signal: string) {
  if (shuttingDown) {
    // Second Ctrl+C while a graceful close is stuck (e.g. Redis is down).
    console.log(`[ingestion-worker] ${signal} again; forcing exit`);
    process.exit(1);
  }
  shuttingDown = true;
  console.log(
    `[ingestion-worker] ${signal}; shutting down gracefully (10s limit)`,
  );
  // A graceful close waits on Redis; if Redis is unreachable it would hang
  // forever, so cap it and force-exit.
  const force = setTimeout(() => {
    console.error(
      "[ingestion-worker] graceful shutdown timed out; forcing exit",
    );
    process.exit(1);
  }, 10_000);
  force.unref();
  try {
    await worker.close();
    await connection.quit();
    await closeWorkerDb();
    process.exit(0);
  } catch (error) {
    console.error(
      `[ingestion-worker] shutdown error: ${error instanceof Error ? error.message : String(error)}`,
    );
    process.exit(1);
  }
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
