import type { MetadataRoute } from "next";

import { getSitemapShardIds } from "@/lib/data";
import { SITE_URL } from "@/lib/seo";

export default async function robots(): Promise<MetadataRoute.Robots> {
  const shards = await getSitemapShardIds();
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", "/watchlist", "/login", "/register"],
    },
    sitemap: shards.map(({ id }) => `${SITE_URL}/sitemap/${id}.xml`),
  };
}
