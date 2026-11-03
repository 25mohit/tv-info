import type { MetadataRoute } from "next";

import {
  getAllEpisodeParams,
  getAllGenreSlugs,
  getAllPersonParams,
  getAllMovieParams,
  getAllSeasonParams,
  getAllSeriesParams,
} from "@/lib/data";
import { SITE_URL } from "@/lib/seo";

export const revalidate = 86400;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [seriesParams, seasonParams, episodeParams, personParams, movieParams, genreSlugs] =
    await Promise.all([
      getAllSeriesParams(),
      getAllSeasonParams(),
      getAllEpisodeParams(),
      getAllPersonParams(),
      getAllMovieParams(),
      getAllGenreSlugs(),
    ]);

  const staticPages: MetadataRoute.Sitemap = [
    { url: SITE_URL, changeFrequency: "daily", priority: 1 },
    { url: `${SITE_URL}/series`, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE_URL}/movies`, changeFrequency: "daily", priority: 0.8 },
    { url: `${SITE_URL}/genres`, changeFrequency: "weekly", priority: 0.6 },
    { url: `${SITE_URL}/people`, changeFrequency: "weekly", priority: 0.7 },
    { url: `${SITE_URL}/terms`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${SITE_URL}/privacy`, changeFrequency: "yearly", priority: 0.2 },
  ];

  return [
    ...staticPages,
    ...seriesParams.map((p) => ({
      url: `${SITE_URL}/series/${p.slug}/${p.publicId}`,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
    ...seasonParams.map((p) => ({
      url: `${SITE_URL}/series/${p.slug}/${p.publicId}/season/${p.season}`,
      changeFrequency: "monthly" as const,
      priority: 0.6,
    })),
    ...episodeParams.map((p) => ({
      url: `${SITE_URL}/series/${p.slug}/${p.publicId}/season/${p.season}/episode/${p.episode}`,
      changeFrequency: "monthly" as const,
      priority: 0.5,
    })),
    ...personParams.map((p) => ({
      url: `${SITE_URL}/person/${p.slug}/${p.publicId}`,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
    ...movieParams.map((p) => ({
      url: `${SITE_URL}/movie/${p.slug}/${p.publicId}`,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
    ...genreSlugs.map((slug) => ({
      url: `${SITE_URL}/genre/${slug}`,
      changeFrequency: "weekly" as const,
      priority: 0.6,
    })),
  ];
}
