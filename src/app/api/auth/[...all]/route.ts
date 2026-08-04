import { toNextJsHandler } from "better-auth/next-js";

import { getAuth } from "@/lib/auth";
import { isDatabaseConfigured } from "@/lib/db";

async function handler(request: Request): Promise<Response> {
  if (!isDatabaseConfigured()) {
    return Response.json(
      { error: "Authentication is unavailable until MONGODB_URI is configured." },
      { status: 503 },
    );
  }

  try {
    const auth = await getAuth();
    const handlers = toNextJsHandler(auth);
    return request.method === "GET"
      ? handlers.GET(request)
      : handlers.POST(request);
  } catch (error) {
    console.error("Authentication request failed", error);
    return Response.json({ error: "Authentication service unavailable." }, { status: 503 });
  }
}

export const GET = handler;
export const POST = handler;
