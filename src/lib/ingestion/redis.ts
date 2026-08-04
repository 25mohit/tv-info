import IORedis from "ioredis";

declare global {
  var __tvinfoQueueRedis: IORedis | undefined;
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
  if (!global.__tvinfoQueueRedis) {
    global.__tvinfoQueueRedis = new IORedis(url, {
      maxRetriesPerRequest: 1,
      enableReadyCheck: true,
      lazyConnect: true,
    });
  }
  return global.__tvinfoQueueRedis;
}
