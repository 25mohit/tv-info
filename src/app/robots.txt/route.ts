import { getSitemapShardIds } from "@/lib/data";
import { SITE_URL } from "@/lib/seo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const shards = await getSitemapShardIds();
    const body = [
      "User-agent: *",
      "Allow: /",
      "Disallow: /api/",
      "Disallow: /watchlist",
      "Disallow: /login",
      "Disallow: /register",
      ...shards.map(({ id }) => `Sitemap: ${SITE_URL}/sitemap/${id}.xml`),
      "",
    ].join("\n");
    return new Response(body, {
      headers: {
        "cache-control": "public, s-maxage=86400, stale-while-revalidate=604800",
        "content-type": "text/plain; charset=utf-8",
      },
    });
  } catch (error) {
    console.error(JSON.stringify({
      timestamp: new Date().toISOString(),
      event: "robots_sitemaps_failed",
      errorCategory: error instanceof Error ? error.name : "unknown",
    }));
    return new Response("User-agent: *\nDisallow: /\n", {
      status: 503,
      headers: { "cache-control": "no-store", "retry-after": "60" },
    });
  }
}
