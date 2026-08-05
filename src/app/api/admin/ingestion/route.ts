import { z } from "zod";

import { isAdminRequest } from "@/lib/admin-auth";
import { cancelImportRun, createImportRun, getImportDashboard, getImportRunDetail, markDiscoveryComplete } from "@/lib/ingestion/audit";
import { enqueueTrackedJob } from "@/lib/ingestion/enqueue";
import {
  enqueueMaintenanceJob,
  enqueueRunCancellationJob,
  getIngestionQueue,
  getIngestionStatus,
  QueueUnavailableError,
  withQueueTimeout,
} from "@/lib/ingestion/queue";
import { isIngestionConfigured } from "@/lib/ingestion/redis";
import { getDb } from "@/lib/db";

export async function GET(request: Request) {
  if (!(await isAdminRequest())) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }
  const db = await getDb();
  const searchParams = new URL(request.url).searchParams;
  const runId = searchParams.get("runId");
  if (runId) return Response.json(await getImportRunDetail(db, runId));
  const integer = (name: string, fallback: number, maximum = 100) => {
    const value = Number(searchParams.get(name));
    return Number.isInteger(value) && value > 0 ? Math.min(value, maximum) : fallback;
  };
  const valueFrom = <T extends string>(name: string, allowed: readonly T[], fallback: T) => {
    const value = searchParams.get(name) as T | null;
    return value && allowed.includes(value) ? value : fallback;
  };
  const direction = (name: string) => valueFrom(name, ["asc", "desc"] as const, "desc");
  const [status, dashboard] = await Promise.all([
    getIngestionStatus({
      page: integer("jobPage", 1, 100_000),
      pageSize: integer("jobPageSize", 10),
      state: valueFrom("jobState", ["all", "waiting", "active", "completed", "failed", "delayed"] as const, "all"),
      name: searchParams.get("jobName") || "all",
      sort: valueFrom("jobSort", ["createdAt", "name", "state", "attempts"] as const, "createdAt"),
      direction: direction("jobDirection"),
    }),
    getImportDashboard(db, {
      page: integer("runPage", 1, 100_000),
      pageSize: integer("runPageSize", 10),
      status: searchParams.get("runStatus") || "all",
      type: searchParams.get("runType") || "all",
      sort: valueFrom("runSort", ["startedAt", "type", "status", "created", "updated", "skipped", "failed", "apiRequests"] as const, "startedAt"),
      direction: direction("runDirection"),
    }),
  ]);
  return Response.json({ ...status, ...dashboard });
}

