import type { MetadataRoute } from "next";

import {
  getSitemapPage,
  getSitemapShardIds,
  SITEMAP_KINDS,
  type SitemapKind,
} from "@/lib/data";
import { SITE_URL } from "@/lib/seo";

export const revalidate = 86400;

const staticPages: MetadataRoute.Sitemap = [
    { url: SITE_URL, changeFrequency: "daily", priority: 1 },
    { url: `${SITE_URL}/series`, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE_URL}/movies`, changeFrequency: "daily", priority: 0.8 },
    { url: `${SITE_URL}/genres`, changeFrequency: "weekly", priority: 0.6 },
    { url: `${SITE_URL}/people`, changeFrequency: "weekly", priority: 0.7 },
    { url: `${SITE_URL}/terms`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${SITE_URL}/privacy`, changeFrequency: "yearly", priority: 0.2 },
];

export const generateSitemaps = getSitemapShardIds;

export default async function sitemap({ id }: { id: string }): Promise<MetadataRoute.Sitemap> {
  if (id === "static") return staticPages;
  const match = /^(series|seasons|episodes|people|movies|genres)-(\d+)$/.exec(id);
  if (!match || !SITEMAP_KINDS.includes(match[1] as SitemapKind)) return [];
  const entries = await getSitemapPage(match[1] as SitemapKind, Number(match[2]));

  return entries.map((entry) => {
    if (entry.kind === "series") return { url: `${SITE_URL}/series/${entry.slug}/${entry.publicId}`, changeFrequency: "weekly", priority: 0.8 };
    if (entry.kind === "seasons") return { url: `${SITE_URL}/series/${entry.slug}/${entry.publicId}/season/${entry.season}`, changeFrequency: "monthly", priority: 0.6 };
    if (entry.kind === "episodes") return { url: `${SITE_URL}/series/${entry.slug}/${entry.publicId}/season/${entry.season}/episode/${entry.episode}`, changeFrequency: "monthly", priority: 0.5 };
    if (entry.kind === "people") return { url: `${SITE_URL}/person/${entry.slug}/${entry.publicId}`, changeFrequency: "weekly", priority: 0.7 };
    if (entry.kind === "movies") return { url: `${SITE_URL}/movie/${entry.slug}/${entry.publicId}`, changeFrequency: "weekly", priority: 0.7 };
    return { url: `${SITE_URL}/genre/${entry.slug}`, changeFrequency: "weekly", priority: 0.6 };
  });
}
