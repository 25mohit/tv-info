import "server-only";

import { headers } from "next/headers";

import { getAuth, type AuthSession } from "@/lib/auth";
import { isDatabaseConfigured } from "@/lib/db";

export async function getSession(): Promise<AuthSession> {
  if (!isDatabaseConfigured()) return null;
  try {
    const auth = await getAuth();
    return await auth.api.getSession({ headers: await headers() });
  } catch {
    return null;
  }
}

export function isAdminSession(session: AuthSession): boolean {
  if (!session) return false;
  const configuredIds = (process.env.ADMIN_USER_IDS ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  if (configuredIds.includes(session.user.id)) return true;
  const role = session.user.role;
  return Array.isArray(role) ? role.includes("admin") : role === "admin";
}
