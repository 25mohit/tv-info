import { z } from "zod";

import { isAdminRequest } from "@/lib/admin-auth";
import { getDb } from "@/lib/db";

type EntityType = "series" | "person" | "movie";

export async function GET(request: Request) {
  if (!(await isAdminRequest())) return Response.json({ error: "Forbidden" }, { status: 403 });
  const url = new URL(request.url);
  const parsedDays = z.coerce.number().int().min(7).max(90).safeParse(url.searchParams.get("days") ?? 30);
  const days = parsedDays.success ? parsedDays.data : 30;
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  start.setUTCDate(start.getUTCDate() - days + 1);
  const startDay = start.toISOString().slice(0, 10);
  const db = await getDb();

  const [seriesCount, peopleCount, movieCount, userCount, watchlistCount, totalViews, totalLikes, dailyViews, dailyLikes, viewLeaders, likeLeaders, series, movies] = await Promise.all([
    db.collection("series").countDocuments(),
    db.collection("people").countDocuments(),
    db.collection("movies").countDocuments(),
    db.collection("user").countDocuments(),
    db.collection("watchlist").countDocuments(),
    db.collection("pageViews").countDocuments(),
    db.collection("likes").countDocuments(),
    db.collection("pageViews").aggregate<{ _id: { day: string; entityType: EntityType }; count: number }>([
      { $match: { day: { $gte: startDay } } },
      { $group: { _id: { day: "$day", entityType: "$entityType" }, count: { $sum: 1 } } },
      { $sort: { "_id.day": 1 } },
    ]).toArray(),
    db.collection("likes").aggregate<{ _id: string; count: number }>([
      { $match: { createdAt: { $gte: start } } },
      { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } }, count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]).toArray(),
    db.collection("pageViews").aggregate<{ _id: { entityType: EntityType; entityId: string }; count: number }>([
      { $group: { _id: { entityType: "$entityType", entityId: "$entityId" }, count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]).toArray(),
    db.collection("likes").aggregate<{ _id: { entityType: EntityType; entityId: string }; count: number }>([
      { $group: { _id: { entityType: "$entityType", entityId: "$entityId" }, count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]).toArray(),
    db.collection("series").find({}, { projection: { _id: 0, id: 1, title: 1, network: 1, publicId: 1, slug: 1 } }).toArray(),
    db.collection("movies").find({}, { projection: { _id: 0, id: 1, title: 1, studio: 1, publicId: 1, slug: 1 } }).toArray(),
  ]);

  const people = await db.collection("people").find({}, { projection: { _id: 0, id: 1, name: 1, publicId: 1, slug: 1 } }).toArray();
  const entityMap = new Map<string, { name: string; type: EntityType; platform?: string }>();
  for (const item of series) entityMap.set(`series:${item.id}`, { name: String(item.title), type: "series", platform: item.network ? String(item.network) : undefined });
  for (const item of movies) entityMap.set(`movie:${item.id}`, { name: String(item.title), type: "movie", platform: item.studio ? String(item.studio) : undefined });
  for (const item of people) entityMap.set(`person:${item.id}`, { name: String(item.name), type: "person" });

  const viewByEntity = new Map(viewLeaders.map((row) => [`${row._id.entityType}:${row._id.entityId}`, row.count]));
  const likeByEntity = new Map(likeLeaders.map((row) => [`${row._id.entityType}:${row._id.entityId}`, row.count]));
  const leaderKeys = [...new Set([...viewByEntity.keys(), ...likeByEntity.keys()])];
  const topContent = leaderKeys.flatMap((key) => {
    const item = entityMap.get(key);
    return item ? [{ ...item, views: viewByEntity.get(key) ?? 0, likes: likeByEntity.get(key) ?? 0 }] : [];
  }).sort((a, b) => b.views + b.likes - (a.views + a.likes)).slice(0, 10);

  const platformMap = new Map<string, { catalog: number; views: number }>();
  for (const item of entityMap.values()) {
    if (!item.platform) continue;
    const row = platformMap.get(item.platform) ?? { catalog: 0, views: 0 };
    row.catalog += 1;
    platformMap.set(item.platform, row);
  }
  for (const [key, views] of viewByEntity) {
    const platform = entityMap.get(key)?.platform;
    if (platform) (platformMap.get(platform) ?? { catalog: 0, views: 0 }).views += views;
  }

  const dateRows = Array.from({ length: days }, (_, index) => {
    const date = new Date(start);
    date.setUTCDate(start.getUTCDate() + index);
    const day = date.toISOString().slice(0, 10);
    return { day, series: 0, people: 0, movies: 0, likes: 0 };
  });
  const byDay = new Map(dateRows.map((row) => [row.day, row]));
  for (const row of dailyViews) {
    const point = byDay.get(row._id.day);
    if (!point) continue;
    if (row._id.entityType === "series") point.series = row.count;
    if (row._id.entityType === "person") point.people = row.count;
    if (row._id.entityType === "movie") point.movies = row.count;
  }
  for (const row of dailyLikes) {
    const point = byDay.get(row._id);
    if (point) point.likes = row.count;
  }

  return Response.json({
    totals: { series: seriesCount, people: peopleCount, movies: movieCount, users: userCount, watchlist: watchlistCount, views: totalViews, likes: totalLikes },
    daily: dateRows,
    topContent,
    platforms: [...platformMap.entries()].map(([name, value]) => ({ name, ...value })).sort((a, b) => b.views - a.views || b.catalog - a.catalog).slice(0, 12),
  });
}
