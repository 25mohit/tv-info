import "server-only";

import { headers } from "next/headers";
import { backendFetch } from "@/lib/backend";

export type AuthSession = {
  session: Record<string, unknown>;
  user: { id: string; email: string; name: string; image?: string | null; role?: string | string[] };
} | null;

export async function getSession(): Promise<AuthSession> {
  try {
    const incoming = await headers();
    const response = await backendFetch("/api/auth/get-session", { headers: { cookie: incoming.get("cookie") ?? "" } });
    if (!response.ok) return null;
    return await response.json() as AuthSession;
  } catch { return null; }
}

export function isAdminSession(session: AuthSession): boolean {
  if (!session) return false;
  const role = session.user.role;
  return Array.isArray(role) ? role.includes("admin") : role === "admin";
}
