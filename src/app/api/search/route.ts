import { type NextRequest, NextResponse } from "next/server";

import { searchAll } from "@/lib/data";
import { importTmdbSearch } from "@/lib/search/tmdb-fallback";

export const runtime = "nodejs";

function resultCount(results: Awaited<ReturnType<typeof searchAll>>) {
  return results.series.length + results.people.length + results.movies.length;
}

export async function GET(request: NextRequest) {
  const q = (request.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 100);
  const local = await searchAll(q);
  const external = request.nextUrl.searchParams.get("external") === "1";
  if (!external || q.length < 3 || resultCount(local) > 0) return NextResponse.json(local);

  try {
    const imported = await importTmdbSearch(q);
    return NextResponse.json(imported, {
      headers: { "Cache-Control": "private, max-age=30" },
    });
  } catch (error) {
    console.error("TMDB search fallback failed", error instanceof Error ? error.message : error);
    return NextResponse.json(local);
  }
}
