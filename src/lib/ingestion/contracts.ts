export const INGESTION_QUEUE_NAME = "catalog-ingestion";

export const MAINTENANCE_JOB_NAMES = [
  "system-healthcheck",
  "catalog-reconcile",
  "cancel-import-run",
] as const;

export const FUTURE_TMDB_JOB_NAMES = [
  "tmdb-scheduled-daily",
  "tmdb-discover-export",
  "tmdb-daily-changes",
  "tmdb-series",
  "tmdb-season",
  "tmdb-series-credits",
  "tmdb-movie",
  "tmdb-movie-credits",
  "tmdb-person",
] as const;

export type MaintenanceJobName = (typeof MAINTENANCE_JOB_NAMES)[number];
export type FutureTmdbJobName = (typeof FUTURE_TMDB_JOB_NAMES)[number];
export type IngestionJobName = MaintenanceJobName | FutureTmdbJobName;

export type IngestionJobData = {
  runId?: string;
  requestedBy?: string;
  requestedAt: string;
  source: "admin" | "schedule" | "system";
  tmdbId?: number;
  seriesTmdbId?: number;
  seasonNumber?: number;
  entityType?: "series" | "movie" | "person";
  force?: boolean;
  maxItems?: number;
  maxPages?: number;
  includeSeries?: boolean;
  includeMovies?: boolean;
  includePeople?: boolean;
};

export type IngestionJobResult = {
  message: string;
  completedAt: string;
  counts?: Record<string, number>;
};

export type ImportRunSummary = {
  runId: string;
  type: string;
  status: string;
  startedAt: string;
  finishedAt?: string;
  counters: Record<string, number>;
  error?: string;
};

export type TmdbUsageSummary = {
  day: string;
  requests: number;
  successful: number;
  failed: number;
  rateLimited: number;
  bytes: number;
  durationMs: number;
};

export type IngestionJobSummary = {
  id: string;
  name: IngestionJobName;
  state: string;
  progress: string | boolean | number | object;
  attemptsMade: number;
  failedReason?: string;
  createdAt: string;
  finishedAt?: string;
};

export type PaginationMeta = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

export type IngestionStatus = {
  configured: boolean;
  tmdbEnabled: boolean;
  paused: boolean;
  workerCount: number;
  schedulerCount?: number;
  counts: Record<string, number>;
  jobs: IngestionJobSummary[];
  jobsPagination?: PaginationMeta;
  runs?: ImportRunSummary[];
  runsPagination?: PaginationMeta;
  usage?: TmdbUsageSummary[];
  usageToday?: TmdbUsageSummary[];
  error?: string;
};

export function tmdbJobId(
  name: FutureTmdbJobName,
  tmdbId: number,
  suffix?: string | number,
) {
  return [name, tmdbId, suffix].filter((value) => value !== undefined).join("-");
}
