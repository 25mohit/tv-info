import "server-only";

const DEFAULT_REQUEST_TIMEOUT_MS = 6_000;

type BackendFetchInit = RequestInit & {
  operation?: string;
  retries?: number;
  timeoutMs?: number;
};

function positiveInteger(value: string | undefined, fallback: number) {
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function errorCategory(error: unknown) {
  if (error instanceof DOMException && error.name === "AbortError") return "aborted";
  if (error instanceof DOMException && error.name === "TimeoutError") return "timeout";
  const cause = error instanceof Error
    ? (error as Error & { cause?: { code?: string } }).cause
    : undefined;
  return cause?.code?.toLowerCase() ?? "network";
}

function requestSignal(signal: AbortSignal | null | undefined, timeoutMs: number) {
  const timeout = AbortSignal.timeout(timeoutMs);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

const normalizedBaseUrl = () => {
  const value = process.env.BACKEND_API_URL?.trim();
  if (!value) throw new Error("BACKEND_API_URL is required for the TV Info frontend.");
  return value.replace(/\/$/, "");
};

export function backendUrl(path: string) {
  return `${normalizedBaseUrl()}${path.startsWith("/") ? path : `/${path}`}`;
}

export async function backendFetch(path: string, init: BackendFetchInit = {}) {
  const {
    operation,
    retries = 0,
    timeoutMs = positiveInteger(
      process.env.BACKEND_REQUEST_TIMEOUT_MS,
      DEFAULT_REQUEST_TIMEOUT_MS,
    ),
    ...requestInit
  } = init;
  const headers = new Headers(requestInit.headers);
  const secret = process.env.BACKEND_PROXY_SECRET?.trim();
  if (secret) headers.set("x-backend-proxy-secret", secret);
  const requestId = headers.get("x-request-id") ?? crypto.randomUUID();
  headers.set("x-request-id", requestId);

  for (let attempt = 0; ; attempt += 1) {
    const startedAt = performance.now();
    try {
      const response = await fetch(backendUrl(path), {
        ...requestInit,
        headers,
        cache: requestInit.cache ?? "no-store",
        signal: requestSignal(requestInit.signal, timeoutMs),
      });
      const durationMs = Math.round(performance.now() - startedAt);
      if (durationMs >= 1_000 || !response.ok) {
        console.info(JSON.stringify({
          timestamp: new Date().toISOString(),
          event: "backend_request",
          requestId,
          operation,
          method: requestInit.method ?? "GET",
          path,
          attempt: attempt + 1,
          durationMs,
          status: response.status,
        }));
      }
      return response;
    } catch (error) {
      const category = errorCategory(error);
      const durationMs = Math.round(performance.now() - startedAt);
      const callerAborted = requestInit.signal?.aborted === true;
      // A timeout usually means the backend is already overloaded; retrying it
      // immediately compounds the queue. Retry only brief transport failures.
      const retryableTransportFailure = category !== "timeout" && category !== "aborted";
      const canRetry = !callerAborted && retryableTransportFailure && attempt < retries;
      console.warn(JSON.stringify({
        timestamp: new Date().toISOString(),
        event: "backend_request_failed",
        requestId,
        operation,
        method: requestInit.method ?? "GET",
        path,
        attempt: attempt + 1,
        durationMs,
        errorCategory: category,
        retrying: canRetry,
      }));
      if (!canRetry) throw error;
      await new Promise((resolve) => setTimeout(resolve, 100 * (attempt + 1)));
    }
  }
}
