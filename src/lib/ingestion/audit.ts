import type { Db } from "mongodb";

import type {
  CatalogEntityType,
  ImportRunType,
  TmdbApiRequestLog,
  TmdbImportItem,
  TmdbImportRun,
} from "@/lib/ingestion/models";

const now = () => new Date();

export async function createImportRun(
  db: Db,
  input: {
    type: ImportRunType;
    trigger: TmdbImportRun["trigger"];
    requestedBy?: string;
    entityType?: CatalogEntityType;
    filters?: Record<string, unknown>;
  },
) {
  const date = now();
  const run: TmdbImportRun = {
    runId: `run_${crypto.randomUUID()}`,
    type: input.type,
    status: "queued",
    trigger: input.trigger,
    requestedBy: input.requestedBy,
    entityType: input.entityType,
    filters: input.filters,
    counters: {
      discovered: 0,
      queued: 0,
      created: 0,
      updated: 0,
      skipped: 0,
      completed: 0,
      failed: 0,
      apiRequests: 0,
    },
    discoveryComplete: false,
    startedAt: date,
    updatedAt: date,
  };
  await db.collection<TmdbImportRun>("tmdbImportRuns").insertOne(run);
  return run;
}

export async function incrementRun(
  db: Db,
  runId: string | undefined,
  increments: Record<string, number>,
) {
  if (!runId) return;
  await db.collection<TmdbImportRun>("tmdbImportRuns").updateOne(
    { runId, status: { $not: /^cancelled$/i } },
    {
      $inc: Object.fromEntries(
        Object.entries(increments).map(([key, value]) => [`counters.${key}`, value]),
      ),
      $set: { updatedAt: now(), status: "running" },
    },
  );
}

export async function markDiscoveryComplete(db: Db, runId: string) {
  await db.collection<TmdbImportRun>("tmdbImportRuns").updateOne(
    { runId, status: { $not: /^cancelled$/i } },
    { $set: { discoveryComplete: true, updatedAt: now(), status: "running" } },
  );
  await refreshRunCompletion(db, runId);
}

export async function upsertImportItem(
  db: Db,
  item: Pick<TmdbImportItem, "runId" | "jobKey" | "entityType" | "stage"> &
    Partial<TmdbImportItem>,
) {
  const date = now();
  return db.collection<TmdbImportItem>("tmdbImportItems").updateOne(
    { runId: item.runId, jobKey: item.jobKey },
    {
      $setOnInsert: {
        createdAt: date,
        apiRequests: 0,
        attempts: 0,
      },
      $set: { ...item, updatedAt: date },
    },
    { upsert: true },
  );
}

export async function startImportItem(db: Db, runId: string | undefined, jobKey: string) {
  if (!runId) return;
  await db.collection<TmdbImportItem>("tmdbImportItems").updateOne(
    { runId, jobKey },
    {
      $set: { status: "processing", startedAt: now(), updatedAt: now() },
      $inc: { attempts: 1 },
    },
  );
}

export async function finishImportItem(
  db: Db,
  runId: string | undefined,
  jobKey: string,
  result: Partial<TmdbImportItem> & { status: TmdbImportItem["status"] },
) {
  if (!runId) return;
  const date = now();
  const current = await db.collection<TmdbImportItem>("tmdbImportItems").findOne(
    { runId, jobKey },
    { projection: { startedAt: 1 } },
  );
  await db.collection<TmdbImportItem>("tmdbImportItems").updateOne(
    { runId, jobKey },
    {
      $set: {
        ...result,
        finishedAt: date,
        updatedAt: date,
        durationMs: current?.startedAt ? date.getTime() - current.startedAt.getTime() : undefined,
      },
    },
  );
  await incrementRun(db, runId, {
    [result.status === "failed" ? "failed" : result.status === "skipped" ? "skipped" : "completed"]: 1,
    ...(result.operation ? { [result.operation]: 1 } : {}),
  });
  await refreshRunCompletion(db, runId);
}

export async function refreshRunCompletion(db: Db, runId: string) {
  const run = await db.collection<TmdbImportRun>("tmdbImportRuns").findOne({ runId });
  if (run?.status.toLowerCase() === "cancelled") return;
  if (!run?.discoveryComplete) return;
  const active = await db.collection<TmdbImportItem>("tmdbImportItems").countDocuments({
    runId,
    status: { $in: ["queued", "processing"] },
  });
  if (active) return;
  const failed = await db.collection<TmdbImportItem>("tmdbImportItems").countDocuments({ runId, status: "failed" });
  await db.collection<TmdbImportRun>("tmdbImportRuns").updateOne(
    { runId },
    {
      $set: {
        status: failed ? "completed-with-errors" : "completed",
        finishedAt: now(),
        updatedAt: now(),
      },
    },
  );
}

export async function isImportRunCancelled(db: Db, runId: string | undefined) {
  if (!runId) return false;
  const run = await db.collection<TmdbImportRun>("tmdbImportRuns").findOne(
    { runId },
    { projection: { status: 1 } },
  );
  return run?.status.toLowerCase() === "cancelled";
}

export async function cancelImportRun(
  db: Db,
  runId: string,
  reason = "Cancelled by an administrator.",
) {
  const date = now();
  const run = await db.collection<TmdbImportRun>("tmdbImportRuns").findOneAndUpdate(
    { runId },
    {
      $set: {
        status: "cancelled",
        error: reason,
        finishedAt: date,
        updatedAt: date,
      },
    },
    { returnDocument: "after" },
  );
  if (!run) return null;
  await db.collection<TmdbImportItem>("tmdbImportItems").updateMany(
    { runId, status: { $in: ["queued", "processing"] } },
    {
      $set: {
        status: "cancelled",
        error: reason,
        finishedAt: date,
        updatedAt: date,
      },
    },
  );
  return run;
}

