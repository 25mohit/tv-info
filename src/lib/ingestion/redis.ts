import IORedis from "ioredis";

declare global {
  var __tvinfoQueueRedis: IORedis | undefined;
  var __tvinfoQueueRedisUrl: string | undefined;
}

export function isIngestionConfigured() {
  return Boolean(process.env.REDIS_URL?.trim());
}

export function isTmdbIngestionEnabled() {
  return process.env.INGESTION_TMDB_ENABLED === "true";
}

export function createWorkerRedis() {
  const url = process.env.REDIS_URL?.trim();
  if (!url) throw new Error("REDIS_URL is not configured.");
  return new IORedis(url, {
    maxRetriesPerRequest: null,
    enableReadyCheck: true,
  });
}

export function getQueueRedis() {
  const url = process.env.REDIS_URL?.trim();
  if (!url) throw new Error("REDIS_URL is not configured.");
  // Self-heal the cached client when REDIS_URL changed (dev env reloads) or
  // the connection has permanently ended ("Connection is closed." errors).
  const cached = global.__tvinfoQueueRedis;
  if (cached && (global.__tvinfoQueueRedisUrl !== url || cached.status === "end")) {
    cached.disconnect();
    global.__tvinfoQueueRedis = undefined;
  }
  if (!global.__tvinfoQueueRedis) {
    global.__tvinfoQueueRedis = new IORedis(url, {
      maxRetriesPerRequest: 1,
      enableReadyCheck: true,
      lazyConnect: true,
      connectTimeout: 3_000,
    });
    global.__tvinfoQueueRedisUrl = url;
  }
  return global.__tvinfoQueueRedis;
}
