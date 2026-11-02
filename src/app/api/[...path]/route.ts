import { backendUrl } from "@/lib/backend";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const skippedRequestHeaders = new Set(["connection", "content-length", "host"]);
const skippedResponseHeaders = new Set(["connection", "content-length", "transfer-encoding"]);

async function proxy(
  request: Request,
  context: { params: Promise<{ path: string[] }> },
) {
  const { path } = await context.params;
  const incomingUrl = new URL(request.url);
  const target = new URL(backendUrl(`/api/${path.map(encodeURIComponent).join("/")}`));
  target.search = incomingUrl.search;

  const headers = new Headers();
  request.headers.forEach((value, key) => {
    if (!skippedRequestHeaders.has(key.toLowerCase())) headers.set(key, value);
  });
  const secret = process.env.BACKEND_PROXY_SECRET?.trim();
  if (secret) headers.set("x-backend-proxy-secret", secret);
  headers.set("x-forwarded-host", incomingUrl.host);
  headers.set("x-forwarded-proto", incomingUrl.protocol.slice(0, -1));

  const upstream = await fetch(target, {
    method: request.method,
    headers,
    body: request.method === "GET" || request.method === "HEAD" ? undefined : await request.arrayBuffer(),
    redirect: "manual",
    cache: "no-store",
  });
  const responseHeaders = new Headers();
  upstream.headers.forEach((value, key) => {
    if (!skippedResponseHeaders.has(key.toLowerCase()) && key.toLowerCase() !== "set-cookie") responseHeaders.append(key, value);
  });
  const getSetCookie = (upstream.headers as Headers & { getSetCookie?: () => string[] }).getSetCookie;
  const cookies = getSetCookie?.call(upstream.headers) ?? (upstream.headers.get("set-cookie") ? [upstream.headers.get("set-cookie")!] : []);
  for (const cookie of cookies) responseHeaders.append("set-cookie", cookie);
  return new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers: responseHeaders });
}

export const GET = proxy;
export const POST = proxy;
export const PUT = proxy;
export const PATCH = proxy;
export const DELETE = proxy;
export const OPTIONS = proxy;