export async function recordApiRequest(db: Db, log: TmdbApiRequestLog) {
  const day = log.requestedAt.toISOString().slice(0, 10);
  await Promise.all([
    db.collection<TmdbApiRequestLog>("tmdbApiRequests").insertOne(log),
    db.collection("tmdbUsageDaily").updateOne(
      { day },
      {
        $setOnInsert: { day, createdAt: now() },
        $set: { updatedAt: now() },
        $inc: {
          requests: 1,
          successful: log.successful ? 1 : 0,
          failed: log.successful ? 0 : 1,
          rateLimited: log.rateLimited ? 1 : 0,
          bytes: log.responseBytes,
          durationMs: log.durationMs,
          [`endpoints.${log.endpoint.replaceAll(".", "_").replaceAll("$", "_")}`]: 1,
        },
      },
      { upsert: true },
    ),
    incrementRun(db, log.runId, { apiRequests: 1 }),
    log.runId && log.jobId
      ? db.collection<TmdbImportItem>("tmdbImportItems").updateOne(
          { runId: log.runId, jobId: log.jobId },
          { $inc: { apiRequests: 1 }, $set: { updatedAt: now() } },
        )
      : Promise.resolve(),
  ]);
}

export type ImportRunsQuery = {
  page?: number;
  pageSize?: number;
  status?: string;
  type?: string;
  sort?: "startedAt" | "type" | "status" | "created" | "updated" | "skipped" | "failed" | "apiRequests";
  direction?: "asc" | "desc";
};

export async function getImportDashboard(db: Db, query: ImportRunsQuery = {}) {
  const page = Math.max(1, query.page ?? 1);
  const pageSize = Math.max(5, Math.min(query.pageSize ?? 10, 100));
  const filter: Record<string, unknown> = {};
  if (query.status && query.status !== "all") filter.status = query.status;
  if (query.type && query.type !== "all") filter.type = query.type;
  const sortFields = {
    startedAt: "startedAt", type: "type", status: "status",
    created: "counters.created", updated: "counters.updated",
    skipped: "counters.skipped", failed: "counters.failed",
    apiRequests: "counters.apiRequests",
  } as const;
  const sortField = sortFields[query.sort ?? "startedAt"];
  const sortDirection = query.direction === "asc" ? 1 : -1;
  const total = await db.collection<TmdbImportRun>("tmdbImportRuns").countDocuments(filter);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const [runs, usage, usageToday] = await Promise.all([
    db.collection<TmdbImportRun>("tmdbImportRuns")
      .find(filter, { projection: { _id: 0 } })
      .sort({ [sortField]: sortDirection })
      .skip((safePage - 1) * pageSize)
      .limit(pageSize)
      .toArray(),
    db.collection("tmdbUsageDaily").find({}, { projection: { _id: 0, endpoints: 0 } }).sort({ day: -1 }).limit(30).toArray(),
    db.collection<TmdbApiRequestLog>("tmdbApiRequests").aggregate<{
      day: string; requests: number; successful: number; failed: number;
      rateLimited: number; bytes: number; durationMs: number;
    }>([
      { $match: { requestedAt: { $gte: today } } },
      { $group: {
        _id: { $dateToString: { date: "$requestedAt", format: "%Y-%m-%dT%H:00", timezone: "UTC" } },
        requests: { $sum: 1 },
        successful: { $sum: { $cond: ["$successful", 1, 0] } },
        failed: { $sum: { $cond: ["$successful", 0, 1] } },
        rateLimited: { $sum: { $cond: ["$rateLimited", 1, 0] } },
        bytes: { $sum: "$responseBytes" },
        durationMs: { $sum: "$durationMs" },
      } },
      { $sort: { _id: 1 } },
      { $project: { _id: 0, day: "$_id", requests: 1, successful: 1, failed: 1, rateLimited: 1, bytes: 1, durationMs: 1 } },
    ]).toArray(),
  ]);
  return {
    runs: runs.map((run) => ({
      runId: run.runId,
      type: run.type,
      status: run.status,
      startedAt: run.startedAt.toISOString(),
      finishedAt: run.finishedAt?.toISOString(),
      counters: run.counters,
      error: run.error,
    })),
    runsPagination: { page: safePage, pageSize, total, totalPages },
    usage: usage.reverse().map((row) => ({
      day: String(row.day), requests: Number(row.requests ?? 0), successful: Number(row.successful ?? 0),
      failed: Number(row.failed ?? 0), rateLimited: Number(row.rateLimited ?? 0), bytes: Number(row.bytes ?? 0), durationMs: Number(row.durationMs ?? 0),
    })),
    usageToday,
  };
}

export async function getImportRunDetail(db: Db, runId: string) {
  const [run, items, requests] = await Promise.all([
    db.collection<TmdbImportRun>("tmdbImportRuns").findOne({ runId }, { projection: { _id: 0 } }),
    db.collection<TmdbImportItem>("tmdbImportItems").find({ runId }, { projection: { _id: 0 } }).sort({ updatedAt: -1 }).limit(500).toArray(),
    db.collection<TmdbApiRequestLog>("tmdbApiRequests").find({ runId }, { projection: { _id: 0 } }).sort({ requestedAt: -1 }).limit(500).toArray(),
  ]);
  return { run, items, requests };
}
