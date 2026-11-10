const AUTH_PROXY_METHODS = ["GET", "HEAD", "POST", "OPTIONS"] as const;

type Policy = {
  allowed: boolean;
  status?: 404 | 405;
  allow?: string;
  sensitive: boolean;
};

function pathIs(path: string[], ...segments: string[]) {
  return path.length === segments.length && path.every((value, index) => value === segments[index]);
}

function allowedMethods(path: string[]) {
  if (path[0] === "auth") return AUTH_PROXY_METHODS;
  if (path[0] === "admin") return ["GET", "HEAD", "POST", "PATCH", "DELETE", "OPTIONS"] as const;
  if (pathIs(path, "catalog")) return ["GET", "HEAD", "OPTIONS"] as const;
  if (pathIs(path, "search") || pathIs(path, "search", "people")) {
    return ["GET", "HEAD", "OPTIONS"] as const;
  }
  if (pathIs(path, "watchlist")) return ["GET", "HEAD", "POST", "PATCH", "DELETE", "OPTIONS"] as const;
  if (pathIs(path, "engagement")) return ["GET", "HEAD", "POST", "OPTIONS"] as const;
  if (pathIs(path, "analytics", "view")) return ["POST", "OPTIONS"] as const;
  if (pathIs(path, "webhooks", "ses")) return ["POST", "OPTIONS"] as const;
  if (pathIs(path, "health")) return ["GET", "HEAD", "OPTIONS"] as const;
  return null;
}

export function proxyPolicy(path: string[], method: string): Policy {
  const methods = allowedMethods(path);
  const sensitive = path[0] !== "catalog" && path[0] !== "search";
  if (!methods) return { allowed: false, status: 404, sensitive: true };
  if (!(methods as readonly string[]).includes(method.toUpperCase())) {
    return {
      allowed: false,
      status: 405,
      allow: methods.join(", "),
      sensitive,
    };
  }
  return { allowed: true, sensitive };
}
