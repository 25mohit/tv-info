"use client";

function configuredBackendOrigin() {
  const configured = process.env.NEXT_PUBLIC_BACKEND_API_URL?.trim();
  if (!configured) return null;
  try {
    const url = new URL(configured);
    if (url.username || url.password) return null;
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return configured.replace(/\/+$/, "");
  } catch {
    return null;
  }
}

export function publicBackendUrl(apiPath: `/api/${string}`) {
  const base = configuredBackendOrigin();
  return base ? `${base}${apiPath}` : null;
}

/**
 * Uses the public backend only when explicitly configured. CORS/network and
 * upstream 5xx failures fall back to the existing same-origin Amplify route.
 * A completed 4xx is returned as-is so rate limits and validation cannot be
 * bypassed through a retry on a second origin.
 */
export async function fetchPublicBackend(
  apiPath: `/api/${string}`,
  init?: RequestInit,
) {
  const directUrl = publicBackendUrl(apiPath);
  if (!directUrl) return fetch(apiPath, init);

  try {
    const response = await fetch(directUrl, {
      ...init,
      credentials: "omit",
      mode: "cors",
    });
    if (response.status < 500) return response;
  } catch {
    // A CORS or transport failure uses the known-working same-origin path.
  }
  return fetch(apiPath, init);
}
