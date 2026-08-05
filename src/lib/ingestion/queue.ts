import { Queue, type Job } from "bullmq";

import {
  INGESTION_QUEUE_NAME,
  type IngestionJobData,
  type IngestionJobName,
  type IngestionJobResult,
  type IngestionJobSummary,
  type IngestionStatus,
  type MaintenanceJobName,
} from "@/lib/ingestion/contracts";
import {
  getQueueRedis,
  isIngestionConfigured,
  isTmdbIngestionEnabled,
} from "@/lib/ingestion/redis";

declare global {
  var __tvinfoIngestionQueue:
    | Queue<IngestionJobData, IngestionJobResult, IngestionJobName>
    | undefined;
  var __tvinfoIngestionQueueClient: unknown;
}

export class QueueUnavailableError extends Error {
  constructor() {
    super(
      "Redis is unreachable — check that the server behind REDIS_URL is running and the port matches.",
    );
    this.name = "QueueUnavailableError";
  }
}

/**
 * BullMQ commands wait indefinitely for the connection to become ready, so a
 * down Redis hangs requests forever instead of erroring. Every queue-touching
 * path races against this timeout and fails fast with a clear message.
 */
export async function withQueueTimeout<T>(
  work: () => Promise<T>,
  ms = 4_000,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new QueueUnavailableError()), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export function getIngestionQueue() {
  // getQueueRedis() self-heals on URL changes and dead connections; when it
  // hands back a different client, the cached Queue wraps a stale one and
  // must be rebuilt too.
  const client = getQueueRedis();
  if (
    global.__tvinfoIngestionQueue &&
    global.__tvinfoIngestionQueueClient !== client
  ) {
    void global.__tvinfoIngestionQueue.close().catch(() => {});
    global.__tvinfoIngestionQueue = undefined;
  }
  if (!global.__tvinfoIngestionQueue) {
    global.__tvinfoIngestionQueueClient = client;
    global.__tvinfoIngestionQueue = new Queue<
      IngestionJobData,
      IngestionJobResult,
      IngestionJobName
    >(INGESTION_QUEUE_NAME, {
      connection: client,
      defaultJobOptions: {
        attempts: 5,
        backoff: { type: "exponential", delay: 2_000 },
        removeOnComplete: { age: 7 * 24 * 60 * 60, count: 500 },
        removeOnFail: { age: 30 * 24 * 60 * 60, count: 1_000 },
      },
    });
  }
  return global.__tvinfoIngestionQueue;
}

export async function enqueueMaintenanceJob(
  name: MaintenanceJobName,
  requestedBy?: string,
) {
  const queue = getIngestionQueue();
  return withQueueTimeout(() =>
    queue.add(
    name,
    {
      requestedBy,
      requestedAt: new Date().toISOString(),
      source: "admin",
    },
    {
      jobId: `${name}-${crypto.randomUUID()}`,
    },
  ));
}

export async function enqueueRunCancellationJob(runId: string) {
  return withQueueTimeout(() =>
    getIngestionQueue().add(
      "cancel-import-run",
      {
        runId,
        requestedAt: new Date().toISOString(),
        source: "admin",
      },
      {
        jobId: `cancel-import-run-${runId}-${crypto.randomUUID()}`,
        lifo: true,
        attempts: 1,
      },
    ),
  );
}

function summarizeJob(
  job: Job<IngestionJobData, IngestionJobResult, IngestionJobName>,
  state: string,
): IngestionJobSummary {
  return {
    id: String(job.id),
    name: job.name,
    state,
    progress: job.progress,
    attemptsMade: job.attemptsMade,
    failedReason: job.failedReason || undefined,
    createdAt: new Date(job.timestamp).toISOString(),
    finishedAt: job.finishedOn
      ? new Date(job.finishedOn).toISOString()
      : undefined,
  };
}

export type QueueJobsQuery = {
  page?: number;
  pageSize?: number;
  state?: "all" | "waiting" | "active" | "completed" | "failed" | "delayed";
  name?: string;
  sort?: "createdAt" | "name" | "state" | "attempts";
  direction?: "asc" | "desc";
};
type QueueJobState = Exclude<QueueJobsQuery["state"], "all" | undefined>;

export async function getIngestionStatus(
  query: QueueJobsQuery = {},
): Promise<IngestionStatus> {
  if (!isIngestionConfigured()) {
    return {
      configured: false,
      tmdbEnabled: isTmdbIngestionEnabled(),
      paused: false,
      workerCount: 0,
      counts: {},
      jobs: [],
    };
  }

  try {
    return await withQueueTimeout(async () => {
    const queue = getIngestionQueue();
    const [paused, workerCount, schedulerCount, counts] = await Promise.all([
      queue.isPaused(),
      queue.getWorkersCount(),
      queue.getJobSchedulersCount(),
      queue.getJobCounts(
        "waiting",
        "active",
        "completed",
        "failed",
        "delayed",
      ),
    ]);
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.max(5, Math.min(query.pageSize ?? 10, 100));
    const states: QueueJobState[] = query.state && query.state !== "all"
      ? [query.state]
      : ["active", "waiting", "delayed", "failed", "completed"];
    const available = states.reduce<number>((total, state) => total + Number(counts[state] ?? 0), 0);
    const jobGroups = available
      ? await Promise.all(states.map(async (state) => ({
          state,
          jobs: Number(counts[state] ?? 0)
            ? await queue.getJobs([state], 0, Number(counts[state]) - 1, true)
            : [],
        })))
      : [];
    let summaries = jobGroups.flatMap(({ state, jobs }) =>
      jobs.map((job) => summarizeJob(job, state)),
    );
    if (query.name && query.name !== "all") {
      summaries = summaries.filter((job) => job.name === query.name);
    }
    const direction = query.direction === "asc" ? 1 : -1;
    const sort = query.sort ?? "createdAt";
    summaries.sort((left, right) => {
      const leftValue = sort === "attempts" ? left.attemptsMade : sort === "createdAt" ? new Date(left.createdAt).getTime() : left[sort];
      const rightValue = sort === "attempts" ? right.attemptsMade : sort === "createdAt" ? new Date(right.createdAt).getTime() : right[sort];
      return (typeof leftValue === "number" && typeof rightValue === "number"
        ? leftValue - rightValue
        : String(leftValue).localeCompare(String(rightValue))) * direction;
    });
    const total = summaries.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.min(page, totalPages);
    const paginatedJobs = summaries.slice((safePage - 1) * pageSize, safePage * pageSize);
    return {
      configured: true,
      tmdbEnabled: isTmdbIngestionEnabled(),
      paused,
      workerCount,
      schedulerCount,
      counts,
      jobs: paginatedJobs,
      jobsPagination: { page: safePage, pageSize, total, totalPages },
    };
    });
  } catch (error) {
    return {
      configured: true,
      tmdbEnabled: isTmdbIngestionEnabled(),
      paused: false,
      workerCount: 0,
      counts: {},
      jobs: [],
      error: error instanceof Error ? error.message : "Redis is unavailable.",
    };
  }
}
