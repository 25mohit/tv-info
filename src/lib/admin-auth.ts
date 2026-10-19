import "server-only";

import { headers } from "next/headers";

import { getAuth } from "@/lib/auth";
import { isDatabaseConfigured } from "@/lib/db";
import { isAdminSession } from "@/lib/session";

export async function getAdminSession() {
  if (!isDatabaseConfigured()) return null;
  const session = await (await getAuth()).api.getSession({ headers: await headers() });
  return isAdminSession(session) ? session : null;
}

export async function isAdminRequest() {
  const session = await getAdminSession();
  return Boolean(session);
}
