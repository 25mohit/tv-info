import type { MetadataRoute } from "next";

import {
  getAllEpisodeParams,
  getAllPersonSlugs,
  getAllSeasonParams,
  getAllSeriesSlugs,
  listGenres,
} from "@/lib/data";
import { SITE_URL } from "@/lib/seo";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [seriesSlugs, seasonParams, episodeParams, personSlugs, genres] =
    await Promise.all([
      getAllSeriesSlugs(),
      getAllSeasonParams(),
      getAllEpisodeParams(),
      getAllPersonSlugs(),
      listGenres(),
    ]);

  const staticPages: MetadataRoute.Sitemap = [
    { url: SITE_URL, changeFrequency: "daily", priority: 1 },
    { url: `${SITE_URL}/series`, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE_URL}/genres`, changeFrequency: "weekly", priority: 0.6 },
    { url: `${SITE_URL}/people`, changeFrequency: "weekly", priority: 0.7 },
  ];

  return [
    ...staticPages,
    ...seriesSlugs.map((slug) => ({
      url: `${SITE_URL}/series/${slug}`,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
    ...seasonParams.map((p) => ({
      url: `${SITE_URL}/series/${p.slug}/season/${p.season}`,
      changeFrequency: "monthly" as const,
      priority: 0.6,
    })),
    ...episodeParams.map((p) => ({
      url: `${SITE_URL}/series/${p.slug}/season/${p.season}/episode/${p.episode}`,
      changeFrequency: "monthly" as const,
      priority: 0.5,
    })),
    ...personSlugs.map((slug) => ({
      url: `${SITE_URL}/person/${slug}`,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
    ...genres.map((g) => ({
      url: `${SITE_URL}/genre/${g.slug}`,
      changeFrequency: "weekly" as const,
      priority: 0.6,
    })),
  ];
}
