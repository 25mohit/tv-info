import { createInterface } from "node:readline";
import { Readable } from "node:stream";
import { createGunzip } from "node:zlib";

import type { Db } from "mongodb";

import { recordApiRequest } from "@/lib/ingestion/audit";

export type TmdbRequestContext = {
  db: Db;
  runId?: string;
  jobId?: string;
  entityType?: string;
  tmdbId?: number;
};

export class TmdbHttpError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

let requestChain = Promise.resolve();
let lastRequestAt = 0;

async function rateLimit() {
  const requestsPerSecond = Math.min(30, Math.max(1, Number(process.env.TMDB_REQUESTS_PER_SECOND ?? 15) || 15));
  const spacing = Math.ceil(1_000 / requestsPerSecond);
  requestChain = requestChain.then(async () => {
    const remaining = spacing - (Date.now() - lastRequestAt);
    if (remaining > 0) await new Promise((resolve) => setTimeout(resolve, remaining));
    lastRequestAt = Date.now();
  });
  await requestChain;
}

function authUrl(path: string, params?: Record<string, string | number | undefined>) {
  const url = new URL(`https://api.themoviedb.org/3${path}`);
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value !== undefined) url.searchParams.set(key, String(value));
  }
  const token = process.env.TMDB_API_TOKEN?.trim();
  const apiKey = process.env.TMDB_API_KEY?.trim();
  if (!token && apiKey) url.searchParams.set("api_key", apiKey);
  if (!token && !apiKey) throw new Error("TMDB_API_TOKEN or TMDB_API_KEY is required.");
  return { url, token };
}

async function logRequest(
  context: TmdbRequestContext,
  endpoint: string,
  input: { status: number; attempt: number; durationMs: number; bytes: number; error?: string },
) {
  await recordApiRequest(context.db, {
    requestId: `req_${crypto.randomUUID()}`,
    runId: context.runId,
    jobId: context.jobId,
    entityType: context.entityType,
    tmdbId: context.tmdbId,
    endpoint,
    status: input.status,
    successful: input.status >= 200 && input.status < 300,
    rateLimited: input.status === 429,
    attempt: input.attempt,
    durationMs: input.durationMs,
    responseBytes: input.bytes,
    requestedAt: new Date(),
    error: input.error,
    expiresAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1_000),
  });
}

export async function tmdbJson<T>(
  context: TmdbRequestContext,
  endpoint: string,
  path: string,
  params?: Record<string, string | number | undefined>,
): Promise<T> {
  const { url, token } = authUrl(path, params);
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    await rateLimit();
    const started = Date.now();
    try {
      const response = await fetch(url, {
        headers: token ? { authorization: `Bearer ${token}` } : undefined,
        signal: AbortSignal.timeout(20_000),
      });
      const buffer = await response.arrayBuffer();
      const bytes = buffer.byteLength;
      const text = new TextDecoder().decode(buffer);
      await logRequest(context, endpoint, {
        status: response.status,
        attempt,
        durationMs: Date.now() - started,
        bytes,
        error: response.ok ? undefined : text.slice(0, 300),
      });
      if (response.ok) return JSON.parse(text) as T;
      if ((response.status === 429 || response.status >= 500) && attempt < 3) {
        const retryAfter = Number(response.headers.get("retry-after") ?? 0) * 1_000;
        await new Promise((resolve) => setTimeout(resolve, Math.max(retryAfter, attempt * 1_000)));
        continue;
      }
      throw new TmdbHttpError(`TMDB ${endpoint} returned ${response.status}`, response.status);
    } catch (error) {
      if (error instanceof TmdbHttpError) throw error;
      await logRequest(context, endpoint, {
        status: 0,
        attempt,
        durationMs: Date.now() - started,
        bytes: 0,
        error: error instanceof Error ? error.message : "Network error",
      });
      if (attempt === 3) throw error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 1_000));
    }
  }
  throw new Error(`TMDB ${endpoint} failed`);
}

export async function tmdbDailyExport(
  context: TmdbRequestContext,
  entityType: "series" | "movie" | "person",
  date = new Date(),
  limit = 100,
) {
  const exportDate = new Date(date);
  exportDate.setUTCDate(exportDate.getUTCDate() - 1);
  const mm = String(exportDate.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(exportDate.getUTCDate()).padStart(2, "0");
  const yyyy = exportDate.getUTCFullYear();
  const prefix = entityType === "series" ? "tv_series" : entityType;
  const url = `https://files.tmdb.org/p/exports/${prefix}_ids_${mm}_${dd}_${yyyy}.json.gz`;
  const started = Date.now();
  const response = await fetch(url, { signal: AbortSignal.timeout(120_000) });
  if (!response.ok || !response.body) {
    await logRequest(context, `daily-export/${entityType}`, {
      status: response.status, attempt: 1, durationMs: Date.now() - started,
      bytes: 0, error: "Daily export download failed",
    });
    throw new TmdbHttpError(`TMDB daily export returned ${response.status}`, response.status);
  }

  let compressedBytes = 0;
  async function* countedBody() {
    for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
      compressedBytes += chunk.byteLength;
      yield chunk;
    }
  }
  const rows: { id: number; adult?: boolean; popularity?: number }[] = [];
  const boundedLimit = Math.max(1, Math.min(limit, 100_000));
  try {
    const lines = createInterface({
      input: Readable.from(countedBody()).pipe(createGunzip()),
      crlfDelay: Infinity,
    });
    for await (const line of lines) {
      if (!line) continue;
      const item = JSON.parse(line) as { id: number; adult?: boolean; popularity?: number };
      if (item.adult) continue;
      rows.push(item);
      if (rows.length >= boundedLimit * 4) {
        rows.sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0));
        rows.length = boundedLimit;
      }
    }
    rows.sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0));
    rows.length = Math.min(rows.length, boundedLimit);
    await logRequest(context, `daily-export/${entityType}`, {
      status: response.status, attempt: 1, durationMs: Date.now() - started,
      bytes: compressedBytes,
    });
    return rows;
  } catch (error) {
    await logRequest(context, `daily-export/${entityType}`, {
      status: response.status, attempt: 1, durationMs: Date.now() - started,
      bytes: compressedBytes, error: error instanceof Error ? error.message : "Daily export parsing failed",
    });
    throw error;
  }
}
