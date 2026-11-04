import {
  getSitemapPage,
  SITEMAP_KINDS,
  type SitemapEntry,
  type SitemapKind,
} from "@/lib/data";
import { SITE_URL } from "@/lib/seo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CACHE_CONTROL = "public, s-maxage=86400, stale-while-revalidate=604800";
const staticUrls = [
  { url: SITE_URL, changeFrequency: "daily", priority: 1 },
  { url: `${SITE_URL}/series`, changeFrequency: "daily", priority: 0.9 },
  { url: `${SITE_URL}/movies`, changeFrequency: "daily", priority: 0.8 },
  { url: `${SITE_URL}/genres`, changeFrequency: "weekly", priority: 0.6 },
  { url: `${SITE_URL}/people`, changeFrequency: "weekly", priority: 0.7 },
  { url: `${SITE_URL}/terms`, changeFrequency: "yearly", priority: 0.2 },
  { url: `${SITE_URL}/privacy`, changeFrequency: "yearly", priority: 0.2 },
];

function escapeXml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function entryUrl(entry: SitemapEntry) {
  if (entry.kind === "series") return `${SITE_URL}/series/${entry.slug}/${entry.publicId}`;
  if (entry.kind === "seasons") return `${SITE_URL}/series/${entry.slug}/${entry.publicId}/season/${entry.season}`;
  if (entry.kind === "episodes") return `${SITE_URL}/series/${entry.slug}/${entry.publicId}/season/${entry.season}/episode/${entry.episode}`;
  if (entry.kind === "people") return `${SITE_URL}/person/${entry.slug}/${entry.publicId}`;
  if (entry.kind === "movies") return `${SITE_URL}/movie/${entry.slug}/${entry.publicId}`;
  return `${SITE_URL}/genre/${entry.slug}`;
}

function xml(entries: { url: string; changeFrequency: string; priority: number }[]) {
  const urls = entries.map((entry) => [
    "<url>",
    `<loc>${escapeXml(entry.url)}</loc>`,
    `<changefreq>${entry.changeFrequency}</changefreq>`,
    `<priority>${entry.priority}</priority>`,
    "</url>",
  ].join(""));
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join("")}</urlset>\n`;
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const shardId = id.endsWith(".xml") ? id.slice(0, -4) : id;

  try {
    let entries: { url: string; changeFrequency: string; priority: number }[];
    if (shardId === "static") {
      entries = staticUrls;
    } else {
      const match = /^(series|seasons|episodes|people|movies|genres)-(\d+)$/.exec(shardId);
      if (!match || !SITEMAP_KINDS.includes(match[1] as SitemapKind)) {
        return new Response("Sitemap shard not found.", { status: 404 });
      }
      const kind = match[1] as SitemapKind;
      const page = Number(match[2]);
      const rows = await getSitemapPage(kind, page);
      entries = rows.map((entry) => ({
        url: entryUrl(entry),
        changeFrequency: entry.kind === "series" || entry.kind === "people" || entry.kind === "movies" || entry.kind === "genres"
          ? "weekly"
          : "monthly",
        priority: entry.kind === "series" ? 0.8
          : entry.kind === "people" || entry.kind === "movies" ? 0.7
            : entry.kind === "seasons" || entry.kind === "genres" ? 0.6
              : 0.5,
      }));
    }

    return new Response(xml(entries), {
      headers: {
        "cache-control": CACHE_CONTROL,
        "content-type": "application/xml; charset=utf-8",
      },
    });
  } catch (error) {
    console.error(JSON.stringify({
      timestamp: new Date().toISOString(),
      event: "sitemap_shard_failed",
      shardId,
      errorCategory: error instanceof Error ? error.name : "unknown",
    }));
    return new Response("Sitemap temporarily unavailable.", {
      status: 503,
      headers: { "cache-control": "no-store", "retry-after": "60" },
    });
  }
}
