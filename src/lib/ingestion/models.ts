export type CatalogEntityType = "series" | "movie" | "person";
export type ImportRunType =
  | "historical-series"
  | "historical-movies"
  | "historical-people"
  | "daily-changes"
  | "manual-entity";
export type ImportStatus =
  | "queued"
  | "running"
  | "completed"
  | "completed-with-errors"
  | "failed"
  | "cancelled";

export interface TmdbImportRun {
  runId: string;
  type: ImportRunType;
  status: ImportStatus;
  trigger: "admin" | "schedule" | "system";
  requestedBy?: string;
  entityType?: CatalogEntityType;
  filters?: Record<string, unknown>;
  counters: Record<string, number>;
  discoveryComplete: boolean;
  startedAt: Date;
  updatedAt: Date;
  finishedAt?: Date;
  error?: string;
}

export interface TmdbImportItem {
  runId: string;
  jobKey: string;
  jobId?: string;
  entityType: string;
  tmdbId?: number;
  localId?: string;
  publicId?: string;
  title?: string;
  operation?: "created" | "updated" | "skipped";
  status: "queued" | "processing" | "completed" | "failed" | "skipped" | "cancelled";
  stage: string;
  fetched?: Record<string, number>;
  apiRequests: number;
  attempts: number;
  startedAt?: Date;
  finishedAt?: Date;
  durationMs?: number;
  error?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface TmdbImportState {
  key: string;
  entityType: string;
  tmdbId?: number;
  localId?: string;
  publicId?: string;
  status: "processing" | "complete" | "failed";
  lastSyncedAt?: Date;
  nextRefreshAt?: Date;
  lockedUntil?: Date;
  lockToken?: string;
  lastSuccessfulRunId?: string;
  lastError?: string;
  metadata?: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

export interface TmdbApiRequestLog {
  requestId: string;
  runId?: string;
  jobId?: string;
  entityType?: string;
  tmdbId?: number;
  endpoint: string;
  status: number;
  successful: boolean;
  rateLimited: boolean;
  attempt: number;
  durationMs: number;
  responseBytes: number;
  requestedAt: Date;
  error?: string;
  expiresAt: Date;
}
