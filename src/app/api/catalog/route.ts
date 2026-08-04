import { type NextRequest, NextResponse } from "next/server";

import { listMovies, listPeople, listSeries } from "@/lib/data";
import type {
  CreditKind,
  PeopleSort,
  SeriesSort,
  SeriesStatus,
} from "@/lib/data/types";

const first = (request: NextRequest, key: string) =>
  request.nextUrl.searchParams.get(key)?.trim() || undefined;

const numberParam = (
  request: NextRequest,
  key: string,
  fallback: number,
  min: number,
  max: number,
) => {
  const value = Number.parseInt(first(request, key) ?? "", 10);
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
};

export async function GET(request: NextRequest) {
  const type = first(request, "type");
  const page = numberParam(request, "page", 1, 1, 10_000);
  const pageSize = numberParam(request, "pageSize", 12, 1, 36);

  if (type === "series") {
    const status = first(request, "status");
    const sort = first(request, "sort");
    const result = await listSeries({
      genre: first(request, "genre"),
      status: ["airing", "ended", "upcoming"].includes(status ?? "")
        ? (status as SeriesStatus)
        : undefined,
      originCountry: first(request, "country"),
      language: first(request, "language"),
      industry: first(request, "industry"),
      sort: ["popular", "title", "newest", "rating"].includes(sort ?? "")
        ? (sort as SeriesSort)
        : "popular",
      page,
      pageSize,
    });
    return NextResponse.json({
      items: result.items,
      hasMore: result.page < result.totalPages,
    });
  }

  if (type === "movie") {
    const result = await listMovies({
      originCountry: first(request, "country"),
      language: first(request, "language"),
      industry: first(request, "industry"),
      page,
      pageSize,
    });
    return NextResponse.json({
      items: result.items,
      hasMore: result.page < result.totalPages,
    });
  }

  if (type === "person") {
    const role = first(request, "role");
    const sort = first(request, "sort");
    const result = await listPeople({
      q: first(request, "q"),
      gender: first(request, "gender"),
      country: first(request, "country"),
      creditKind: ["cast", "crew"].includes(role ?? "")
        ? (role as CreditKind)
        : undefined,
      seriesId: first(request, "series"),
      minSeries: numberParam(request, "minSeries", 1, 1, 5),
      withPhoto: first(request, "photo") === "yes",
      sort: ["connected", "name", "birth-newest", "birth-oldest"].includes(
        sort ?? "",
      )
        ? (sort as PeopleSort)
        : "connected",
      page,
      pageSize,
    });
    return NextResponse.json({
      items: result.items,
      hasMore: result.page < result.totalPages,
    });
  }

  return NextResponse.json({ error: "Unsupported catalog type." }, { status: 400 });
}
