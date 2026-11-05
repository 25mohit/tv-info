import { backendUrl } from "@/lib/backend";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const skippedRequestHeaders = new Set(["connection", "content-length", "host"]);
const skippedResponseHeaders = new Set([
  "connection",
  "content-encoding",
  "content-length",
  "transfer-encoding",
]);
const DEFAULT_PROXY_TIMEOUT_MS = 12_000;
const serverOnlyBackendPaths = new Set(["data"]);

function proxyTimeoutMs() {
  const parsed = Number.parseInt(process.env.BACKEND_PROXY_TIMEOUT_MS ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_PROXY_TIMEOUT_MS;
}

function proxyErrorCategory(error: unknown) {
  if (error instanceof DOMException && error.name === "TimeoutError") return "timeout";
  if (error instanceof DOMException && error.name === "AbortError") return "aborted";
  const cause = error instanceof Error
    ? (error as Error & { cause?: { code?: string } }).cause
    : undefined;
  return cause?.code?.toLowerCase() ?? "network";
}

async function proxy(
  request: Request,
  context: { params: Promise<{ path: string[] }> },
) {
  const { path } = await context.params;
  const incomingUrl = new URL(request.url);
  const requestId = request.headers.get("x-request-id") ?? crypto.randomUUID();
  const startedAt = performance.now();

  // Catalogue RPCs are called directly by trusted server components. Sending
  // them through this public proxy would let any visitor make Amplify attach
  // BACKEND_PROXY_SECRET and invoke expensive backend operations.
  if (path.length > 0 && serverOnlyBackendPaths.has(path[0])) {
    return Response.json(
      { error: "Not found." },
      {
        status: 404,
        headers: {
          "cache-control": "no-store",
          "x-request-id": requestId,
        },
      },
    );
  }

  const target = new URL(backendUrl(`/api/${path.map(encodeURIComponent).join("/")}`));
  target.search = incomingUrl.search;

  const headers = new Headers();
  request.headers.forEach((value, key) => {
    if (!skippedRequestHeaders.has(key.toLowerCase())) headers.set(key, value);
  });
  const secret = process.env.BACKEND_PROXY_SECRET?.trim();
  if (secret) headers.set("x-backend-proxy-secret", secret);
  // Node's fetch transparently decompresses upstream responses while retaining
  // the original content-encoding header. Request an uncompressed body and
  // strip that header below so browsers never try to decompress JSON twice.
  headers.set("accept-encoding", "identity");
  headers.set("x-request-id", requestId);
  headers.set("x-forwarded-host", incomingUrl.host);
  headers.set("x-forwarded-proto", incomingUrl.protocol.slice(0, -1));

  let upstream: Response;
  try {
    upstream = await fetch(target, {
      method: request.method,
      headers,
      body: request.method === "GET" || request.method === "HEAD" ? undefined : await request.arrayBuffer(),
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(proxyTimeoutMs())]),
    });
  } catch (error) {
    const errorCategory = proxyErrorCategory(error);
    console.warn(JSON.stringify({
      timestamp: new Date().toISOString(),
      event: "backend_proxy_failed",
      requestId,
      route: `/api/${path.join("/")}`,
      method: request.method,
      durationMs: Math.round(performance.now() - startedAt),
      errorCategory,
    }));
    return Response.json(
      { error: errorCategory === "timeout" ? "Backend request timed out." : "Backend service unavailable." },
      { status: errorCategory === "timeout" ? 504 : 502, headers: { "x-request-id": requestId } },
    );
  }
  const responseHeaders = new Headers();
  upstream.headers.forEach((value, key) => {
    if (!skippedResponseHeaders.has(key.toLowerCase()) && key.toLowerCase() !== "set-cookie") responseHeaders.append(key, value);
  });
  const getSetCookie = (upstream.headers as Headers & { getSetCookie?: () => string[] }).getSetCookie;
  const cookies = getSetCookie?.call(upstream.headers) ?? (upstream.headers.get("set-cookie") ? [upstream.headers.get("set-cookie")!] : []);
  for (const cookie of cookies) responseHeaders.append("set-cookie", cookie);
  responseHeaders.set("x-request-id", requestId);
  const durationMs = Math.round(performance.now() - startedAt);
  if (durationMs >= 1_000 || upstream.status >= 500) {
    console.info(JSON.stringify({
      timestamp: new Date().toISOString(),
      event: "backend_proxy_request",
      requestId,
      route: `/api/${path.join("/")}`,
      method: request.method,
      durationMs,
      status: upstream.status,
    }));
  }
  return new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers: responseHeaders });
}

export const GET = proxy;
export const POST = proxy;
export const PUT = proxy;
export const PATCH = proxy;
export const DELETE = proxy;
export const OPTIONS = proxy;
