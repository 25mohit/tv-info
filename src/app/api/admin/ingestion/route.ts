import { isAdminRequest } from "@/lib/admin-auth";
import { getImportDashboard, getImportRunDetail } from "@/lib/ingestion/audit";
import type { TmdbImportRun } from "@/lib/ingestion/models";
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
  const [dashboard, latestScheduledRun] = await Promise.all([
    getImportDashboard(db, {
      page: integer("runPage", 1, 100_000),
      pageSize: integer("runPageSize", 10),
      status: searchParams.get("runStatus") || "all",
      type: searchParams.get("runType") || "all",
      sort: valueFrom("runSort", ["startedAt", "type", "status", "created", "updated", "skipped", "failed", "apiRequests"] as const, "startedAt"),
      direction: direction("runDirection"),
    }),
    db.collection<TmdbImportRun>("tmdbImportRuns").findOne(
      { trigger: "schedule" },
      { projection: { _id: 0, status: 1, startedAt: 1, finishedAt: 1 }, sort: { startedAt: -1 } },
    ),
  ]);
  const tmdbConfigured = Boolean(
    process.env.AUTOMATION_TMDB_CONFIGURED === "true" ||
      process.env.TMDB_API_TOKEN?.trim() ||
      process.env.TMDB_API_KEY?.trim(),
  );
  return Response.json({
    ...dashboard,
    services: {
      database: "connected",
      tmdbConfigured,
      auditLog: "active",
    },
    automation: {
      enabled: process.env.INGESTION_TMDB_ENABLED === "true" && tmdbConfigured,
      schedule: process.env.TMDB_DAILY_CRON ?? "0 9 * * *",
      timezone: process.env.TMDB_DAILY_TIMEZONE ?? "Asia/Kolkata",
      maxItems: Math.min(50, Math.max(1, Number(process.env.TMDB_DAILY_MAX_ITEMS ?? 10) || 10)),
      scheduler: "external",
      latestRun: latestScheduledRun
        ? {
            status: latestScheduledRun.status,
            startedAt: latestScheduledRun.startedAt.toISOString(),
            finishedAt: latestScheduledRun.finishedAt?.toISOString(),
          }
        : null,
    },
  });
}

export async function POST() {
  if (!(await isAdminRequest())) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }
  return Response.json(
    { error: "Manual ingestion is disabled. Catalog processing is invoked by the external daily schedule." },
    { status: 405, headers: { Allow: "GET" } },
  );
}
