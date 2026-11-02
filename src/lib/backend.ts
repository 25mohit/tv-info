import "server-only";

const normalizedBaseUrl = () => {
  const value = process.env.BACKEND_API_URL?.trim();
  if (!value) throw new Error("BACKEND_API_URL is required for the TV Info frontend.");
  return value.replace(/\/$/, "");
};

export function backendUrl(path: string) {
  return `${normalizedBaseUrl()}${path.startsWith("/") ? path : `/${path}`}`;
}

export async function backendFetch(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  const secret = process.env.BACKEND_PROXY_SECRET?.trim();
  if (secret) headers.set("x-backend-proxy-secret", secret);
  return fetch(backendUrl(path), { ...init, headers, cache: init.cache ?? "no-store" });
}
