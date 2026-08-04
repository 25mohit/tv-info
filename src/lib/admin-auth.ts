import "server-only";

import { headers } from "next/headers";

import { getAuth } from "@/lib/auth";
import { isDatabaseConfigured } from "@/lib/db";
import { isAdminSession } from "@/lib/session";

export async function isAdminRequest() {
  if (!isDatabaseConfigured()) return false;
  const session = await (await getAuth()).api.getSession({ headers: await headers() });
  return isAdminSession(session);
}
