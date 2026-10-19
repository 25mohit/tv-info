import { z } from "zod";

import { isAdminRequest } from "@/lib/admin-auth";
import { getDb } from "@/lib/db";
import { getEmailDashboard } from "@/lib/email/events";
import { getEmailConfiguration } from "@/lib/email/ses";

const querySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(5).max(100).default(20),
  days: z.coerce.number().int().min(1).max(180).default(30),
  status: z.string().max(40).default("all"),
  type: z.string().max(60).default("all"),
});

export async function GET(request: Request) {
  if (!(await isAdminRequest())) return Response.json({ error: "Forbidden" }, { status: 403 });
  const url = new URL(request.url);
  const parsed = querySchema.safeParse(Object.fromEntries(url.searchParams));
  if (!parsed.success) return Response.json({ error: "Invalid query." }, { status: 400 });

  const config = getEmailConfiguration();
  const dashboard = await getEmailDashboard(await getDb(), parsed.data);
  return Response.json({
    ...dashboard,
    configuration: {
      configured: config.configured,
      from: config.from,
      fromName: config.fromName,
      region: config.region,
      eventTracking: Boolean(config.configurationSet),
    },
  });
}
