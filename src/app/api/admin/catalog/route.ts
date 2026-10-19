import { revalidateTag } from "next/cache";
import { z } from "zod";

import { isAdminRequest } from "@/lib/admin-auth";
import { seedCatalog } from "@/lib/catalog-admin";
import { getDb } from "@/lib/db";

export async function GET() {
  if (!(await isAdminRequest())) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }
  const db = await getDb();
  const names = ["series", "movies", "seasons", "episodes", "people", "credits", "watchlist", "pageViews", "likes"];
  const counts = Object.fromEntries(
    await Promise.all(
      names.map(async (name) => [name, await db.collection(name).countDocuments()]),
    ),
  );
  return Response.json({ counts });
}

export async function POST(request: Request) {
  if (!(await isAdminRequest())) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }
  const parsed = z
    .object({ action: z.enum(["seed", "sync-tmdb"]) })
    .safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Unknown catalog action" }, { status: 400 });
  }
  try {
    if (parsed.data.action === "sync-tmdb") {
      return Response.json(
        { error: "TMDB ingestion is disabled while the background pipeline is being prepared." },
        { status: 409 },
      );
    }
    const result = await seedCatalog();
    revalidateTag("series");
    revalidateTag("movies");
    revalidateTag("people");
    revalidateTag("credits");
    return Response.json({ result });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Catalog action failed" },
      { status: 500 },
    );
  }
}