export async function POST(request: Request) {
  if (!(await isAdminRequest())) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!isIngestionConfigured()) {
    return Response.json(
      { error: "Add REDIS_URL before using background ingestion." },
      { status: 503 },
    );
  }
  const parsed = z
    .object({
      action: z.enum([
        "healthcheck",
        "reconcile",
        "pause",
        "resume",
        "retry-failed",
        "start-import",
        "import-one",
        "daily-sync",
        "enable-schedule",
        "disable-schedule",
        "cancel-run",
      ]),
      runId: z.string().trim().min(5).optional(),
      entityType: z.enum(["series", "movie", "person"]).optional(),
      tmdbId: z.number().int().positive().optional(),
      maxItems: z.number().int().min(1).max(100000).optional(),
      maxPages: z.number().int().min(1).max(500).optional(),
      force: z.boolean().optional(),
    })
    .safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Unknown ingestion action." }, { status: 400 });
  }

  try {
    const queue = getIngestionQueue();
    const db = await getDb();
    if (parsed.data.action === "cancel-run") {
      const runId = parsed.data.runId;
      if (!runId) return Response.json({ error: "Run ID is required." }, { status: 400 });
      const run = await cancelImportRun(db, runId);
      if (!run) return Response.json({ error: "Import run was not found." }, { status: 404 });
      const cleanup = await enqueueRunCancellationJob(runId);
      return Response.json({
        runId,
        cancelled: true,
        cleanupJobId: cleanup.id,
        status: await getIngestionStatus(),
      });
    }
    if (parsed.data.action === "healthcheck") {
      const job = await enqueueMaintenanceJob("system-healthcheck");
      return Response.json({ jobId: job.id, status: await getIngestionStatus() });
    }
    if (parsed.data.action === "reconcile") {
      const job = await enqueueMaintenanceJob("catalog-reconcile");
      return Response.json({ jobId: job.id, status: await getIngestionStatus() });
    }
    if (parsed.data.action === "start-import") {
      const entityType = parsed.data.entityType;
      if (!entityType) return Response.json({ error: "Choose a content type." }, { status: 400 });
      const type = entityType === "series" ? "historical-series" : entityType === "movie" ? "historical-movies" : "historical-people";
      const run = await createImportRun(db, { type, trigger: "admin", entityType, filters: { maxItems: parsed.data.maxItems ?? 100, adult: false } });
      const job = await enqueueTrackedJob(db, "tmdb-discover-export", {
        runId: run.runId, entityType, maxItems: parsed.data.maxItems ?? 100, force: parsed.data.force,
        source: "admin", requestedAt: new Date().toISOString(),
      }, { jobKey: `${entityType}:discovery`, entityType, stage: "discovery" });
      return Response.json({ runId: run.runId, jobId: job?.id, status: await getIngestionStatus() });
    }
    if (parsed.data.action === "import-one") {
      const entityType = parsed.data.entityType, tmdbId = parsed.data.tmdbId;
      if (!entityType || !tmdbId) return Response.json({ error: "Content type and TMDB ID are required." }, { status: 400 });
      const run = await createImportRun(db, { type: "manual-entity", trigger: "admin", entityType, filters: { tmdbId } });
      const name = entityType === "series" ? "tmdb-series" : entityType === "movie" ? "tmdb-movie" : "tmdb-person";
      const job = await enqueueTrackedJob(db, name, {
        runId: run.runId, entityType, tmdbId, force: parsed.data.force ?? true,
        source: "admin", requestedAt: new Date().toISOString(),
      }, { jobKey: `${entityType}:${tmdbId}`, entityType, tmdbId, stage: "details" });
      await markDiscoveryComplete(db, run.runId);
      return Response.json({ runId: run.runId, jobId: job?.id, status: await getIngestionStatus() });
    }
    if (parsed.data.action === "daily-sync") {
      const entityTypes = parsed.data.entityType ? [parsed.data.entityType] : ["series", "movie"] as const;
      const runIds: string[] = [];
      for (const entityType of entityTypes) {
        const run = await createImportRun(db, { type: "daily-changes", trigger: "admin", entityType });
        await enqueueTrackedJob(db, "tmdb-daily-changes", {
          runId: run.runId, entityType, maxPages: parsed.data.maxPages ?? 20,
          maxItems: parsed.data.maxItems ?? Number(process.env.TMDB_DAILY_MAX_ITEMS ?? 500),
          source: "admin", requestedAt: new Date().toISOString(),
        }, { jobKey: `${entityType}:daily-changes`, entityType, stage: "daily-changes" });
        runIds.push(run.runId);
      }
      return Response.json({ runIds, status: await getIngestionStatus() });
    }
    if (parsed.data.action === "enable-schedule") {
      await withQueueTimeout(() => queue.upsertJobScheduler(
        "tmdb-scheduled-daily",
        { pattern: process.env.TMDB_DAILY_CRON ?? "0 9 * * *", tz: process.env.TMDB_DAILY_TIMEZONE ?? "Asia/Kolkata" },
        { name: "tmdb-scheduled-daily", data: { source: "schedule", requestedAt: new Date().toISOString(), maxPages: parsed.data.maxPages ?? 20, maxItems: parsed.data.maxItems ?? Number(process.env.TMDB_DAILY_MAX_ITEMS ?? 500), includeSeries: true, includeMovies: true } },
      ));
      return Response.json({ scheduled: true, status: await getIngestionStatus() });
    }
    if (parsed.data.action === "disable-schedule") {
      await withQueueTimeout(() => queue.removeJobScheduler("tmdb-scheduled-daily"));
      return Response.json({ scheduled: false, status: await getIngestionStatus() });
    }
    if (parsed.data.action === "pause") await withQueueTimeout(() => queue.pause());
    if (parsed.data.action === "resume") await withQueueTimeout(() => queue.resume());
    if (parsed.data.action === "retry-failed") {
      await withQueueTimeout(() => queue.retryJobs({ count: 100, state: "failed" }));
    }
    return Response.json({ status: await getIngestionStatus() });
  } catch (error) {
    if (error instanceof QueueUnavailableError) {
      return Response.json({ error: error.message }, { status: 503 });
    }
    return Response.json(
      { error: error instanceof Error ? error.message : "Ingestion action failed." },
      { status: 500 },
    );
  }
}
