import { getSitemapShardIds } from "@/lib/data";
import { SITE_URL } from "@/lib/seo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SITEMAP_CACHE_CONTROL =
  "public, s-maxage=86400, stale-while-revalidate=604800";

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function createSitemapIndex(ids: string[]): string {
  const sitemaps = ids
    .map(
      (id) =>
        `<sitemap><loc>${escapeXml(`${SITE_URL}/sitemap/${id}.xml`)}</loc></sitemap>`,
    )
    .join("");

  return `<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${sitemaps}</sitemapindex>`;
}

export async function GET() {
  try {
    const shards = await getSitemapShardIds();
    const xml = createSitemapIndex(shards.map(({ id }) => id));

    return new Response(xml, {
      headers: {
        "Cache-Control": SITEMAP_CACHE_CONTROL,
        "Content-Type": "application/xml; charset=utf-8",
      },
    });
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "sitemap_index_failed",
        error: error instanceof Error ? error.message : String(error),
      }),
    );

    return new Response("Sitemap index is temporarily unavailable.\n", {
      status: 503,
      headers: {
        "Cache-Control": "no-store",
        "Content-Type": "text/plain; charset=utf-8",
        "Retry-After": "60",
      },
    });
  }
}
